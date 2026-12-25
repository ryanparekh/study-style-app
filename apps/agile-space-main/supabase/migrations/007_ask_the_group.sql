-- Agile Space 007: Ask the group. Polls, a section on ideas, and requests for help. Run after 006. Safe to re-run.
-- Existing ideas aren't touched: they only gain an optional section.
-- If you ever run 002 again, run this file again after it (002 resets who may change an idea's section).
do $$ begin
  if to_regprocedure('public.agile_say_changed()') is null then
    raise exception 'Run 006_live_updates.sql first, then this file. Nothing has been changed.';
  end if;
end $$;

-- ------------------------------------------------------------- ideas: which part of the project it's for
alter table public.agile_ideas add column if not exists section_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'agile_ideas_section_fk') then
    alter table public.agile_ideas add constraint agile_ideas_section_fk
      foreign key (group_id, section_id) references public.agile_sections (group_id, id) on delete set null (section_id);
  end if;
end $$;
grant insert (section_id), update (section_id) on public.agile_ideas to authenticated;

-- ------------------------------------------------------------- polls
-- A poll is over once closed_at is set, or once its "answer by" day has passed. winner_id is empty for a tie.
create table if not exists public.agile_polls (
  id              uuid primary key default gen_random_uuid(),
  group_id        uuid not null references public.agile_groups(id) on delete cascade,
  title           text not null check (char_length(btrim(title)) between 1 and 200),
  closes_on       date,
  closed_at       timestamptz,
  winner_id       uuid,
  decided_by_vote uuid references auth.users(id) on delete set null,  -- whose vote was the last one needed, so they can undo it
  task_id         uuid unique,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  unique (group_id, id),
  foreign key (group_id, task_id) references public.agile_tasks (group_id, id) on delete set null (task_id)
);
create table if not exists public.agile_poll_choices (
  id       uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  poll_id  uuid not null,
  label    text not null check (char_length(btrim(label)) between 1 and 80),
  position smallint not null,
  unique (poll_id, id),
  foreign key (group_id, poll_id) references public.agile_polls (group_id, id) on delete cascade
);
create unique index if not exists agile_poll_choices_different on public.agile_poll_choices (poll_id, lower(btrim(label)));
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'agile_polls_winner_fk') then
    alter table public.agile_polls add constraint agile_polls_winner_fk
      foreign key (id, winner_id) references public.agile_poll_choices (poll_id, id) on delete set null (winner_id);
  end if;
end $$;
-- One vote per person per poll is the primary key. A vote goes when the person leaves the group.
create table if not exists public.agile_poll_votes (
  group_id  uuid not null,
  poll_id   uuid not null,
  choice_id uuid not null,
  user_id   uuid not null,
  primary key (poll_id, user_id),
  foreign key (group_id, poll_id)  references public.agile_polls (group_id, id) on delete cascade,
  foreign key (poll_id, choice_id) references public.agile_poll_choices (poll_id, id) on delete cascade,
  foreign key (group_id, user_id)  references public.agile_members (group_id, user_id) on delete cascade
);

-- ------------------------------------------------------------- requests for help
-- to_user empty means everyone. The two "seen" marks are for the strip at the top of the project.
create table if not exists public.agile_help_requests (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  task_id    uuid,
  to_user    uuid,
  helper_id  uuid,
  sorted_at  timestamptz,
  sorted_by  uuid references auth.users(id) on delete set null,
  asked_seen boolean not null default false,
  offer_seen boolean not null default false,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint agile_help_someone_else check (to_user <> created_by and helper_id <> created_by),
  foreign key (group_id, task_id)   references public.agile_tasks (group_id, id) on delete set null (task_id),
  foreign key (group_id, to_user)   references public.agile_members (group_id, user_id) on delete set null (to_user),
  foreign key (group_id, helper_id) references public.agile_members (group_id, user_id) on delete set null (helper_id)
);

create index if not exists agile_polls_group_idx on public.agile_polls (group_id);
create index if not exists agile_poll_choices_group_idx on public.agile_poll_choices (group_id);
create index if not exists agile_poll_votes_group_idx on public.agile_poll_votes (group_id, user_id);
create index if not exists agile_help_requests_group_idx on public.agile_help_requests (group_id);
create index if not exists agile_help_requests_task_idx on public.agile_help_requests (task_id);

