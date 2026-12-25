-- Agile Space 001: tables for group projects. Safe to re-run. Changes no existing table.
-- Every table is locked (row-level security on, no rules yet) as soon as it exists,
-- so nobody can read anything until 002 adds the rules.

-- ------------------------------------------------------------- projects and people
create table if not exists public.agile_groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  module     text check (char_length(module) <= 120),
  due_on     date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.agile_members (
  group_id  uuid not null references public.agile_groups(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  role      text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists agile_members_user_idx on public.agile_members (user_id);
create unique index if not exists agile_members_one_owner on public.agile_members (group_id) where role = 'owner';

-- The code is two random UUIDs joined together, made by the database, so it can't be guessed.
create table if not exists public.agile_invites (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  code       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  cancelled  boolean not null default false
);
create index if not exists agile_invites_group_idx on public.agile_invites (group_id);

create table if not exists public.agile_sections (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 80),
  marks      numeric(5, 1) check (marks between 0 and 1000),
  position   double precision not null default 0,
  created_at timestamptz not null default now(),
  unique (group_id, id)
);

-- ------------------------------------------------------------- the Board
-- Links between items always include the group, so the database itself refuses a task,
-- person or section from another group. When a person leaves, their name comes off the task.
create table if not exists public.agile_tasks (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  section_id uuid,
  owner_id   uuid,
  checker_id uuid,
  due_on     date,
  col        text not null default 'todo' check (col in ('todo', 'doing', 'review', 'done')),
  position   double precision not null default 0,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, id),
  constraint agile_tasks_checker_is_someone_else check (checker_id <> owner_id),
  foreign key (group_id, section_id) references public.agile_sections (group_id, id) on delete set null (section_id),
  foreign key (group_id, owner_id)   references public.agile_members (group_id, user_id) on delete set null (owner_id),
  foreign key (group_id, checker_id) references public.agile_members (group_id, user_id) on delete set null (checker_id)
);
create index if not exists agile_tasks_board_idx on public.agile_tasks (group_id, col, position);

-- The link at the top of each column: a web address or an uploaded file, never both.
create table if not exists public.agile_links (
  group_id     uuid not null references public.agile_groups(id) on delete cascade,
  slot         text not null check (slot in ('brief', 'deck', 'first', 'checklist')),
  url          text check (url ~* '^https?://' and char_length(url) <= 2000),
  storage_path text,
  file_name    text check (char_length(file_name) between 1 and 255),
  created_by   uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at   timestamptz not null default now(),
  primary key (group_id, slot),
  constraint agile_links_one_kind check (num_nonnulls(url, storage_path) = 1),
  constraint agile_links_own_folder check (storage_path is null or starts_with(storage_path, group_id::text || '/'))
);

create table if not exists public.agile_nudges (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  task_id    uuid not null,
  from_user  uuid not null,
  to_user    uuid not null check (to_user <> from_user),
  nudged_on  date not null default current_date,
  created_at timestamptz not null default now(),
  seen       boolean not null default false,
  unique (task_id, from_user, nudged_on),
  foreign key (group_id, task_id)   references public.agile_tasks (group_id, id) on delete cascade,
  foreign key (group_id, from_user) references public.agile_members (group_id, user_id) on delete cascade,
  foreign key (group_id, to_user)   references public.agile_members (group_id, user_id) on delete cascade
);
create index if not exists agile_nudges_to_idx on public.agile_nudges (to_user) where not seen;

-- ------------------------------------------------------------- the Huddle
create table if not exists public.agile_meetings (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  meets_on   date not null,
  meets_at   time,
  place      text check (char_length(place) <= 300),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (group_id, id)
);

create table if not exists public.agile_meeting_replies (
  group_id   uuid not null,
  meeting_id uuid not null,
  user_id    uuid not null default auth.uid(),
  reply      text not null check (reply in ('yes', 'no')),
  primary key (meeting_id, user_id),
  foreign key (group_id, meeting_id) references public.agile_meetings (group_id, id) on delete cascade,
  foreign key (group_id, user_id)    references public.agile_members (group_id, user_id) on delete cascade
);

-- Notes and ideas hold structured data (the editor's document), never raw HTML.
-- version goes up by one with each edit, so a save can tell if a teammate got there first.
create table if not exists public.agile_ideas (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  content    jsonb not null default '{"type":"doc","content":[]}',
  task_id    uuid unique,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  version    integer not null default 1,
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (group_id, id),
  constraint agile_ideas_content_ok check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 1048576),
  foreign key (group_id, task_id) references public.agile_tasks (group_id, id) on delete set null (task_id)
);

