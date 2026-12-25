-- Agile Space 002: who can see and change what. Run after 001. Safe to re-run.

-- "Is this student in this group?" and "do they own it?". Like is_admin(), these are
-- "security definer" so the rules on agile_members don't have to check themselves in a loop.
create or replace function public.agile_is_member(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agile_members m where m.group_id = p_group and m.user_id = auth.uid());
$$;
create or replace function public.agile_is_owner(p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agile_members m where m.group_id = p_group and m.user_id = auth.uid() and m.role = 'owner');
$$;
revoke all on function public.agile_is_member(uuid), public.agile_is_owner(uuid) from public, anon;
grant execute on function public.agile_is_member(uuid), public.agile_is_owner(uuid) to authenticated, service_role;

-- Start from nothing, then hand out only what each table needs.
do $$
declare t text; p record;
begin
  foreach t in array array['agile_groups', 'agile_members', 'agile_invites', 'agile_sections', 'agile_tasks', 'agile_links',
    'agile_nudges', 'agile_meetings', 'agile_meeting_replies', 'agile_ideas', 'agile_idea_likes', 'agile_notes', 'agile_files']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

-- Columns left out of the lists below (group, who added it, version, role, ...) can't be changed
-- from the browser at all.

-- ------------------------------------------------------------- projects: made by agile_create_group (003)
grant update (name, module, due_on), delete on public.agile_groups to authenticated;
create policy agile_groups_read on public.agile_groups for select to authenticated using (public.agile_is_member(id));
create policy agile_groups_owner_edit on public.agile_groups for update to authenticated using (public.agile_is_owner(id)) with check (public.agile_is_owner(id));
create policy agile_groups_owner_delete on public.agile_groups for delete to authenticated using (public.agile_is_owner(id));

-- ------------------------------------------------------------- people: joining is only through agile_join (003)
grant delete on public.agile_members to authenticated;
create policy agile_members_read on public.agile_members for select to authenticated using (public.agile_is_member(group_id));
create policy agile_members_leave_or_remove on public.agile_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.agile_is_owner(group_id));

-- ------------------------------------------------------------- invites: the code and the 14 days are set by the database
grant insert (group_id), update (cancelled) on public.agile_invites to authenticated;
create policy agile_invites_read on public.agile_invites for select to authenticated using (public.agile_is_member(group_id));
create policy agile_invites_add on public.agile_invites for insert to authenticated
  with check (public.agile_is_member(group_id) and created_by = (select auth.uid()));
create policy agile_invites_owner_cancel on public.agile_invites for update to authenticated
  using (public.agile_is_owner(group_id)) with check (public.agile_is_owner(group_id) and cancelled);

-- ------------------------------------------------------------- sections: part of the project's details, so owner only
grant insert (id, group_id, name, marks, position), update (name, marks, position), delete on public.agile_sections to authenticated;
create policy agile_sections_read on public.agile_sections for select to authenticated using (public.agile_is_member(group_id));
create policy agile_sections_owner_add on public.agile_sections for insert to authenticated with check (public.agile_is_owner(group_id));
create policy agile_sections_owner_edit on public.agile_sections for update to authenticated using (public.agile_is_owner(group_id)) with check (public.agile_is_owner(group_id));
create policy agile_sections_owner_delete on public.agile_sections for delete to authenticated using (public.agile_is_owner(group_id));

-- ------------------------------------------------------------- tasks, links, meetings, ideas, notes, files
-- Any member adds and edits. Deleting: whoever added it, or the project's owner.
grant insert (id, group_id, title, section_id, owner_id, checker_id, due_on, col, position),
      update (title, section_id, owner_id, checker_id, due_on, col, position), delete on public.agile_tasks to authenticated;
grant insert (group_id, slot, url, storage_path, file_name), update (url, storage_path, file_name), delete on public.agile_links to authenticated;
grant insert (id, group_id, title, meets_on, meets_at, place), update (title, meets_on, meets_at, place), delete on public.agile_meetings to authenticated;
grant insert (id, group_id, title, content), update (title, content, task_id), delete on public.agile_ideas to authenticated;
grant insert (id, group_id, title, content), update (title, content), delete on public.agile_notes to authenticated;
grant insert (id, group_id, label, file_name, storage_path, size, mime, task_id), update (label, task_id), delete on public.agile_files to authenticated;
do $$
declare t text;
begin
  foreach t in array array['agile_tasks', 'agile_links', 'agile_meetings', 'agile_ideas', 'agile_notes', 'agile_files'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.agile_is_member(group_id))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.agile_is_member(group_id) and created_by = (select auth.uid()))', t || '_add', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.agile_is_member(group_id)) with check (public.agile_is_member(group_id))', t || '_edit', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.agile_is_member(group_id) and (created_by = (select auth.uid()) or public.agile_is_owner(group_id)))', t || '_delete', t);
  end loop;
end $$;

-- ------------------------------------------------------------- replies and likes: everyone sees them, you only set your own
grant insert, update, delete on public.agile_meeting_replies to authenticated;
grant insert, delete on public.agile_idea_likes to authenticated;
do $$
declare t text;
begin
  foreach t in array array['agile_meeting_replies', 'agile_idea_likes'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.agile_is_member(group_id))', t || '_read', t);
    execute format('create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid()) and public.agile_is_member(group_id)) with check (user_id = (select auth.uid()) and public.agile_is_member(group_id))', t || '_own', t);
  end loop;
end $$;

-- ------------------------------------------------------------- nudges: sent by agile_nudge (003); seen only by the two people involved
grant update (seen) on public.agile_nudges to authenticated;
create policy agile_nudges_read on public.agile_nudges for select to authenticated using ((select auth.uid()) in (from_user, to_user));
create policy agile_nudges_mark_seen on public.agile_nudges for update to authenticated using (to_user = (select auth.uid())) with check (to_user = (select auth.uid()));
