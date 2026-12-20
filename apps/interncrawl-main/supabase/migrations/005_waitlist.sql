-- InternCrawl/StudyStyle 005: the waitlist (email only, no account)
-- Safe to re-run. Run AFTER 001-004.
--
-- Anyone (even not signed in) can ADD themselves. Nobody can read, change or
-- delete entries from the website; only you can, in the Supabase dashboard.

create table if not exists public.waitlist (
  id             uuid primary key default gen_random_uuid(),
  full_name      text not null check (char_length(btrim(full_name)) between 1 and 100),
  email          text not null check (char_length(email) <= 254 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  year_of_study  text not null check (char_length(year_of_study) between 1 and 50),
  interested_apps text[] not null default '{}'
                 check (cardinality(interested_apps) between 1 and 12),
  consented      boolean not null check (consented),   -- ticked "email me when my apps go live"
  consented_at   timestamptz not null default now(),
  -- For the launch emails (set by you / a script, never by the website):
  notified_apps  text[] not null default '{}',          -- apps we have already emailed them about
  unsubscribed_at timestamptz,
  created_at     timestamptz not null default now()
);

-- One entry per email address, ignoring upper/lower case.
create unique index if not exists waitlist_email_unique on public.waitlist (lower(email));

alter table public.waitlist enable row level security;

-- Website visitors may only INSERT, and only these columns.
revoke all on public.waitlist from anon, authenticated;
grant insert (full_name, email, year_of_study, interested_apps, consented) on public.waitlist to anon, authenticated;

drop policy if exists waitlist_insert on public.waitlist;
create policy waitlist_insert on public.waitlist
  for insert to anon, authenticated with check (true);
-- No select / update / delete policy: nobody on the website can read the list.