create table if not exists public.agile_idea_likes (
  group_id uuid not null,
  idea_id  uuid not null,
  user_id  uuid not null default auth.uid(),
  primary key (idea_id, user_id),
  foreign key (group_id, idea_id) references public.agile_ideas (group_id, id) on delete cascade,
  foreign key (group_id, user_id) references public.agile_members (group_id, user_id) on delete cascade
);

create table if not exists public.agile_notes (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references public.agile_groups(id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  content    jsonb not null default '{"type":"doc","content":[]}',
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  version    integer not null default 1,
  updated_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (group_id, id),
  constraint agile_notes_content_ok check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 1048576)
);

create table if not exists public.agile_files (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references public.agile_groups(id) on delete cascade,
  label        text not null check (char_length(btrim(label)) between 1 and 200),
  file_name    text not null check (char_length(file_name) between 1 and 255),
  storage_path text not null unique,
  size         bigint not null check (size between 0 and 26214400),
  mime         text not null check (char_length(mime) <= 200),
  task_id      uuid,
  created_by   uuid default auth.uid() references auth.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint agile_files_own_folder check (starts_with(storage_path, group_id::text || '/')),
  foreign key (group_id, task_id) references public.agile_tasks (group_id, id) on delete set null (task_id)
);

create index if not exists agile_sections_group_idx on public.agile_sections (group_id);
create index if not exists agile_meetings_group_idx on public.agile_meetings (group_id);
create index if not exists agile_ideas_group_idx on public.agile_ideas (group_id);
create index if not exists agile_notes_group_idx on public.agile_notes (group_id);
create index if not exists agile_files_group_idx on public.agile_files (group_id);

-- ------------------------------------------------------------- lock everything
do $$
declare t text;
begin
  foreach t in array array['agile_groups', 'agile_members', 'agile_invites', 'agile_sections', 'agile_tasks', 'agile_links',
    'agile_nudges', 'agile_meetings', 'agile_meeting_replies', 'agile_ideas', 'agile_idea_likes', 'agile_notes', 'agile_files']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ------------------------------------------------------------- things that happen by themselves
-- Who edited last, when, and the version number are set here, so the browser can't fake them.
create or replace function public.agile_touch_doc() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.title, new.content) is distinct from (old.title, old.content) then
    new.version    := old.version + 1;
    new.updated_by := auth.uid();
    new.updated_at := now();
  end if;
  return new;
end $$;
drop trigger if exists agile_touch_doc on public.agile_ideas;
create trigger agile_touch_doc before update on public.agile_ideas for each row execute function public.agile_touch_doc();
drop trigger if exists agile_touch_doc on public.agile_notes;
create trigger agile_touch_doc before update on public.agile_notes for each row execute function public.agile_touch_doc();

create or replace function public.agile_touch_updated() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists agile_touch_updated on public.agile_tasks;
create trigger agile_touch_updated before update on public.agile_tasks for each row execute function public.agile_touch_updated();
drop trigger if exists agile_touch_updated on public.agile_links;
create trigger agile_touch_updated before update on public.agile_links for each row execute function public.agile_touch_updated();

-- When someone leaves, is removed or deletes their account:
--   * if they were the owner, whoever has been there longest becomes the owner
--   * if nobody is left, the project goes too (no one could ever open it again)
--   * if the owner removed them, open invite links are cancelled, so they can't walk back in
create or replace function public.agile_after_member_left() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.agile_groups where id = old.group_id for update;
  if not found then return null; end if;  -- the whole project is being deleted
  if not exists (select 1 from public.agile_members where group_id = old.group_id) then
    delete from public.agile_groups where id = old.group_id;
    return null;
  end if;
  if not exists (select 1 from public.agile_members where group_id = old.group_id and role = 'owner') then
    update public.agile_members set role = 'owner'
    where group_id = old.group_id
      and user_id = (select m.user_id from public.agile_members m where m.group_id = old.group_id order by m.joined_at, m.user_id limit 1);
  end if;
  if auth.uid() is not null and auth.uid() <> old.user_id then
    update public.agile_invites set cancelled = true where group_id = old.group_id and not cancelled;
  end if;
  return null;
end $$;
revoke all on function public.agile_after_member_left() from public, anon, authenticated;
drop trigger if exists agile_after_member_left on public.agile_members;
create trigger agile_after_member_left after delete on public.agile_members for each row execute function public.agile_after_member_left();
