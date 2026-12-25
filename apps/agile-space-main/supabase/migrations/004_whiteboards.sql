-- Whiteboard 004: boards, who can open them, and one person editing at a time.
-- Run after 003. Safe to re-run. Changes no existing table.
-- Not called agile_...: a board belongs to a student, and optionally to a group.

create table if not exists public.whiteboards (
  id             uuid primary key default gen_random_uuid(),
  name           text not null default 'Untitled board' check (char_length(btrim(name)) between 1 and 120),
  owner_id       uuid default auth.uid() references auth.users(id) on delete set null,
  group_id       uuid references public.agile_groups(id) on delete cascade,
  scene          jsonb not null default '{"elements":[]}',
  search_text    text not null default '' check (char_length(search_text) <= 200000),
  preview_path   text,
  version        integer not null default 1,
  created_at     timestamptz not null default now(),
  updated_by     uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at     timestamptz not null default now(),
  -- Who is editing now. A "session" is one open browser tab, so the same board open in two
  -- tabs can't overwrite itself either.
  editor_id      uuid references auth.users(id) on delete set null,
  editor_session uuid,
  editor_seen_at timestamptz,
  saved_session  uuid,   -- the tab that made the latest save
  copy_of        uuid,   -- set when this is a late save kept as a separate copy
  constraint whiteboards_scene_ok check (jsonb_typeof(scene) = 'object' and octet_length(scene::text) <= 5242880),
  constraint whiteboards_own_folder check (preview_path is null or starts_with(preview_path, id::text || '/'))
);
create index if not exists whiteboards_owner_idx on public.whiteboards (owner_id);
create index if not exists whiteboards_group_idx on public.whiteboards (group_id);
create index if not exists whiteboards_copy_idx on public.whiteboards (copy_of) where copy_of is not null;
alter table public.whiteboards enable row level security;
revoke all on public.whiteboards from anon, authenticated;
grant all on public.whiteboards to service_role;

-- If someone deletes their account their personal boards go too. Group boards stay.
create or replace function public.whiteboard_owner_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin delete from public.whiteboards where id = new.id; return null; end $$;
drop trigger if exists whiteboard_owner_gone on public.whiteboards;
create trigger whiteboard_owner_gone after update of owner_id on public.whiteboards
  for each row when (new.owner_id is null and new.group_id is null) execute function public.whiteboard_owner_gone();

-- ------------------------------------------------------------- who can do what
-- No group: only the owner. With a group: every member, for as long as they are a member.
create or replace function public.whiteboard_can_open(p_board uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.whiteboards b where b.id = p_board
    and case when b.group_id is null then b.owner_id = auth.uid() else public.agile_is_member(b.group_id) end);
$$;
-- Deleting: whoever made it (while they can still open it) or the group's owner.
create or replace function public.whiteboard_can_delete(p_board uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.whiteboards b where b.id = p_board
    and case when b.group_id is null then b.owner_id = auth.uid()
             else public.agile_is_member(b.group_id) and (b.owner_id = auth.uid() or public.agile_is_owner(b.group_id)) end);
$$;

drop policy if exists whiteboards_read   on public.whiteboards;
drop policy if exists whiteboards_add    on public.whiteboards;
drop policy if exists whiteboards_rename on public.whiteboards;
drop policy if exists whiteboards_delete on public.whiteboards;
create policy whiteboards_read on public.whiteboards for select to authenticated
  using (case when group_id is null then owner_id = (select auth.uid()) else public.agile_is_member(group_id) end);
create policy whiteboards_add on public.whiteboards for insert to authenticated
  with check (owner_id = (select auth.uid()) and (group_id is null or public.agile_is_member(group_id)));
create policy whiteboards_rename on public.whiteboards for update to authenticated
  using (case when group_id is null then owner_id = (select auth.uid()) else public.agile_is_member(group_id) end)
  with check (case when group_id is null then owner_id = (select auth.uid()) else public.agile_is_member(group_id) end);
create policy whiteboards_delete on public.whiteboards for delete to authenticated
  using (case when group_id is null then owner_id = (select auth.uid())
              else public.agile_is_member(group_id) and (owner_id = (select auth.uid()) or public.agile_is_owner(group_id)) end);
-- The name is the only thing the browser may change directly. The drawing, the group and who is
-- editing only change through the functions below.
grant select, insert (id, name, group_id, scene, search_text), update (name), delete on public.whiteboards to authenticated;

