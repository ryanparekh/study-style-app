-- InternCrawl 009: save year of study and the kinds of roles a student wants at sign-up
-- Safe to re-run. Extends the new-account trigger so the sign-up form's answers are
-- copied into the profile on the server (they are checked here, never trusted as sent).

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta  jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  yr    text  := nullif(btrim(coalesce(meta->>'year_of_study', '')), '');
  roles text[] := '{}';
begin
  -- Only these answers are accepted; anything else is dropped.
  if yr is not null and yr not in ('First year','Second year','Penultimate year','Final year','Postgraduate','Other') then
    yr := null;
  end if;
  if jsonb_typeof(meta->'target_roles') = 'array' then
    select coalesce(array_agg(distinct v), '{}') into roles
    from jsonb_array_elements_text(meta->'target_roles') as t(v)
    where v in ('spring_week','summer_internship','off_cycle','placement','insight','graduate');
  end if;

  insert into public.profiles (id, full_name, year_of_study, target_roles)
  values (
    new.id,
    nullif(left(btrim(coalesce(meta->>'full_name', '')), 100), ''),
    yr,
    roles
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
