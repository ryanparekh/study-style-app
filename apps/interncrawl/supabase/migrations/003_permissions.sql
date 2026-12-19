-- InternCrawl 003: who can see and change what (row-level security)
-- Safe to re-run: policies are dropped and recreated.

-- Helper: is the current user an admin? "security definer" lets it read
-- profiles without tripping the profiles rules themselves.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

-- Turn the rules on for every table.
alter table public.firms         enable row level security;
alter table public.roles         enable row level security;
alter table public.profiles      enable row level security;
alter table public.watchlist     enable row level security;
alter table public.applications  enable row level security;
alter table public.role_history  enable row level security;

-- Visitors who are not signed in get nothing at all.
revoke all on public.firms, public.roles, public.profiles, public.watchlist,
              public.applications, public.role_history from anon;

-- Signed-in students may NOT change is_admin or id on their own profile.
-- (Without this a student could make themselves admin.)
revoke insert, update, delete on public.profiles from authenticated;
grant  select on public.profiles to authenticated;
grant  update (year_of_study, target_roles) on public.profiles to authenticated;

-- ---------------------------------------------------------------- firms
drop policy if exists firms_read        on public.firms;
drop policy if exists firms_admin_write on public.firms;
create policy firms_read on public.firms
  for select to authenticated using (true);
create policy firms_admin_write on public.firms
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- roles
-- Students see verified roles only. Admins see everything (so they can
-- review and verify drafts).
drop policy if exists roles_read        on public.roles;
drop policy if exists roles_admin_write on public.roles;
create policy roles_read on public.roles
  for select to authenticated using (verified = true or public.is_admin());
create policy roles_admin_write on public.roles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------ role_history
drop policy if exists role_history_read        on public.role_history;
drop policy if exists role_history_admin_write on public.role_history;
create policy role_history_read on public.role_history
  for select to authenticated using (true);
create policy role_history_admin_write on public.role_history
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ------------------------------------------------------------- profiles
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- ------------------------------------------------------------ watchlist
drop policy if exists watchlist_own on public.watchlist;
create policy watchlist_own on public.watchlist
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- --------------------------------------------------------- applications
-- A student's application may only point at a role they are allowed to see
-- (the subquery below is itself filtered by the roles rules above).
drop policy if exists applications_own on public.applications;
create policy applications_own on public.applications
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (role_id is null or exists (select 1 from public.roles r where r.id = role_id))
  );
