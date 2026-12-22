-- Review queue for roles. Sheets, and later crawlers and the email check, put proposed roles here.
-- Nothing reaches students until an admin approves it, and a new role always starts unverified.
-- Safe to run more than once.

-- 1. A unique key for every role ----------------------------------------------------------------
-- The tidied apply link plus the title. Same role in, same key, so re-imports never add it twice.
-- (src/lib/roleRef.js does the same job in the browser; keep the two in step.)
create or replace function public.make_role_ref(url text, title text) returns text
language sql immutable as $$
  select coalesce(b.base, 'no-link') || '#' ||
         trim(both '-' from regexp_replace(replace(lower(coalesce(title, '')), '&', ' and '), '[^a-z0-9]+', '-', 'g'))
  from (
    select case
      when m is null then nullif(lower(btrim(coalesce(url, ''))), '')
      else regexp_replace(lower(m[1]), '^www\.', '') || regexp_replace(lower(m[2]), '/+$', '') ||
           coalesce((select '?' || string_agg(p, '&' order by p)
                     from unnest(string_to_array(lower(coalesce(m[3], '')), '&')) p
                     where p <> '' and p !~ '^(utm_|fbclid|gclid|mc_|_hs|source=|src=|ref=|referrer|trk|campaign|sid=)'), '')
    end as base
    from (select regexp_match(btrim(coalesce(url, '')), '^[a-zA-Z][a-zA-Z0-9+.-]*://([^/?#]+)([^?#]*)(?:\?([^#]*))?') as m) x
  ) b
$$;

alter table public.roles add column if not exists ref text;

-- Give the roles you already have their keys (a role is skipped if another already has the same key).
with c as (
  select id, public.make_role_ref(apply_url, title) as r,
         row_number() over (partition by public.make_role_ref(apply_url, title) order by created_at, id) as n
  from public.roles where ref is null
)
update public.roles set ref = c.r from c
where roles.id = c.id and c.n = 1 and not exists (select 1 from public.roles x where x.ref = c.r);

create unique index if not exists roles_ref_key on public.roles (ref) where ref is not null;

-- A role added by hand gets its key too (and a clear error if the same role already exists).
create or replace function public.roles_set_ref() returns trigger language plpgsql as $$
begin
  if new.ref is null then new.ref := public.make_role_ref(new.apply_url, new.title); end if;
  return new;
end $$;
drop trigger if exists roles_set_ref on public.roles;
create trigger roles_set_ref before insert on public.roles for each row execute function public.roles_set_ref();

