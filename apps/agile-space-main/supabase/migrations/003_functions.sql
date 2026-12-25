-- Agile Space 003: the actions that need more than one step. Run after 002. Safe to re-run.

-- Start a project. Whoever starts it is its owner.
create or replace function public.agile_create_group(p_name text, p_module text default null, p_due_on date default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into public.agile_groups (name, module, due_on, created_by)
  values (btrim(p_name), nullif(btrim(p_module), ''), p_due_on, auth.uid()) returning id into v_id;
  insert into public.agile_members (group_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end $$;

-- The names of people in one of your groups. Only the ID and full name: never emails, and
-- nothing at all for a group you're not in.
create or replace function public.agile_people(p_group uuid) returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select m.user_id, p.full_name
  from public.agile_members m left join public.profiles p on p.id = m.user_id
  where m.group_id = p_group and public.agile_is_member(p_group);
$$;

-- What an invite link says before you join. status: ok, member, full, expired, cancelled or unknown.
-- Who invited you and to what is only given for a link that still works.
create or replace function public.agile_invite_info(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i public.agile_invites; g public.agile_groups; v_count int;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into i from public.agile_invites where code = p_code;
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if public.agile_is_member(i.group_id) then return jsonb_build_object('status', 'member', 'group_id', i.group_id); end if;
  if i.cancelled then return jsonb_build_object('status', 'cancelled'); end if;
  if i.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  select count(*) into v_count from public.agile_members where group_id = i.group_id;
  if v_count >= 10 then return jsonb_build_object('status', 'full'); end if;
  select * into g from public.agile_groups where id = i.group_id;
  return jsonb_build_object('status', 'ok', 'group_name', g.name, 'module', g.module, 'due_on', g.due_on, 'people', v_count,
    'invited_by', (select p.full_name from public.profiles p where p.id = i.created_by));
end $$;

-- Join with an invite code. The project is locked while counting, so two people joining at the
-- same moment can't push it past 10.
create or replace function public.agile_join(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.agile_invites; v_group uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select group_id into v_group from public.agile_invites where code = p_code;
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  perform 1 from public.agile_groups where id = v_group for update;
  select * into i from public.agile_invites where code = p_code;  -- read again now that we hold the lock
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if public.agile_is_member(v_group) then return jsonb_build_object('status', 'member', 'group_id', v_group); end if;
  if i.cancelled then return jsonb_build_object('status', 'cancelled'); end if;
  if i.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  if (select count(*) from public.agile_members where group_id = v_group) >= 10 then return jsonb_build_object('status', 'full'); end if;
  insert into public.agile_members (group_id, user_id) values (v_group, auth.uid());
  return jsonb_build_object('status', 'joined', 'group_id', v_group);
end $$;

-- "Make it a task": adds the idea to the top of To do and links the two, both or neither.
-- Runs with the student's own permissions. Pressing it twice gives the same task.
create or replace function public.agile_idea_to_task(p_idea uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare i public.agile_ideas; v_task uuid;
begin
  select * into i from public.agile_ideas where id = p_idea for update;
  if not found then raise exception 'Idea not found' using errcode = 'P0002'; end if;
  if i.task_id is not null then return i.task_id; end if;
  v_task := gen_random_uuid();
  insert into public.agile_tasks (id, group_id, title, owner_id, position)
  values (v_task, i.group_id, i.title, auth.uid(),
          coalesce((select min(t.position) from public.agile_tasks t where t.group_id = i.group_id and t.col = 'todo'), 1) - 1);
  update public.agile_ideas set task_id = v_task where id = p_idea;
  return v_task;
end $$;

-- Nudge whoever is doing a task: once a day per person per task. Returns sent, already or nobody.
create or replace function public.agile_nudge(p_task uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.agile_tasks;
begin
  select * into t from public.agile_tasks where id = p_task;
  if not found or not public.agile_is_member(t.group_id) then raise exception 'Task not found' using errcode = 'P0002'; end if;
  if t.owner_id is null or t.owner_id = auth.uid() then return 'nobody'; end if;
  insert into public.agile_nudges (group_id, task_id, from_user, to_user)
  values (t.group_id, t.id, auth.uid(), t.owner_id) on conflict (task_id, from_user, nudged_on) do nothing;
  return case when found then 'sent' else 'already' end;
end $$;

revoke all on function public.agile_create_group(text, text, date), public.agile_people(uuid), public.agile_invite_info(text),
  public.agile_join(text), public.agile_idea_to_task(uuid), public.agile_nudge(uuid) from public, anon;
grant execute on function public.agile_create_group(text, text, date), public.agile_people(uuid), public.agile_invite_info(text),
  public.agile_join(text), public.agile_idea_to_task(uuid), public.agile_nudge(uuid) to authenticated;
