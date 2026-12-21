-- InternCrawl 011: lets the admin page list sign-ups
-- Safe to re-run. Only adds one function. No tables or rows are changed.
--
-- Students can only read their own profile, watchlist and applications (migration 003), so the
-- admin page cannot read everyone's rows directly, and I have not loosened those rules.
-- Instead this function returns a summary, and it refuses to run for anyone who is not an
-- admin (public.is_admin(), from 003). A signed-in student who calls it gets an error.

create or replace function public.admin_student_summary()
returns table (
  student_id      uuid,
  email           text,
  full_name       text,
  year_of_study   text,
  target_roles    text[],
  joined_at       timestamptz,
  last_sign_in_at timestamptz,
  watching_n      integer,
  saved_n         integer,
  applied_n       integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = '42501';
  end if;
  return query
    select p.id, u.email::text, p.full_name, p.year_of_study, p.target_roles, p.created_at, u.last_sign_in_at,
           (select count(*)::int from public.watchlist w where w.user_id = p.id),
           (select count(*)::int from public.applications a where a.user_id = p.id and a.stage = 'saved'),
           (select count(*)::int from public.applications a where a.user_id = p.id and a.stage <> 'saved')
      from public.profiles p
      join auth.users u on u.id = p.id
     order by p.created_at desc;
end;
$$;

revoke all on function public.admin_student_summary() from public, anon;
grant execute on function public.admin_student_summary() to authenticated;
