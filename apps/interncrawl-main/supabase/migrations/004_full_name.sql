-- InternCrawl 004: full name on profiles
-- Safe to re-run. Run AFTER 001-003.

-- 1. The column (blank for accounts that already exist).
alter table public.profiles
  add column if not exists full_name text
  check (full_name is null or char_length(btrim(full_name)) between 1 and 100);

-- 2. Sign-up trigger: copy the name typed on the sign-up form.
--    The form sends it as user metadata under the key "full_name".
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    nullif(left(btrim(coalesce(new.raw_user_meta_data->>'full_name', '')), 100), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 3. Students may edit their own name (still not is_admin).
grant update (full_name) on public.profiles to authenticated;
