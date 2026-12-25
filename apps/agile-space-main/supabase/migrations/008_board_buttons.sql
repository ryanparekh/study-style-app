-- Agile Space 008: the three Board buttons (Assignment brief, Our work, Hand-in checklist), and finding a time to meet.
-- Run after 007. Safe to re-run. If you ever run 002, 003 or 007 again, run this file again after it.
-- Nothing already saved is lost: links and files behind the old Board buttons move into Files, and the stored files
-- themselves aren't moved or deleted.
do $$ begin
  if to_regprocedure('public.agile_poll_to_task(uuid)') is null then
    raise exception 'Run 007_ask_the_group.sql first, then this file. Nothing has been changed.';
  end if;
end $$;

-- ============================================================= files: the brief, Our work, and links
-- kind: the brief, part of Our work, or empty for an ordinary file. A file is something uploaded or a web link, never both.
alter table public.agile_files
  add column if not exists kind  text check (kind in ('brief', 'work')),
  add column if not exists url   text check (url ~* '^https?://' and char_length(url) <= 2000),
  add column if not exists final boolean not null default false;
alter table public.agile_files alter column file_name drop not null, alter column storage_path drop not null,
  alter column size drop not null, alter column mime drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'agile_files_one_place') then
    alter table public.agile_files add constraint agile_files_one_place
      check (num_nonnulls(url, storage_path) = 1 and (storage_path is null or file_name is not null));
  end if;
end $$;
create unique index if not exists agile_files_one_brief on public.agile_files (group_id) where kind = 'brief';
grant insert (kind, url), update (final) on public.agile_files to authenticated;

-- A new brief takes over from the old one, which stays in Files as an ordinary file. Two people adding one at the same
-- moment take turns.
create or replace function public.agile_new_brief() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.agile_groups where id = new.group_id for no key update;
  update public.agile_files set kind = null, label = case when label = 'Assignment brief' then 'Old assignment brief' else label end
  where group_id = new.group_id and kind = 'brief';
  return new;
end $$;
revoke all on function public.agile_new_brief() from public, anon, authenticated;
drop trigger if exists agile_new_brief on public.agile_files;
create trigger agile_new_brief before insert on public.agile_files for each row when (new.kind = 'brief') execute function public.agile_new_brief();

-- Move what was behind the old buttons. Each one is added to Files and only then taken out of the old table, both or neither.
-- The old "What a First looks like" and "Hand-in checklist" links become ordinary items in Files.
do $$
declare l record; v_kind text;
begin
  for l in
    select k.*, (o.metadata ->> 'size')::bigint as size, o.metadata ->> 'mimetype' as mime
    from public.agile_links k left join storage.objects o on o.bucket_id = 'agile-files' and o.name = k.storage_path for update of k
  loop
    v_kind := case when l.slot = 'deck' then 'work'
      when l.slot = 'brief' and not exists (select 1 from public.agile_files f where f.group_id = l.group_id and f.kind = 'brief') then 'brief' end;
    insert into public.agile_files (group_id, label, file_name, storage_path, size, mime, url, kind, created_by, created_at)
    values (l.group_id,
      case l.slot when 'brief' then case when v_kind is null then 'Old assignment brief' else 'Assignment brief' end
        when 'first' then 'What a First looks like' when 'checklist' then 'Hand-in checklist'
        else coalesce(nullif(btrim(left(regexp_replace(l.file_name, '\.[^.]+$', ''), 200)), ''), 'Our work') end,
      case when l.storage_path is not null then coalesce(l.file_name, 'file') end, l.storage_path, l.size, left(l.mime, 200), l.url, v_kind, l.created_by, l.updated_at)
    on conflict (storage_path) do update set kind = coalesce(public.agile_files.kind, excluded.kind);
    delete from public.agile_links where group_id = l.group_id and slot = l.slot;
  end loop;
end $$;
revoke insert, update, delete on public.agile_links from authenticated;  -- nothing uses it any more; it stays so 001 to 006 can still be re-run

