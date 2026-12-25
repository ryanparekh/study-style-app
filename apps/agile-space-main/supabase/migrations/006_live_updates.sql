-- Agile Space 006: live updates. Run after 005. Safe to re-run. Changes no table.
-- When anything in a project changes, the people who have it open are told "something changed", and their page
-- reads the project again under the normal rules. The message carries no content at all: only which kind of thing
-- changed and who did it. That matters most for deletions, which Supabase's usual table updates send to everyone.
-- Only members of a group can listen to it, and nobody can send to it from a browser.
-- Without this file the app still works: it checks for changes every half minute instead.

create or replace function public.agile_say_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_group uuid; v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  v_group := (v_row ->> case when tg_table_name = 'agile_groups' then 'id' else 'group_id' end)::uuid;
  if v_group is not null then
    perform realtime.send(jsonb_build_object('what', tg_table_name, 'by', auth.uid()), 'changed', 'agile:' || v_group::text, true);
  end if;
  return null;
exception when others then
  raise warning 'Live update not sent: %', sqlerrm;  -- a missed message must never stop someone's work being saved
  return null;
end $$;
revoke all on function public.agile_say_changed() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['agile_groups', 'agile_members', 'agile_sections', 'agile_tasks', 'agile_links', 'agile_nudges',
    'agile_meetings', 'agile_meeting_replies', 'agile_ideas', 'agile_idea_likes', 'agile_notes', 'agile_files']
  loop
    execute format('drop trigger if exists zz_say_changed on public.%I', t);
    execute format('create trigger zz_say_changed after insert or update or delete on public.%I for each row execute function public.agile_say_changed()', t);
  end loop;
end $$;

-- Boards save every few seconds while someone draws. Notes only show a board's name and picture, so only those count.
drop trigger if exists zz_say_changed on public.whiteboards;
drop trigger if exists zz_say_changed_update on public.whiteboards;
create trigger zz_say_changed after insert or delete on public.whiteboards for each row execute function public.agile_say_changed();
create trigger zz_say_changed_update after update on public.whiteboards for each row
  when (old.name is distinct from new.name or old.preview_path is distinct from new.preview_path or old.group_id is distinct from new.group_id)
  execute function public.agile_say_changed();

-- Who may listen: members of that group. There is no rule for sending, so browsers can't.
drop policy if exists agile_live_updates_listen on realtime.messages;
create policy agile_live_updates_listen on realtime.messages for select to authenticated
  using (extension = 'broadcast' and case
    when (select realtime.topic()) ~ '^agile:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.agile_is_member(substring((select realtime.topic()) from 7)::uuid) else false end);
