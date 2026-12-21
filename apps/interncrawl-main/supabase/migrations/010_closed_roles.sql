-- InternCrawl 010: closed roles
-- Safe to re-run. Nothing is deleted. Run AFTER 001-009.
--
-- Closed roles are kept. They sit in the students' Closed tab for 30 days, then drop out of
-- students' views (the app hides them) but stay here, where they feed "last year opened".
--
-- This migration adds:
--   1. roles.closed_at and roles.closed_reason
--   2. role_history.role_id / event / reason, so every close and reopen is on record
--   3. a trigger that writes that role_history row whenever a role is closed or reopened
--      (so the nightly job, the admin "Close role" button and a hand edit all behave the same)
--   4. close_expired_roles(): closes fixed-deadline roles whose deadline day has passed
--   5. a pg_cron schedule that runs it every night at 02:00 London time

-- 1. roles ---------------------------------------------------------------------
alter table public.roles
  add column if not exists closed_at     timestamptz,
  add column if not exists closed_reason text;

alter table public.roles drop constraint if exists roles_closed_reason_check;
alter table public.roles add constraint roles_closed_reason_check
  check (closed_reason is null or closed_reason in ('deadline_passed','manual','page_closed'));

-- 2. role_history --------------------------------------------------------------
alter table public.role_history
  add column if not exists role_id uuid references public.roles(id) on delete set null,
  add column if not exists event   text,
  add column if not exists reason  text;

alter table public.role_history drop constraint if exists role_history_event_check;
alter table public.role_history add constraint role_history_event_check
  check (event is null or event in ('closed','reopened'));

create index if not exists role_history_role_id_idx on public.role_history(role_id);

-- 3. Record every close and reopen --------------------------------------------
-- A "closed" row carries the role's opening date (opened_on) so it feeds last year's
-- prediction. A "reopened" row has no dates, so the app's "last year opened" ignores it.
create or replace function public.log_role_close_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
begin
  if new.status = 'closed' and old.status is distinct from 'closed' then
    insert into public.role_history (firm_id, title, type, opened_on, closed_on, year, role_id, event, reason)
    values (new.firm_id, new.title, new.type, new.opens_on, today,
            extract(year from coalesce(new.opens_on, today))::int, new.id, 'closed', new.closed_reason);
  elsif old.status = 'closed' and new.status is distinct from 'closed' then
    insert into public.role_history (firm_id, title, type, opened_on, closed_on, year, role_id, event, reason)
    values (new.firm_id, new.title, new.type, null, null,
            extract(year from today)::int, new.id, 'reopened', null);
  end if;
  return new;
end;
$$;

drop trigger if exists roles_log_close_change on public.roles;
create trigger roles_log_close_change
  after update of status on public.roles
  for each row
  when (old.status is distinct from new.status)
  execute function public.log_role_close_change();

-- 4. The nightly closer --------------------------------------------------------
-- Only fixed deadlines. The deadline day itself still counts as open, so a role is closed
-- once its deadline is BEFORE today (London). Rolling and unknown deadlines are never touched.
create or replace function public.close_expired_roles()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  with closed as (
    update public.roles
       set status = 'closed', closed_at = now(), closed_reason = 'deadline_passed'
     where deadline_type = 'fixed'
       and deadline is not null
       and deadline < (now() at time zone 'Europe/London')::date
       and status <> 'closed'
    returning 1
  )
  select count(*) into n from closed;
  return n;
end;
$$;

-- pg_cron counts in UTC, so it calls this twice a night (01:00 and 02:00 UTC) and this only
-- goes ahead when it is 02:00 in London. That keeps "02:00 London" right through the clock changes.
create or replace function public.close_expired_roles_nightly()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if extract(hour from (now() at time zone 'Europe/London')) <> 2 then
    return 0;
  end if;
  return public.close_expired_roles();
end;
$$;

-- Nobody signs in and calls these: only the database's own scheduler (and you, in the SQL editor).
revoke all on function public.close_expired_roles()         from public, anon, authenticated;
revoke all on function public.close_expired_roles_nightly() from public, anon, authenticated;

-- 5. The schedule --------------------------------------------------------------
-- Needs the pg_cron extension (Supabase: Database > Extensions > pg_cron, or the line below).
create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'close-expired-roles';
select cron.schedule('close-expired-roles', '0 1,2 * * *', $job$select public.close_expired_roles_nightly()$job$);

-- To run it by hand once (ignores the 02:00 check):  select public.close_expired_roles();