-- ============================================================= sections: anyone in the group can change them
-- everyone: is it for the whole group, like teamwork marks? Empty means decide from the name.
alter table public.agile_sections add column if not exists everyone boolean;
grant insert (everyone), update (everyone) on public.agile_sections to authenticated;
drop policy if exists agile_sections_owner_add on public.agile_sections;
drop policy if exists agile_sections_owner_edit on public.agile_sections;
drop policy if exists agile_sections_owner_delete on public.agile_sections;
drop policy if exists agile_sections_add on public.agile_sections;
drop policy if exists agile_sections_edit on public.agile_sections;
drop policy if exists agile_sections_delete on public.agile_sections;
create policy agile_sections_add on public.agile_sections for insert to authenticated with check (public.agile_is_member(group_id));
create policy agile_sections_edit on public.agile_sections for update to authenticated using (public.agile_is_member(group_id)) with check (public.agile_is_member(group_id));
create policy agile_sections_delete on public.agile_sections for delete to authenticated using (public.agile_is_member(group_id));

-- Who has been put on a section. Goes when the section does, or when the person leaves.
create table if not exists public.agile_section_people (
  group_id   uuid not null,
  section_id uuid not null,
  user_id    uuid not null,
  primary key (section_id, user_id),
  foreign key (group_id, section_id) references public.agile_sections (group_id, id) on delete cascade,
  foreign key (group_id, user_id)    references public.agile_members (group_id, user_id) on delete cascade
);
create index if not exists agile_section_people_group_idx on public.agile_section_people (group_id, user_id);

-- Save the whole form in one go. p_sections: [{id, name, marks}] in order, with no id for a new one. p_moves: every section being
-- removed, and which one its tasks go to: {"id": "id" or null}. Sections in neither list, like one a teammate has just added, are
-- left alone. Gives back the new ones, so Undo can take them out again.
create or replace function public.agile_save_sections(p_group uuid, p_sections jsonb, p_moves jsonb default '{}') returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare s record; v_id uuid; v_new uuid[] := '{}'; v_gone uuid[];
begin
  if not public.agile_is_member(p_group) then raise exception 'You are not in that group' using errcode = '42501'; end if;
  perform 1 from public.agile_groups where id = p_group for no key update;  -- one save at a time
  for s in select (e ->> 'id')::uuid as id, btrim(e ->> 'name') as name, (e ->> 'marks')::numeric as marks, n - 1 as position
    from jsonb_array_elements(p_sections) with ordinality as x(e, n) order by n
  loop
    if s.id is null then
      insert into public.agile_sections (group_id, name, marks, position) values (p_group, s.name, s.marks, s.position) returning id into v_id;
      v_new := v_new || v_id;
    else
      update public.agile_sections set name = s.name, marks = s.marks, position = s.position where id = s.id and group_id = p_group
        and (name, marks, position) is distinct from (s.name, s.marks, s.position::double precision);
    end if;
  end loop;
  select coalesce(array_agg(k::uuid), '{}') into v_gone from jsonb_object_keys(coalesce(p_moves, '{}')) as k;
  update public.agile_tasks t set section_id =
    (select x.id from public.agile_sections x where x.group_id = p_group and x.id = (p_moves ->> t.section_id::text)::uuid and x.id <> all (v_gone))
  where t.group_id = p_group and t.section_id = any (v_gone);
  delete from public.agile_sections where group_id = p_group and id = any (v_gone);
  return v_new;
end $$;