-- ------------------------------------------------------------- who can see and change what
-- Members read everything. Polls, choices and votes change only through the functions below.
do $$
declare t text; p record;
begin
  foreach t in array array['agile_polls', 'agile_poll_choices', 'agile_poll_votes', 'agile_help_requests'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('create policy %I on public.%I for select to authenticated using (public.agile_is_member(group_id))', t || '_read', t);
  end loop;
  -- Deleting: whoever asked, or the project's owner.
  foreach t in array array['agile_polls', 'agile_help_requests'] loop
    execute format('grant delete on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.agile_is_member(group_id) and (created_by = (select auth.uid()) or public.agile_is_owner(group_id)))', t || '_delete', t);
  end loop;
end $$;
-- Whoever asked for help can change what they asked until it's sorted.
grant insert (id, group_id, title, task_id, to_user), update (title, task_id, to_user) on public.agile_help_requests to authenticated;
create policy agile_help_requests_add on public.agile_help_requests for insert to authenticated
  with check (public.agile_is_member(group_id) and created_by = (select auth.uid()));
create policy agile_help_requests_edit on public.agile_help_requests for update to authenticated
  using (public.agile_is_member(group_id) and created_by = (select auth.uid()) and sorted_at is null)
  with check (public.agile_is_member(group_id) and created_by = (select auth.uid()));

-- Asking someone else instead: they haven't seen it yet.
create or replace function public.agile_help_asked() returns trigger
language plpgsql set search_path = '' as $$
begin new.asked_seen := false; return new; end $$;
revoke all on function public.agile_help_asked() from public, anon, authenticated;
drop trigger if exists agile_help_asked on public.agile_help_requests;
create trigger agile_help_asked before update of to_user on public.agile_help_requests for each row
  when (old.to_user is distinct from new.to_user) execute function public.agile_help_asked();

-- ------------------------------------------------------------- the rules of a poll
-- "Has the day passed?" goes by the UK date, so it changes at midnight in summer as well.
create or replace function public.agile_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/London')::date $$;

-- The choices with the most votes: none if nobody voted, more than one for a tie. Only people still in the group count.
create or replace function public.agile_poll_leaders(p_poll uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with counts as (
    select v.choice_id, count(*) as n from public.agile_poll_votes v
    join public.agile_members m on m.group_id = v.group_id and m.user_id = v.user_id
    where v.poll_id = p_poll group by v.choice_id)
  select coalesce(array_agg(choice_id), '{}') from counts where n = (select max(n) from counts);
$$;

-- May this student act as the person who asked? If that person has left, the project's owner can, so nothing gets stuck.
create or replace function public.agile_is_asker(p_group uuid, p_asker uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.agile_is_member(p_group) and (coalesce(p_asker = auth.uid(), false)
    or (public.agile_is_owner(p_group) and not exists (select 1 from public.agile_members m where m.group_id = p_group and m.user_id = p_asker)));
$$;

-- Find a poll and hold it, so two people acting at the same moment take turns and the second sees what the first did.
-- Their place in the group is held first, which is also the order used when someone leaves.
create or replace function public.agile_hold_poll(p_poll uuid) returns public.agile_polls
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls;
begin
  perform 1 from public.agile_members m where m.user_id = auth.uid()
    and m.group_id = (select x.group_id from public.agile_polls x where x.id = p_poll) for key share;
  if not found then raise exception 'Poll not found' using errcode = 'P0002'; end if;
  select * into p from public.agile_polls where id = p_poll for update;
  if not found then raise exception 'Poll not found' using errcode = 'P0002'; end if;
  return p;
end $$;

create or replace function public.agile_poll_is_over(p public.agile_polls) returns boolean
language sql stable set search_path = '' as $$ select p.closed_at is not null or coalesce(p.closes_on < public.agile_today(), false) $$;

-- Write down the result. Only called while the poll is held. p_voter is set when the last vote is what decided it.
create or replace function public.agile_settle_poll(p_poll uuid, p_voter uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_lead uuid[] := public.agile_poll_leaders(p_poll);
begin
  update public.agile_polls set closed_at = now(), decided_by_vote = p_voter,
    winner_id = case when cardinality(v_lead) = 1 then v_lead[1] end where id = p_poll;
end $$;

create or replace function public.agile_everyone_voted(p_poll uuid, p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agile_members where group_id = p_group)
    and not exists (select 1 from public.agile_members m where m.group_id = p_group
      and not exists (select 1 from public.agile_poll_votes v where v.poll_id = p_poll and v.user_id = m.user_id));
$$;

-- ------------------------------------------------------------- what students can do with a poll
-- Errors the app explains in its own words: AG001 someone has voted, AG002 the poll is over, AG003 someone else is helping.

-- Ask a new one (p_poll empty) or change one. The question and choices are fixed once someone has voted; the day isn't.
create or replace function public.agile_save_poll(p_poll uuid, p_group uuid, p_title text, p_closes_on date, p_choices text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls; v_id uuid := p_poll; v_title text := btrim(p_title); v_choices text[];
begin
  if p_closes_on < public.agile_today() then raise exception 'That day has gone' using errcode = '22023'; end if;
  select array_agg(btrim(c) order by n) into v_choices from unnest(p_choices) with ordinality as u(c, n) where btrim(c) <> '';
  if p_choices is not null and coalesce(cardinality(v_choices), 0) not between 2 and 6 then
    raise exception 'A poll has 2 to 6 choices' using errcode = '22023';
  end if;
  if v_id is null then
    if not public.agile_is_member(p_group) then raise exception 'You are not in that group' using errcode = '42501'; end if;
    if v_choices is null then raise exception 'A poll has 2 to 6 choices' using errcode = '22023'; end if;
    insert into public.agile_polls (group_id, title, closes_on, created_by) values (p_group, v_title, p_closes_on, auth.uid()) returning id into v_id;
  else
    p := public.agile_hold_poll(v_id);
    if p.created_by is distinct from auth.uid() then raise exception 'Only the person who asked can change a poll' using errcode = '42501'; end if;
    if public.agile_poll_is_over(p) then raise exception 'This poll is over' using errcode = 'AG002'; end if;
    if (v_choices is not null or v_title <> p.title) and exists (select 1 from public.agile_poll_votes v where v.poll_id = v_id) then
      raise exception 'Someone has voted' using errcode = 'AG001';
    end if;
    update public.agile_polls set title = v_title, closes_on = p_closes_on where id = v_id;
    p_group := p.group_id;
  end if;
  if v_choices is not null then
    delete from public.agile_poll_choices where poll_id = v_id;
    insert into public.agile_poll_choices (group_id, poll_id, label, position)
    select p_group, v_id, c, n from unnest(v_choices) with ordinality as u(c, n);
  end if;
  return v_id;
end $$;

-- Vote, change your vote, or take it back (p_choice empty). True if it was the last vote needed.
create or replace function public.agile_vote(p_poll uuid, p_choice uuid default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll);
begin
  if public.agile_poll_is_over(p) then raise exception 'This poll is over' using errcode = 'AG002'; end if;
  if p_choice is null then
    delete from public.agile_poll_votes where poll_id = p_poll and user_id = auth.uid();
    return false;
  end if;
  insert into public.agile_poll_votes (group_id, poll_id, choice_id, user_id) values (p.group_id, p_poll, p_choice, auth.uid())
  on conflict (poll_id, user_id) do update set choice_id = excluded.choice_id;
  if not public.agile_everyone_voted(p_poll, p.group_id) then return false; end if;
  perform public.agile_settle_poll(p_poll, auth.uid());
  return true;
end $$;

-- Undo for the person whose vote decided it: for ten minutes, and not once a tie has been broken or a task made.
create or replace function public.agile_undo_vote(p_poll uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll);
begin
  if p.decided_by_vote is distinct from auth.uid() or p.task_id is not null or p.closed_at < now() - interval '10 minutes' then
    raise exception 'It is too late to undo that' using errcode = 'AG002';
  end if;
  delete from public.agile_poll_votes where poll_id = p_poll and user_id = auth.uid();
  update public.agile_polls set closed_at = null, winner_id = null, decided_by_vote = null where id = p_poll;
end $$;

-- "Close the poll", once there is at least one vote.
create or replace function public.agile_close_poll(p_poll uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll);
begin
  if not public.agile_is_asker(p.group_id, p.created_by) then raise exception 'Only the person who asked can close a poll' using errcode = '42501'; end if;
  if public.agile_poll_is_over(p) then raise exception 'This poll is over' using errcode = 'AG002'; end if;
  if cardinality(public.agile_poll_leaders(p_poll)) = 0 then raise exception 'Nobody has voted yet' using errcode = '22023'; end if;
  perform public.agile_settle_poll(p_poll);
end $$;

-- Open it again: when nobody voted, or as Undo straight after closing it. Never once everyone's votes have decided it.
create or replace function public.agile_reopen_poll(p_poll uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll);
begin
  if not public.agile_is_asker(p.group_id, p.created_by) then raise exception 'Only the person who asked can reopen a poll' using errcode = '42501'; end if;
  if not public.agile_poll_is_over(p) then return; end if;
  if p.task_id is not null or (cardinality(public.agile_poll_leaders(p_poll)) > 0
      and (p.closed_at is null or p.decided_by_vote is not null or p.closed_at < now() - interval '10 minutes')) then
    raise exception 'This poll is over' using errcode = 'AG002';
  end if;
  update public.agile_polls set closed_at = null, winner_id = null, decided_by_vote = null,
    closes_on = case when closes_on >= public.agile_today() then closes_on end where id = p_poll;
end $$;

-- Break a tie by picking one of the tied choices. Empty takes the pick back.
create or replace function public.agile_pick_winner(p_poll uuid, p_choice uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll); v_lead uuid[] := public.agile_poll_leaders(p_poll);
begin
  if not public.agile_is_asker(p.group_id, p.created_by) then raise exception 'Only the person who asked can pick the winner' using errcode = '42501'; end if;
  if not public.agile_poll_is_over(p) or p.task_id is not null or cardinality(v_lead) < 2 or (p_choice is not null and p_choice <> all (v_lead)) then
    raise exception 'That can not be picked' using errcode = '22023';
  end if;
  update public.agile_polls set winner_id = p_choice, closed_at = coalesce(closed_at, now()), decided_by_vote = null where id = p_poll;
end $$;

-- "Make it a task", named after the question and the answer. Goes to the top of To do, like an idea does. Pressing it twice gives the same task.
create or replace function public.agile_poll_to_task(p_poll uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll); v_lead uuid[] := public.agile_poll_leaders(p_poll);
  v_win uuid; v_answer text; v_q text; v_room int; v_task uuid := gen_random_uuid();
begin
  if p.task_id is not null then return p.task_id; end if;
  v_win := coalesce(p.winner_id, case when cardinality(v_lead) = 1 then v_lead[1] end);
  if v_win is null or not public.agile_poll_is_over(p) then raise exception 'This poll isn''t decided yet' using errcode = '22023'; end if;
  select btrim(c.label) into v_answer from public.agile_poll_choices c where c.id = v_win;
  v_q := btrim(p.title);
  v_room := 200 - char_length(v_answer) - 2;
  if char_length(v_q) > v_room then v_q := btrim(left(v_q, v_room - 1)) || '…'; end if;
  insert into public.agile_tasks (id, group_id, title, owner_id, created_by, position)
  values (v_task, p.group_id, v_q || case when v_q ~ '[?!.…:]$' then ' ' else ': ' end || v_answer, auth.uid(), auth.uid(),
          coalesce((select min(t.position) from public.agile_tasks t where t.group_id = p.group_id and t.col = 'todo'), 1) - 1);
  update public.agile_polls set task_id = v_task, winner_id = v_win, closed_at = coalesce(closed_at, now()) where id = p_poll;
  return v_task;
end $$;

-- ------------------------------------------------------------- when someone leaves
-- Before their votes go: polls whose day has passed keep the result they already had.
create or replace function public.agile_polls_before_left() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if exists (select 1 from public.agile_groups where id = old.group_id) then
    for v_id in select id from public.agile_polls where group_id = old.group_id and closed_at is null and closes_on < public.agile_today() order by id for update loop
      if cardinality(public.agile_poll_leaders(v_id)) > 0 then perform public.agile_settle_poll(v_id); end if;
    end loop;
  end if;
  return old;
end $$;
-- After: if they were the only one still to vote, everyone has voted now.
create or replace function public.agile_polls_after_left() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if exists (select 1 from public.agile_groups where id = old.group_id) then
    for v_id in select id from public.agile_polls where group_id = old.group_id and closed_at is null order by id for update loop
      delete from public.agile_poll_votes where poll_id = v_id and user_id = old.user_id;  -- already gone by now; here so the order can't matter
      if public.agile_everyone_voted(v_id, old.group_id) then perform public.agile_settle_poll(v_id); end if;
    end loop;
  end if;
  return null;
end $$;
drop trigger if exists agile_polls_before_left on public.agile_members;
create trigger agile_polls_before_left before delete on public.agile_members for each row execute function public.agile_polls_before_left();
drop trigger if exists agile_polls_after_left on public.agile_members;
create trigger agile_polls_after_left after delete on public.agile_members for each row execute function public.agile_polls_after_left();

-- ------------------------------------------------------------- what students can do with a request for help
-- "I can help" (p_on) or changing your mind. One helper at a time; the first to press it gets it.
create or replace function public.agile_offer_help(p_help uuid, p_on boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.agile_help_requests;
begin
  select * into h from public.agile_help_requests where id = p_help for update;
  if not found or not public.agile_is_member(h.group_id) then raise exception 'Request not found' using errcode = 'P0002'; end if;
  if h.sorted_at is not null or (p_on and h.helper_id <> auth.uid()) then raise exception 'Someone else is helping' using errcode = 'AG003'; end if;
  if h.created_by = auth.uid() then raise exception 'This is your own request' using errcode = '22023'; end if;
  if p_on and h.helper_id is null then
    update public.agile_help_requests set helper_id = auth.uid(), offer_seen = false, asked_seen = asked_seen or coalesce(to_user = auth.uid(), false) where id = p_help;
  elsif not p_on and h.helper_id = auth.uid() then
    update public.agile_help_requests set helper_id = null where id = p_help;
  end if;
end $$;

-- "It's sorted", or Undo. Only whoever asked and whoever is helping.
create or replace function public.agile_sort_help(p_help uuid, p_on boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.agile_help_requests;
begin
  select * into h from public.agile_help_requests where id = p_help for update;
  if not found or not public.agile_is_member(h.group_id) then raise exception 'Request not found' using errcode = 'P0002'; end if;
  if not (public.agile_is_asker(h.group_id, h.created_by) or coalesce(h.helper_id = auth.uid(), false)) then
    raise exception 'Only the person who asked, or who is helping, can do that' using errcode = '42501';
  end if;
  if p_on = (h.sorted_at is not null) then return; end if;
  update public.agile_help_requests set sorted_at = case when p_on then now() end, sorted_by = case when p_on then auth.uid() end where id = p_help;
end $$;

-- "I've seen the message at the top": the person asked, or the person who asked once someone has offered.
create or replace function public.agile_help_seen(p_help uuid) returns void
language sql security definer set search_path = '' as $$
  update public.agile_help_requests set asked_seen = asked_seen or coalesce(to_user = auth.uid(), false),
    offer_seen = offer_seen or (coalesce(created_by = auth.uid(), false) and helper_id is not null)
  where id = p_help and public.agile_is_member(group_id) and auth.uid() in (to_user, created_by);
$$;

-- ------------------------------------------------------------- who may call what
revoke all on function public.agile_today(), public.agile_poll_leaders(uuid), public.agile_is_asker(uuid, uuid), public.agile_hold_poll(uuid),
  public.agile_poll_is_over(public.agile_polls), public.agile_settle_poll(uuid, uuid), public.agile_everyone_voted(uuid, uuid),
  public.agile_polls_before_left(), public.agile_polls_after_left() from public, anon, authenticated;
revoke all on function public.agile_save_poll(uuid, uuid, text, date, text[]), public.agile_vote(uuid, uuid), public.agile_undo_vote(uuid),
  public.agile_close_poll(uuid), public.agile_reopen_poll(uuid), public.agile_pick_winner(uuid, uuid), public.agile_poll_to_task(uuid),
  public.agile_offer_help(uuid, boolean), public.agile_sort_help(uuid, boolean), public.agile_help_seen(uuid) from public, anon;
grant execute on function public.agile_save_poll(uuid, uuid, text, date, text[]), public.agile_vote(uuid, uuid), public.agile_undo_vote(uuid),
  public.agile_close_poll(uuid), public.agile_reopen_poll(uuid), public.agile_pick_winner(uuid, uuid), public.agile_poll_to_task(uuid),
  public.agile_offer_help(uuid, boolean), public.agile_sort_help(uuid, boolean), public.agile_help_seen(uuid) to authenticated;

-- ------------------------------------------------------------- live updates (see 006)
do $$
declare t text;
begin
  foreach t in array array['agile_polls', 'agile_poll_choices', 'agile_poll_votes', 'agile_help_requests'] loop
    execute format('drop trigger if exists zz_say_changed on public.%I', t);
    execute format('create trigger zz_say_changed after insert or update or delete on public.%I for each row execute function public.agile_say_changed()', t);
  end loop;
end $$;

-- Let the app's door to the database notice the new tables straight away.
notify pgrst, 'reload schema';
