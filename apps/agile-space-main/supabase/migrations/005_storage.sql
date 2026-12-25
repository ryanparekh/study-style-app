-- Agile Space and Whiteboard 005: private file storage. Run after 004. Safe to re-run.
-- Both buckets are private: files open only through short-lived links, which only people who
-- pass the rules below can ask for.

-- Project files: up to 25 MB. Documents, slides, spreadsheets, PDFs, pictures and zips.
-- Nothing that can run: no programs, scripts, web pages, SVGs or Office files with macros.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('agile-files', 'agile-files', false, 26214400, array[
  'application/pdf', 'text/plain', 'text/csv', 'text/markdown', 'application/rtf', 'text/rtf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.oasis.opendocument.text',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.oasis.opendocument.presentation',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.apple.pages', 'application/vnd.apple.numbers', 'application/vnd.apple.keynote',
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/heic', 'image/heif',
  'application/zip', 'application/x-zip-compressed'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Whiteboard pictures (pasted in, plus each board's preview): up to 4 MB each, the same as Excalidraw's own limit.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('whiteboard-files', 'whiteboard-files', false, 4194304, array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Paths look like  <group or board ID>/<anything>. This reads the ID, or gives nothing if it isn't one.
create or replace function public.storage_folder_id(p_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part(p_name, '/', 1)::uuid end;
$$;
revoke all on function public.storage_folder_id(text) from public, anon;
grant execute on function public.storage_folder_id(text) to authenticated, service_role;

drop policy if exists agile_files_objects_read   on storage.objects;
drop policy if exists agile_files_objects_add    on storage.objects;
drop policy if exists agile_files_objects_delete on storage.objects;
create policy agile_files_objects_read on storage.objects for select to authenticated
  using (bucket_id = 'agile-files' and public.agile_is_member(public.storage_folder_id(name)));
-- The ending of the name is checked as well as the type, because the type is only what the browser says it is.
create policy agile_files_objects_add on storage.objects for insert to authenticated
  with check (bucket_id = 'agile-files' and public.agile_is_member(public.storage_folder_id(name))
    and lower(name) ~ '\.(pdf|txt|csv|md|rtf|doc|docx|odt|ppt|pptx|odp|xls|xlsx|ods|pages|numbers|key|png|jpg|jpeg|gif|webp|heic|heif|zip)$');
create policy agile_files_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'agile-files' and public.agile_is_member(public.storage_folder_id(name))
    and (owner_id = (select auth.uid())::text or public.agile_is_owner(public.storage_folder_id(name))));

drop policy if exists whiteboard_files_objects_read   on storage.objects;
drop policy if exists whiteboard_files_objects_add    on storage.objects;
drop policy if exists whiteboard_files_objects_delete on storage.objects;
create policy whiteboard_files_objects_read on storage.objects for select to authenticated
  using (bucket_id = 'whiteboard-files' and public.whiteboard_can_open(public.storage_folder_id(name)));
create policy whiteboard_files_objects_add on storage.objects for insert to authenticated
  with check (bucket_id = 'whiteboard-files' and public.whiteboard_can_open(public.storage_folder_id(name)));
-- Old preview pictures are replaced by whoever edits next, so any editor may clear those.
create policy whiteboard_files_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'whiteboard-files' and public.whiteboard_can_open(public.storage_folder_id(name))
    and (owner_id = (select auth.uid())::text or split_part(name, '/', 2) like 'preview-%'
         or public.whiteboard_can_delete(public.storage_folder_id(name))));