-- 2. Employer name matches you have confirmed ----------------------------------------------------
-- "Goldman Sachs International" -> Goldman Sachs. Saved once, applied automatically afterwards.
create table if not exists public.firm_aliases (
  alias_norm text primary key,
  firm_id    uuid not null references public.firms(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 3. The queue -----------------------------------------------------------------------------------
create table if not exists public.role_candidates (
  id          uuid primary key default gen_random_uuid(),
  ref         text not null,
  kind        text not null check (kind in ('new', 'changed')),
  status      text not null default 'pending' check (status in ('pending', 'approved', 'skipped')),
  source      text not null default 'sheet' check (source in ('sheet', 'crawler', 'email', 'manual')),
  source_note text,                                  -- e.g. the file name and row
  firm_id     uuid not null references public.firms(id) on delete cascade,
  role_id     uuid references public.roles(id) on delete cascade,   -- the live role, for 'changed'
  payload     jsonb not null,                        -- the proposed role (roles column names)
  changes     jsonb not null default '{}'::jsonb,    -- for 'changed': { field: { old, new } }
  admin_notes text,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  uuid references auth.users(id) on delete set null
);
-- One pending proposal per role: importing again replaces it rather than stacking up copies.
create unique index if not exists role_candidates_pending_ref on public.role_candidates (ref) where status = 'pending';
create index if not exists role_candidates_status_idx on public.role_candidates (status, created_at);

alter table public.firm_aliases    enable row level security;
alter table public.role_candidates enable row level security;
revoke all on public.firm_aliases, public.role_candidates from anon;
drop policy if exists firm_aliases_admin_only    on public.firm_aliases;
drop policy if exists role_candidates_admin_only on public.role_candidates;
create policy firm_aliases_admin_only    on public.firm_aliases    for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy role_candidates_admin_only on public.role_candidates for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 4. Approve one proposal ------------------------------------------------------------------------
-- New: creates the role (unverified). Changed: applies only the fields that differ. Either way the proposal
-- is marked approved. Admins only. Returns the role id.
create or replace function public.approve_role_candidate(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare c public.role_candidates; r public.roles; rid uuid;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into c from public.role_candidates where id = p_id and status = 'pending' for update;
  if not found then raise exception 'That proposal is not waiting for review'; end if;
  r := jsonb_populate_record(null::public.roles, c.payload);

  if c.kind = 'new' then
    insert into public.roles (firm_id, title, type, status, locations, opens_on, deadline, deadline_type, date_certainty, apply_url,
      source_note, last_checked_on, cv_requirement, cover_letter_requirement, other_requirements, eligibility, stages, offers_out, ref, verified)
    values (c.firm_id, r.title, coalesce(r.type, 'other'), coalesce(r.status, 'live'), coalesce(r.locations, '{}'), r.opens_on, r.deadline,
      coalesce(r.deadline_type, 'unknown'), coalesce(r.date_certainty, 'expected'), r.apply_url, r.source_note, r.last_checked_on,
      coalesce(r.cv_requirement, 'unknown'), coalesce(r.cover_letter_requirement, 'unknown'), r.other_requirements, r.eligibility,
      coalesce(r.stages, '{}'), coalesce(r.offers_out, false), c.ref, false)
    returning id into rid;
  else
    rid := c.role_id;
    update public.roles set
      title = case when c.changes ? 'title' then r.title else title end,
      type = case when c.changes ? 'type' then coalesce(r.type, type) else type end,
      locations = case when c.changes ? 'locations' then coalesce(r.locations, '{}') else locations end,
      opens_on = case when c.changes ? 'opens_on' then r.opens_on else opens_on end,
      deadline = case when c.changes ? 'deadline' then r.deadline else deadline end,
      deadline_type = case when c.changes ? 'deadline_type' then coalesce(r.deadline_type, deadline_type) else deadline_type end,
      apply_url = case when c.changes ? 'apply_url' then r.apply_url else apply_url end,
      cv_requirement = case when c.changes ? 'cv_requirement' then coalesce(r.cv_requirement, cv_requirement) else cv_requirement end,
      cover_letter_requirement = case when c.changes ? 'cover_letter_requirement' then coalesce(r.cover_letter_requirement, cover_letter_requirement) else cover_letter_requirement end,
      eligibility = case when c.changes ? 'eligibility' then r.eligibility else eligibility end,
      stages = case when c.changes ? 'stages' then coalesce(r.stages, '{}') else stages end,
      offers_out = case when c.changes ? 'offers_out' then coalesce(r.offers_out, false) else offers_out end,
      other_requirements = case when c.changes ? 'other_requirements' then r.other_requirements else other_requirements end,
      last_checked_on = coalesce(r.last_checked_on, last_checked_on)
    where id = rid;
  end if;

  if c.admin_notes is not null then
    insert into public.role_admin_notes (role_id, notes) values (rid, c.admin_notes)
    on conflict (role_id) do update set notes = excluded.notes, updated_at = now();
  end if;
  update public.role_candidates set status = 'approved', decided_at = now(), decided_by = auth.uid() where id = p_id;
  return rid;
end $$;
revoke all on function public.approve_role_candidate(uuid) from public, anon;
grant execute on function public.approve_role_candidate(uuid) to authenticated;