-- ------------------------------------------------------------- one person at a time
create or replace function public.whiteboard_is_free(b public.whiteboards, p_session uuid) returns boolean
language sql stable set search_path = '' as $$
  select b.editor_id is null
      or (b.editor_id = auth.uid() and b.editor_session = p_session)
      or b.editor_seen_at is null
      or b.editor_seen_at < now() - interval '2 minutes';
$$;

-- Ask to edit. status: editing (it's yours), watching (someone else has it) or unknown (no such board for you).
-- p_take_over only works on yourself: it moves editing here from another of your own tabs.
-- Load the drawing after this says "editing", so you start from the latest version.
create or replace function public.whiteboard_start_editing(p_board uuid, p_session uuid, p_take_over boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.whiteboards;
begin
  if p_session is null then raise exception 'Missing session' using errcode = '22023'; end if;
  select * into b from public.whiteboards where id = p_board for update;
  if not found or not public.whiteboard_can_open(p_board) then return jsonb_build_object('status', 'unknown'); end if;
  if public.whiteboard_is_free(b, p_session) or (p_take_over and b.editor_id = auth.uid()) then
    update public.whiteboards set editor_id = auth.uid(), editor_session = p_session, editor_seen_at = now() where id = p_board;
    return jsonb_build_object('status', 'editing', 'version', b.version);
  end if;
  return jsonb_build_object('status', 'watching', 'version', b.version, 'editor_id', b.editor_id, 'you', b.editor_id = auth.uid(),
    'editor_name', (select p.full_name from public.profiles p where p.id = b.editor_id));
end $$;

-- Sent every so often while someone is drawing. False means someone else has taken over.
create or replace function public.whiteboard_still_editing(p_board uuid, p_session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.whiteboard_can_open(p_board) then return false; end if;
  update public.whiteboards set editor_seen_at = now()
  where id = p_board and editor_id = auth.uid() and editor_session = p_session;
  return found;
end $$;

create or replace function public.whiteboard_stop_editing(p_board uuid, p_session uuid) returns void
language sql security definer set search_path = '' as $$
  update public.whiteboards set editor_id = null, editor_session = null, editor_seen_at = null
  where id = p_board and editor_id = auth.uid() and editor_session = p_session;
$$;

-- Save the drawing. p_version is the version it was drawn on top of.
--   saved: it went in as the new latest version
--   copy:  someone else has changed or taken over the board since (or it's gone, or you've left the
--          group), so this drawing is kept as a separate board and nothing is overwritten.
-- Sending the same save twice is safe, which matters when a connection drops before the answer arrives.
create or replace function public.whiteboard_save(p_board uuid, p_session uuid, p_version integer, p_scene jsonb,
  p_search_text text default '', p_preview_path text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.whiteboards; c public.whiteboards; v_open boolean; v_name text;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_session is null then raise exception 'Missing session' using errcode = '22023'; end if;
  select * into b from public.whiteboards where id = p_board for update;
  v_open := found and public.whiteboard_can_open(p_board);

  if v_open and public.whiteboard_is_free(b, p_session) and (b.version = p_version or b.saved_session = p_session) then
    update public.whiteboards set scene = p_scene, search_text = left(coalesce(p_search_text, ''), 200000),
      preview_path = coalesce(p_preview_path, preview_path), version = b.version + 1, updated_by = auth.uid(), updated_at = now(),
      saved_session = p_session, editor_id = auth.uid(), editor_session = p_session, editor_seen_at = now()
    where id = p_board;
    return jsonb_build_object('status', 'saved', 'board_id', p_board, 'version', b.version + 1);
  end if;

  -- One lock per person, board and tab, so a repeated late save updates its copy instead of making another.
  perform pg_advisory_xact_lock(hashtextextended(p_board::text || p_session::text || auth.uid()::text, 0));
  select * into c from public.whiteboards where copy_of = p_board and saved_session = p_session and owner_id = auth.uid()
    order by created_at desc limit 1 for update;
  if found then
    update public.whiteboards set scene = p_scene, search_text = left(coalesce(p_search_text, ''), 200000), version = c.version + 1,
      updated_by = auth.uid(), updated_at = now() where id = c.id;
    return jsonb_build_object('status', 'copy', 'board_id', c.id, 'version', c.version + 1, 'name', c.name);
  end if;
  v_name := case when v_open then b.name else 'Recovered board' end;
  select left(v_name, 80) || ' (' || coalesce(left(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 30) || '’s copy', 'copy') || ')'
    into v_name from (select 1) one left join public.profiles p on p.id = auth.uid();
  insert into public.whiteboards (name, owner_id, group_id, scene, search_text, updated_by, saved_session, copy_of, editor_id, editor_session, editor_seen_at)
  values (v_name, auth.uid(), case when v_open then b.group_id end, p_scene, left(coalesce(p_search_text, ''), 200000), auth.uid(),
          p_session, p_board, auth.uid(), p_session, now())
  returning * into c;
  return jsonb_build_object('status', 'copy', 'board_id', c.id, 'version', c.version, 'name', c.name);
end $$;

-- Share a personal board with one of your groups. Boards can go into a group but not out again;
-- to take one with you, duplicate it.
create or replace function public.whiteboard_move_to_group(p_board uuid, p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.agile_is_member(p_group) then raise exception 'You are not in that group' using errcode = '42501'; end if;
  update public.whiteboards set group_id = p_group where id = p_board and owner_id = auth.uid() and group_id is null;
  if not found then raise exception 'Only your own personal boards can be moved into a group' using errcode = '42501'; end if;
end $$;

-- ------------------------------------------------------------- which notes and ideas show a board
-- Notes store only the board's ID. This list is kept up to date by the database from what is inside each
-- note, so it can refuse a board from another group and answer "is this board used in a note?".
create table if not exists public.agile_note_boards (
  id       uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  board_id uuid not null references public.whiteboards(id) on delete cascade,
  note_id  uuid,
  idea_id  uuid,
  check (num_nonnulls(note_id, idea_id) = 1),
  unique (note_id, board_id),
  unique (idea_id, board_id),
  foreign key (group_id, note_id) references public.agile_notes (group_id, id) on delete cascade,
  foreign key (group_id, idea_id) references public.agile_ideas (group_id, id) on delete cascade
);
create index if not exists agile_note_boards_board_idx on public.agile_note_boards (board_id);
alter table public.agile_note_boards enable row level security;
revoke all on public.agile_note_boards from anon, authenticated;
grant select on public.agile_note_boards to authenticated;
grant all on public.agile_note_boards to service_role;
drop policy if exists agile_note_boards_read on public.agile_note_boards;
create policy agile_note_boards_read on public.agile_note_boards for select to authenticated using (public.agile_is_member(group_id));

create or replace function public.agile_sync_note_boards() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[]; v_note uuid; v_idea uuid;
begin
  if tg_table_name = 'agile_notes' then v_note := new.id; else v_idea := new.id; end if;
  select coalesce(array_agg(distinct x::uuid), '{}') into v_ids
  from (select n #>> '{attrs,board}' as x from jsonb_path_query(new.content, '$.**') n
        where jsonb_typeof(n) = 'object' and n ->> 'type' = 'whiteboard') q
  where x ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  if exists (select 1 from public.whiteboards b where b.id = any (v_ids) and b.group_id is distinct from new.group_id) then
    raise exception 'A note can only show a board from its own group' using errcode = '42501';
  end if;
  delete from public.agile_note_boards where (note_id = v_note or idea_id = v_idea) and board_id <> all (v_ids);
  -- A board that has since been deleted is skipped, so the note can still be edited.
  insert into public.agile_note_boards (group_id, board_id, note_id, idea_id)
  select new.group_id, b.id, v_note, v_idea from public.whiteboards b where b.id = any (v_ids)
  on conflict do nothing;
  return null;
end $$;
drop trigger if exists agile_sync_note_boards on public.agile_notes;
create trigger agile_sync_note_boards after insert or update of content on public.agile_notes for each row execute function public.agile_sync_note_boards();
drop trigger if exists agile_sync_note_boards on public.agile_ideas;
create trigger agile_sync_note_boards after insert or update of content on public.agile_ideas for each row execute function public.agile_sync_note_boards();

-- ------------------------------------------------------------- who may call what
revoke all on function public.whiteboard_owner_gone(), public.agile_sync_note_boards(),
  public.whiteboard_is_free(public.whiteboards, uuid) from public, anon, authenticated;
revoke all on function public.whiteboard_can_open(uuid), public.whiteboard_can_delete(uuid),
  public.whiteboard_start_editing(uuid, uuid, boolean), public.whiteboard_still_editing(uuid, uuid), public.whiteboard_stop_editing(uuid, uuid),
  public.whiteboard_save(uuid, uuid, integer, jsonb, text, text), public.whiteboard_move_to_group(uuid, uuid) from public, anon;
grant execute on function public.whiteboard_can_open(uuid), public.whiteboard_can_delete(uuid),
  public.whiteboard_start_editing(uuid, uuid, boolean), public.whiteboard_still_editing(uuid, uuid), public.whiteboard_stop_editing(uuid, uuid),
  public.whiteboard_save(uuid, uuid, integer, jsonb, text, text), public.whiteboard_move_to_group(uuid, uuid) to authenticated;
