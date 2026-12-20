-- InternCrawl 008: fields needed to import the Application List Data sheet
-- Safe to re-run. Only adds things; nothing is deleted or rewritten.

-- 1. Two new role types: insight and off_cycle -----------------------------
alter table public.roles drop constraint if exists roles_type_check;
alter table public.roles add constraint roles_type_check
  check (type in ('spring_week','summer_internship','placement','insight','off_cycle','graduate','other'));

alter table public.applications drop constraint if exists applications_type_check;
alter table public.applications add constraint applications_type_check
  check (type in ('spring_week','summer_internship','placement','insight','off_cycle','graduate','other'));

alter table public.role_history drop constraint if exists role_history_type_check;
alter table public.role_history add constraint role_history_type_check
  check (type in ('spring_week','summer_internship','placement','insight','off_cycle','graduate','other'));

-- 2. Application steps and the "offers out" tag ----------------------------
alter table public.roles
  -- Ordered steps for this role, e.g. {'Online assessment','HireVue video interview'}.
  -- Empty means the dashboard shows the standard four steps.
  add column if not exists stages text[] not null default '{}',
  -- True when applicants report offers have already gone out (dashboard shows a tag).
  add column if not exists offers_out boolean not null default false;

-- 3. Admin-only notes -------------------------------------------------------
-- A separate table so students can never read it (column-level hiding would
-- also hide it from admins, because both use the same database role).
create table if not exists public.role_admin_notes (
  role_id    uuid primary key references public.roles(id) on delete cascade,
  notes      text,
  updated_at timestamptz not null default now()
);

alter table public.role_admin_notes enable row level security;
revoke all on public.role_admin_notes from anon;

drop policy if exists role_admin_notes_admin_only on public.role_admin_notes;
create policy role_admin_notes_admin_only on public.role_admin_notes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
