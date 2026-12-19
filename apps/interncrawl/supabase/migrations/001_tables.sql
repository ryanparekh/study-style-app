-- InternCrawl 001: tables
-- Safe to re-run: every statement uses "if not exists".
-- Run this FIRST, then 002, then 003.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- firms
create table if not exists public.firms (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  careers_url text,
  sector      text,
  site_type   text not null default 'unknown'
              check (site_type in ('greenhouse','lever','smartrecruiters','workday','oracle','custom','unknown')),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- roles
-- Only roles added by the admin live here. Student-added roles live in
-- public.applications and never in this table.
create table if not exists public.roles (
  id             uuid primary key default gen_random_uuid(),
  firm_id        uuid not null references public.firms(id) on delete cascade,
  title          text not null,
  type           text not null default 'other'
                 check (type in ('spring_week','summer_internship','placement','graduate','other')),
  status         text not null default 'live'
                 check (status in ('live','opening_soon','closed')),
  locations      text[] not null default '{}',
  opens_on       date,
  deadline       date,
  deadline_type  text not null default 'unknown'
                 check (deadline_type in ('fixed','rolling','unknown')),
  date_certainty text not null default 'expected'
                 check (date_certainty in ('confirmed','expected')),
  apply_url      text,
  source_note    text,
  verified       boolean not null default false,
  last_checked_on date,
  created_by     uuid references auth.users(id) on delete set null,  -- null for roles the admin adds
  created_at     timestamptz not null default now()
);
create index if not exists roles_firm_id_idx on public.roles(firm_id);

-- ------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  year_of_study text,
  target_roles  text[] not null default '{}',
  is_admin      boolean not null default false,
  created_at    timestamptz not null default now()
);

-- ------------------------------------------------------------ watchlist
create table if not exists public.watchlist (
  user_id uuid not null references auth.users(id) on delete cascade,
  firm_id uuid not null references public.firms(id) on delete cascade,
  primary key (user_id, firm_id)
);

-- --------------------------------------------------------- applications
-- Either points at a real role (role_id) or holds the student's own details
-- (firm_name, title, ...) for a role they added from a link.
create table if not exists public.applications (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users(id) on delete cascade,
  role_id             uuid references public.roles(id) on delete set null,
  firm_name           text,
  title               text,
  type                text check (type in ('spring_week','summer_internship','placement','graduate','other')),
  locations           text[] not null default '{}',
  opens_on            date,
  deadline            date,
  deadline_type       text check (deadline_type in ('fixed','rolling','unknown')),
  apply_url           text,
  extracted_from_link boolean not null default false,
  extraction_status   text check (extraction_status in ('read','partial','manual')),
  stage               text not null default 'saved'
                      check (stage in ('saved','applied','online_test','video_interview','assessment_centre','offer','rejected')),
  applied_on          date,
  notes               text,
  created_at          timestamptz not null default now()
);
create index if not exists applications_user_id_idx on public.applications(user_id);

-- --------------------------------------------------------- role_history
create table if not exists public.role_history (
  id        uuid primary key default gen_random_uuid(),
  firm_id   uuid not null references public.firms(id) on delete cascade,
  title     text not null,
  type      text check (type in ('spring_week','summer_internship','placement','graduate','other')),
  opened_on date,
  closed_on date,
  year      integer
);
create index if not exists role_history_firm_id_idx on public.role_history(firm_id);
