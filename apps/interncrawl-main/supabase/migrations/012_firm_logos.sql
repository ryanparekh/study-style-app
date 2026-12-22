-- Employer logos: a link on each firm, plus a public bucket the admin uploads to.
alter table public.firms add column if not exists logo_url text;

-- Public bucket (logos are not private). Only admins can add, change or remove files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('firm-logos', 'firm-logos', true, 1048576, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do update set public = true, file_size_limit = 1048576,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml'];

drop policy if exists firm_logos_admin_insert on storage.objects;
drop policy if exists firm_logos_admin_update on storage.objects;
drop policy if exists firm_logos_admin_delete on storage.objects;
create policy firm_logos_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'firm-logos' and public.is_admin());
create policy firm_logos_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'firm-logos' and public.is_admin()) with check (bucket_id = 'firm-logos' and public.is_admin());
create policy firm_logos_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'firm-logos' and public.is_admin());