-- Undo for that. p_sections: [{id, name, marks, everyone, people}] as they were. p_tasks: {"task": "section"} for the tasks that
-- were in a removed one. p_added: what the save added.
create or replace function public.agile_restore_sections(p_group uuid, p_sections jsonb, p_tasks jsonb default '{}', p_added uuid[] default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  if not public.agile_is_member(p_group) then raise exception 'You are not in that group' using errcode = '42501'; end if;
  perform 1 from public.agile_groups where id = p_group for no key update;
  for s in select (e ->> 'id')::uuid as id, btrim(e ->> 'name') as name, (e ->> 'marks')::numeric as marks, (e ->> 'everyone')::boolean as everyone,
      case when jsonb_typeof(e -> 'people') = 'array' then e -> 'people' else '[]' end as people, n - 1 as position
    from jsonb_array_elements(p_sections) with ordinality as x(e, n) order by n
  loop
    update public.agile_sections set name = s.name, marks = s.marks, position = s.position where id = s.id and group_id = p_group;
    if not found then
      insert into public.agile_sections (id, group_id, name, marks, everyone, position) values (s.id, p_group, s.name, s.marks, s.everyone, s.position);
      insert into public.agile_section_people (group_id, section_id, user_id)
      select p_group, s.id, m.user_id from public.agile_members m where m.group_id = p_group and s.people ? m.user_id::text;
    end if;
  end loop;
  update public.agile_tasks t set section_id = x.id from public.agile_sections x
  where t.group_id = p_group and x.group_id = p_group and x.id = (p_tasks ->> t.id::text)::uuid;
  delete from public.agile_sections where group_id = p_group and id = any (p_added);
end $$;

-- ============================================================= tasks: who marked it done, and when
-- Set by the database when a task goes into Done, and cleared when it comes out. If whoever took it out puts it back within
-- ten minutes (that's what Undo does), the first name and day come back.
alter table public.agile_tasks
  add column if not exists done_by     uuid references auth.users(id) on delete set null,
  add column if not exists done_on     date,
  add column if not exists was_done_by uuid references auth.users(id) on delete set null,
  add column if not exists was_done_on date,
  add column if not exists reopened_by uuid references auth.users(id) on delete set null,
  add column if not exists reopened_at timestamptz;
create or replace function public.agile_task_done() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.col = 'done' then
    if tg_op = 'UPDATE' and old.reopened_by = auth.uid() and old.reopened_at > now() - interval '10 minutes' then
      new.done_by := old.was_done_by; new.done_on := old.was_done_on;
    else
      new.done_by := auth.uid(); new.done_on := public.agile_today();
    end if;
    new.was_done_by := null; new.was_done_on := null; new.reopened_by := null; new.reopened_at := null;
  elsif tg_op = 'UPDATE' and old.col = 'done' then
    new.was_done_by := old.done_by; new.was_done_on := old.done_on; new.reopened_by := auth.uid(); new.reopened_at := now();
    new.done_by := null; new.done_on := null;
  end if;
  return new;
end $$;
revoke all on function public.agile_task_done() from public, anon, authenticated;
drop trigger if exists agile_task_done on public.agile_tasks;
drop trigger if exists agile_task_done_new on public.agile_tasks;
create trigger agile_task_done before update of col on public.agile_tasks for each row when (old.col is distinct from new.col) execute function public.agile_task_done();
create trigger agile_task_done_new before insert on public.agile_tasks for each row when (new.col = 'done') execute function public.agile_task_done();

-- ============================================================= the hand-in checklist
-- What the group is handing in, and who said it was handed in. kinds is empty for "something else".
create table if not exists public.agile_handin (
  group_id  uuid primary key references public.agile_groups(id) on delete cascade,
  kinds     text[] not null default '{}' check (kinds <@ array['report', 'slides', 'video'] and cardinality(kinds) <= 3),
  handed_at timestamptz,
  handed_by uuid references auth.users(id) on delete set null
);
-- The lines a group adds from its own brief.
create table if not exists public.agile_check_items (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  text       text not null check (char_length(btrim(text)) between 1 and 200),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, id)
);
-- One tick per line. item is one of our own lines (like report-words, see src/lib/handin.js) or the ID of one the group added.
-- A tick stays when whoever made it leaves or deletes their account, and goes when its line is deleted.
create table if not exists public.agile_checks (
  group_id  uuid not null references public.agile_groups(id) on delete cascade,
  item      text not null,
  user_id   uuid default auth.uid() references auth.users(id) on delete set null,
  ticked_at timestamptz not null default now(),
  own_item  uuid generated always as (case when item ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then item::uuid end) stored,
  primary key (group_id, item),
  constraint agile_checks_known_item check (own_item is not null or item ~ '^(report|slides|video)-[a-z]{1,30}$'),
  foreign key (group_id, own_item) references public.agile_check_items (group_id, id) on delete cascade
);
create index if not exists agile_checks_own_idx on public.agile_checks (group_id, own_item);

create or replace function public.agile_save_kinds(p_group uuid, p_kinds text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.agile_is_member(p_group) then raise exception 'You are not in that group' using errcode = '42501'; end if;
  insert into public.agile_handin (group_id, kinds) values (p_group, coalesce(p_kinds, '{}')) on conflict (group_id) do update set kinds = excluded.kinds;
end $$;
-- "We've handed it in" (p_on) or "Not handed in yet". If two people press it, the first one's name and time stay.
create or replace function public.agile_hand_in(p_group uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.agile_is_member(p_group) then raise exception 'You are not in that group' using errcode = '42501'; end if;
  update public.agile_handin set handed_at = case when p_on then coalesce(handed_at, now()) end,
    handed_by = case when p_on then case when handed_at is null then auth.uid() else handed_by end end where group_id = p_group;
  if not found then raise exception 'Say what you are handing in first' using errcode = '22023'; end if;
end $$;

-- ============================================================= meetings: only whoever added it, or the owner, can change one
-- A new day or time asks everyone again. Whoever moved it keeps their own answer.
alter table public.agile_meetings
  add column if not exists moved_from_on date,
  add column if not exists moved_from_at time,
  add column if not exists moved_by      uuid references auth.users(id) on delete set null;
drop policy if exists agile_meetings_edit on public.agile_meetings;
create policy agile_meetings_edit on public.agile_meetings for update to authenticated
  using (public.agile_is_member(group_id) and (created_by = (select auth.uid()) or public.agile_is_owner(group_id)))
  with check (public.agile_is_member(group_id));
create or replace function public.agile_meeting_moved() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.moved_from_on := old.meets_on; new.moved_from_at := old.meets_at; new.moved_by := auth.uid();
  delete from public.agile_meeting_replies where meeting_id = new.id and user_id is distinct from auth.uid();
  return new;
end $$;
revoke all on function public.agile_meeting_moved() from public, anon, authenticated;
drop trigger if exists agile_meeting_moved on public.agile_meetings;
create trigger agile_meeting_moved before update of meets_on, meets_at on public.agile_meetings for each row
  when ((old.meets_on, old.meets_at) is distinct from (new.meets_on, new.meets_at)) execute function public.agile_meeting_moved();

-- ============================================================= ideas: only the writer can change one
-- If they have left, the project's owner can. Everyone can still like it and make it a task.
grant execute on function public.agile_is_asker(uuid, uuid) to authenticated;
drop policy if exists agile_ideas_edit on public.agile_ideas;
create policy agile_ideas_edit on public.agile_ideas for update to authenticated
  using (public.agile_is_asker(group_id, created_by)) with check (public.agile_is_asker(group_id, created_by));
-- The same as in 003, but it checks who is asking itself, because it also marks the idea.
create or replace function public.agile_idea_to_task(p_idea uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.agile_ideas; v_task uuid := gen_random_uuid();
begin
  select * into i from public.agile_ideas where id = p_idea for update;
  if not found or not public.agile_is_member(i.group_id) then raise exception 'Idea not found' using errcode = 'P0002'; end if;
  if i.task_id is not null then return i.task_id; end if;
  insert into public.agile_tasks (id, group_id, title, owner_id, created_by, position)
  values (v_task, i.group_id, i.title, auth.uid(), auth.uid(),
          coalesce((select min(t.position) from public.agile_tasks t where t.group_id = i.group_id and t.col = 'todo'), 1) - 1);
  update public.agile_ideas set task_id = v_task where id = p_idea;
  return v_task;
end $$;

-- ============================================================= finding a time: a poll where you tick every time you can do
-- times marks this kind of poll, and each choice has a day and a time. It never closes on the last answer: whoever asked closes
-- it, or its day passes. Ordinary polls and everyone's votes are untouched.
alter table public.agile_polls
  add column if not exists times      boolean not null default false,
  add column if not exists meeting_id uuid;
alter table public.agile_poll_choices
  add column if not exists meets_on date,
  add column if not exists meets_at time;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'agile_polls_meeting_fk') then
    alter table public.agile_polls add constraint agile_polls_meeting_fk
      foreign key (group_id, meeting_id) references public.agile_meetings (group_id, id) on delete set null (meeting_id);
  end if;
end $$;
create table if not exists public.agile_poll_ticks (
  group_id  uuid not null,
  poll_id   uuid not null,
  choice_id uuid not null,
  user_id   uuid not null,
  primary key (choice_id, user_id),
  foreign key (group_id, poll_id)  references public.agile_polls (group_id, id) on delete cascade,
  foreign key (poll_id, choice_id) references public.agile_poll_choices (poll_id, id) on delete cascade,
  foreign key (group_id, user_id)  references public.agile_members (group_id, user_id) on delete cascade
);
create index if not exists agile_poll_ticks_poll_idx on public.agile_poll_ticks (poll_id);
create index if not exists agile_poll_ticks_group_idx on public.agile_poll_ticks (group_id, user_id);

-- As in 007, but counting ticks as well as votes. A poll only ever has one of the two.
create or replace function public.agile_poll_leaders(p_poll uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  with counts as (
    select v.choice_id, count(*) as n
    from (select group_id, choice_id, user_id from public.agile_poll_votes where poll_id = p_poll
          union all select group_id, choice_id, user_id from public.agile_poll_ticks where poll_id = p_poll) v
    join public.agile_members m on m.group_id = v.group_id and m.user_id = v.user_id
    group by v.choice_id)
  select coalesce(array_agg(choice_id), '{}') from counts where n = (select max(n) from counts);
$$;
-- As in 007, but never true for finding a time, so neither the last answer nor someone leaving closes it.
create or replace function public.agile_everyone_voted(p_poll uuid, p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agile_members where group_id = p_group)
    and not exists (select 1 from public.agile_polls p where p.id = p_poll and p.times)
    and not exists (select 1 from public.agile_members m where m.group_id = p_group
      and not exists (select 1 from public.agile_poll_votes v where v.poll_id = p_poll and v.user_id = m.user_id));
$$;

-- As in 007, with p_slots for finding a time: [{date, time}] instead of choices. The question and the choices or times are fixed
-- once someone has answered; the day it closes isn't.
drop function if exists public.agile_save_poll(uuid, uuid, text, date, text[]);
create or replace function public.agile_save_poll(p_poll uuid, p_group uuid, p_title text, p_closes_on date, p_choices text[], p_slots jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls; v_id uuid := p_poll; v_title text := btrim(p_title); v_choices text[]; v_times boolean := p_slots is not null; v_new boolean := p_choices is not null or p_slots is not null;
begin
  if p_closes_on < public.agile_today() then raise exception 'That day has gone' using errcode = '22023'; end if;
  if p_choices is not null and v_times then raise exception 'Choices or times, not both' using errcode = '22023'; end if;
  select array_agg(btrim(c) order by n) into v_choices from unnest(p_choices) with ordinality as u(c, n) where btrim(c) <> '';
  if p_choices is not null and coalesce(cardinality(v_choices), 0) not between 2 and 6 then
    raise exception 'A poll has 2 to 6 choices' using errcode = '22023';
  end if;
  if v_times and (jsonb_array_length(p_slots) not between 2 and 6 or exists (select 1 from jsonb_to_recordset(p_slots) as s("date" date, "time" time)
      where s."date" is null or s."time" is null or s."date" < public.agile_today())) then
    raise exception 'Give 2 to 6 days and times that have not gone' using errcode = '22023';
  end if;
  if v_id is null then
    if not public.agile_is_member(p_group) then raise exception 'You are not in that group' using errcode = '42501'; end if;
    if not v_new then raise exception 'A poll has 2 to 6 choices' using errcode = '22023'; end if;
    insert into public.agile_polls (group_id, title, closes_on, times, created_by) values (p_group, v_title, p_closes_on, v_times, auth.uid()) returning id into v_id;
  else
    p := public.agile_hold_poll(v_id);
    if p.created_by is distinct from auth.uid() then raise exception 'Only the person who asked can change a poll' using errcode = '42501'; end if;
    if public.agile_poll_is_over(p) then raise exception 'This poll is over' using errcode = 'AG002'; end if;
    if v_new and v_times <> p.times then raise exception 'That is the other kind of poll' using errcode = '22023'; end if;
    if (v_new or v_title <> p.title) and (exists (select 1 from public.agile_poll_votes v where v.poll_id = v_id) or exists (select 1 from public.agile_poll_ticks k where k.poll_id = v_id)) then
      raise exception 'Someone has voted' using errcode = 'AG001';
    end if;
    update public.agile_polls set title = v_title, closes_on = p_closes_on where id = v_id;
    p_group := p.group_id;
  end if;
  if v_new then
    delete from public.agile_poll_choices where poll_id = v_id;
    insert into public.agile_poll_choices (group_id, poll_id, label, position)
    select p_group, v_id, c, n from unnest(v_choices) with ordinality as u(c, n);
    insert into public.agile_poll_choices (group_id, poll_id, meets_on, meets_at, position, label)
    select p_group, v_id, s."date", s."time", row_number() over (order by s."date", s."time"),  -- like "Tue 26 Jan 2027, 5pm"
      to_char(s."date", 'Dy FMDD Mon YYYY') || ', ' || to_char(s."date" + s."time", case when extract(minute from s."time") = 0 then 'FMHH12am' else 'FMHH12.MIam' end)
    from jsonb_to_recordset(p_slots) as s("date" date, "time" time);
  end if;
  return v_id;
end $$;

-- As in 007, but not for finding a time, which has its own below.
create or replace function public.agile_vote(p_poll uuid, p_choice uuid default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll);
begin
  if public.agile_poll_is_over(p) then raise exception 'This poll is over' using errcode = 'AG002'; end if;
  if p.times then raise exception 'Tick the times you can do instead' using errcode = '22023'; end if;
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
-- Tick a time you can do, or untick it.
create or replace function public.agile_tick_time(p_poll uuid, p_choice uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll);
begin
  if public.agile_poll_is_over(p) then raise exception 'This poll is over' using errcode = 'AG002'; end if;
  if not p.times then raise exception 'This poll is one vote each' using errcode = '22023'; end if;
  if p_on then
    insert into public.agile_poll_ticks (group_id, poll_id, choice_id, user_id) values (p.group_id, p_poll, p_choice, auth.uid()) on conflict do nothing;
  else
    delete from public.agile_poll_ticks where poll_id = p_poll and choice_id = p_choice and user_id = auth.uid();
  end if;
end $$;
-- "Make it a meeting", at the time that won. Everyone who ticked it is down as going. Pressing it twice gives the same meeting.
create or replace function public.agile_poll_to_meeting(p_poll uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p public.agile_polls := public.agile_hold_poll(p_poll); v_lead uuid[] := public.agile_poll_leaders(p_poll); v_win uuid; v_id uuid;
begin
  if p.meeting_id is not null then return p.meeting_id; end if;
  v_win := coalesce(p.winner_id, case when cardinality(v_lead) = 1 then v_lead[1] end);
  if not p.times or v_win is null or not public.agile_poll_is_over(p) then raise exception 'No time has been decided yet' using errcode = '22023'; end if;
  insert into public.agile_meetings (group_id, title, meets_on, meets_at, created_by)
  select p.group_id, btrim(p.title), c.meets_on, c.meets_at, auth.uid() from public.agile_poll_choices c where c.id = v_win returning id into v_id;
  insert into public.agile_meeting_replies (group_id, meeting_id, user_id, reply)
  select k.group_id, v_id, k.user_id, 'yes' from public.agile_poll_ticks k where k.choice_id = v_win;
  update public.agile_polls set meeting_id = v_id, winner_id = v_win, closed_at = coalesce(closed_at, now()) where id = p_poll;
  return v_id;
end $$;
-- Once there is a meeting, the poll that chose its time can't be reopened or given another answer.
create or replace function public.agile_poll_has_meeting() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'There is already a meeting for this poll' using errcode = 'AG002'; end $$;
revoke all on function public.agile_poll_has_meeting() from public, anon, authenticated;
drop trigger if exists agile_poll_has_meeting on public.agile_polls;
create trigger agile_poll_has_meeting before update of winner_id, closed_at on public.agile_polls for each row
  when (old.meeting_id is not null and new.meeting_id is not null and (old.winner_id, old.closed_at) is distinct from (new.winner_id, new.closed_at))
  execute function public.agile_poll_has_meeting();

-- ============================================================= who can see and change the new tables
do $$
declare t text; p record;
begin
  foreach t in array array['agile_section_people', 'agile_handin', 'agile_check_items', 'agile_checks', 'agile_poll_ticks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    execute format('create policy %I on public.%I for select to authenticated using (public.agile_is_member(group_id))', t || '_read', t);
    -- Live updates (see 006).
    execute format('drop trigger if exists zz_say_changed on public.%I', t);
    execute format('create trigger zz_say_changed after insert or update or delete on public.%I for each row execute function public.agile_say_changed()', t);
  end loop;
end $$;
-- What is being handed in and the ticks on times only change through the functions above.
-- Anyone in the group can put someone on a section, or take them off.
grant insert, delete on public.agile_section_people to authenticated;
create policy agile_section_people_add on public.agile_section_people for insert to authenticated with check (public.agile_is_member(group_id));
create policy agile_section_people_delete on public.agile_section_people for delete to authenticated using (public.agile_is_member(group_id));
-- Anyone can add a line. Changing or deleting it: whoever added it, or the project's owner.
grant insert (id, group_id, text), update (text), delete on public.agile_check_items to authenticated;
create policy agile_check_items_add on public.agile_check_items for insert to authenticated
  with check (public.agile_is_member(group_id) and created_by = (select auth.uid()));
create policy agile_check_items_edit on public.agile_check_items for update to authenticated
  using (public.agile_is_member(group_id) and (created_by = (select auth.uid()) or public.agile_is_owner(group_id))) with check (public.agile_is_member(group_id));
create policy agile_check_items_delete on public.agile_check_items for delete to authenticated
  using (public.agile_is_member(group_id) and (created_by = (select auth.uid()) or public.agile_is_owner(group_id)));
-- The database fills in who ticked it, so you can only tick as yourself. Anyone can untick, because it's the group's list.
grant insert (group_id, item), delete on public.agile_checks to authenticated;
create policy agile_checks_add on public.agile_checks for insert to authenticated with check (public.agile_is_member(group_id) and user_id = (select auth.uid()));
create policy agile_checks_delete on public.agile_checks for delete to authenticated using (public.agile_is_member(group_id));

revoke all on function public.agile_poll_leaders(uuid), public.agile_everyone_voted(uuid, uuid) from public, anon, authenticated;
revoke all on function public.agile_save_sections(uuid, jsonb, jsonb), public.agile_restore_sections(uuid, jsonb, jsonb, uuid[]), public.agile_save_kinds(uuid, text[]),
  public.agile_hand_in(uuid, boolean), public.agile_idea_to_task(uuid), public.agile_save_poll(uuid, uuid, text, date, text[], jsonb), public.agile_vote(uuid, uuid),
  public.agile_tick_time(uuid, uuid, boolean), public.agile_poll_to_meeting(uuid) from public, anon;
grant execute on function public.agile_save_sections(uuid, jsonb, jsonb), public.agile_restore_sections(uuid, jsonb, jsonb, uuid[]), public.agile_save_kinds(uuid, text[]),
  public.agile_hand_in(uuid, boolean), public.agile_idea_to_task(uuid), public.agile_save_poll(uuid, uuid, text, date, text[], jsonb), public.agile_vote(uuid, uuid),
  public.agile_tick_time(uuid, uuid, boolean), public.agile_poll_to_meeting(uuid) to authenticated;

-- Let the app's door to the database notice the changes straight away.
notify pgrst, 'reload schema';
