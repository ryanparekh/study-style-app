// Every database call Agile Space makes. Components never talk to Supabase themselves.
// What a student may see or change is decided by the database rules (supabase/migrations), not here.
import { supabase } from './supabase.js'
import { opensInTab, typeOf, upload } from './files.js'

const ok = ({ data, error }) => { if (error) throw error; return data }
// The rules hide rows rather than complain, so "nothing changed" has to be treated as a failure.
const changed = res => { const rows = ok(res); if (!rows?.length) throw new Error('Nothing was changed'); return rows }

// ---------------------------------------------------------------- projects
export const listGroups = async () => ok(await supabase.from('agile_groups').select('id, name, module, due_on').order('created_at'))
export const createGroup = async ({ name, module, due_on }) => ok(await supabase.rpc('agile_create_group', { p_name: name, p_module: module || null, p_due_on: due_on || null }))
export const updateGroup = async (id, fields) => { changed(await supabase.from('agile_groups').update(fields).eq('id', id).select('id')) }

// Everything in one project, or null if it doesn't exist or isn't yours (the two look the same on purpose).
export async function loadProject(id, me) {
  const all = (table, order) => supabase.from(table).select('*').eq('group_id', id).order(order)
  const [group, members, people, sections, tasks, links, meetings, replies, ideas, likes, polls, choices, votes, helps, notes, files, nudges, boards] = (await Promise.all([
    supabase.from('agile_groups').select('*').eq('id', id).maybeSingle(),
    all('agile_members', 'joined_at'), supabase.rpc('agile_people', { p_group: id }), all('agile_sections', 'position'), all('agile_tasks', 'position'),
    all('agile_links', 'slot'), all('agile_meetings', 'meets_on'), all('agile_meeting_replies', 'meeting_id'), all('agile_ideas', 'created_at'),
    all('agile_idea_likes', 'idea_id'), all('agile_polls', 'created_at'), all('agile_poll_choices', 'position'), all('agile_poll_votes', 'poll_id'),
    all('agile_help_requests', 'created_at'), all('agile_notes', 'created_at'), all('agile_files', 'created_at'), all('agile_nudges', 'created_at'),
    supabase.from('whiteboards').select('id, name, preview_path, search_text, updated_at').eq('group_id', id),
  ])).map(ok)
  if (!group || !members.some(m => m.user_id === me)) return null
  const names = new Map(people.map(p => [p.user_id, p.full_name]))
  return {
    // The Board used to have a Review column. Anything still in it shows as In progress.
    me, group, sections, tasks: tasks.map(t => (t.col === 'review' ? { ...t, col: 'doing' } : t)), notes, files, nudges, boards: await withPictures(boards),
    members: members.map(m => ({ ...m, full_name: names.get(m.user_id) || '' })),
    links: Object.fromEntries(links.map(l => [l.slot, l])),
    meetings: meetings.map(m => ({ ...m, date: m.meets_on, time: (m.meets_at || '').slice(0, 5), replies: Object.fromEntries(replies.filter(r => r.meeting_id === m.id).map(r => [r.user_id, r.reply])) })),
    ideas: ideas.map(i => ({ ...i, likes: likes.filter(l => l.idea_id === i.id).map(l => l.user_id) })),
    polls: polls.map(p => ({ ...p, choices: choices.filter(c => c.poll_id === p.id), votes: votes.filter(v => v.poll_id === p.id) })), helps,
  }
}

// Board pictures are private, so each needs a link that works for an hour. Links are reused until they are nearly out of time.
const pictures = new Map() // path -> { url, until }
async function withPictures(boards) {
  const want = boards.map(b => b.preview_path).filter(p => p && !(pictures.get(p)?.until > Date.now()))
  if (want.length) {
    const { data } = await supabase.storage.from('whiteboard-files').createSignedUrls(want, 3600)
    for (const s of data || []) if (s.signedUrl) pictures.set(s.path, { url: s.signedUrl, until: Date.now() + 50 * 60e3 })
  }
  return boards.map(b => ({ ...b, picture: pictures.get(b.preview_path)?.url || null }))
}

// Tells you when something in the project changes (see 006_live_updates.sql). The message has no content; read the project
// again to find out. onState(true) once listening, onState(false) if that isn't possible.
export function listen(groupId, onChange, onState) {
  const channel = supabase.channel('agile:' + groupId, { config: { private: true } })
  let closed = false
  channel.on('broadcast', { event: 'changed' }, ({ payload }) => onChange(payload || {}))
  supabase.realtime.setAuth().then(() => { if (!closed) channel.subscribe(status => { if (!closed) onState(status === 'SUBSCRIBED') }) })
  return () => { closed = true; supabase.removeChannel(channel) }
}

// Sections: add the new ones, change the edited ones, remove the ones taken out.
export async function saveSections(groupId, before, after) {
  const keep = new Set(after.map(s => s.id).filter(Boolean))
  const gone = before.filter(s => !keep.has(s.id)).map(s => s.id)
  if (gone.length) changed(await supabase.from('agile_sections').delete().in('id', gone).select('id'))
  for (const [position, s] of after.entries()) {
    const old = before.find(x => x.id === s.id)
    if (!old) ok(await supabase.from('agile_sections').insert({ group_id: groupId, name: s.name, marks: s.marks, position }))
    else if (old.name !== s.name || old.marks !== s.marks || old.position !== position) changed(await supabase.from('agile_sections').update({ name: s.name, marks: s.marks, position }).eq('id', s.id).select('id'))
  }
}

// Stored files don't disappear with the project, so they are cleared first, while we still have permission.
async function emptyFolder(bucket, folder) {
  const store = supabase.storage.from(bucket)
  for (;;) {
    const items = ok(await store.list(folder, { limit: 100 }))
    if (!items.length) return
    const files = items.filter(i => i.id).map(i => `${folder}/${i.name}`)
    for (const dir of items.filter(i => !i.id)) await emptyFolder(bucket, `${folder}/${dir.name}`)
    if (files.length && !ok(await store.remove(files)).length) throw new Error('Could not remove the files')
  }
}
export const countBoards = async groupId => {
  const { count, error } = await supabase.from('whiteboards').select('id', { count: 'exact', head: true }).eq('group_id', groupId)
  if (error) throw error
  return count
}
export async function deleteGroup(id) {
  const boards = ok(await supabase.from('whiteboards').select('id').eq('group_id', id))
  await emptyFolder('agile-files', id)
  for (const b of boards) await emptyFolder('whiteboard-files', b.id)
  changed(await supabase.from('agile_groups').delete().eq('id', id).select('id'))
}

// ---------------------------------------------------------------- people and invites
export const removeMember = async (groupId, userId) => { changed(await supabase.from('agile_members').delete().eq('group_id', groupId).eq('user_id', userId).select('user_id')) }
// The newest link that still works, or null.
export const currentInvite = async groupId => ok(await supabase.from('agile_invites').select('id, code, expires_at').eq('group_id', groupId).eq('cancelled', false)
  .gt('expires_at', new Date().toISOString()).order('expires_at', { ascending: false }).limit(1))[0] || null
export const createInvite = async groupId => ok(await supabase.from('agile_invites').insert({ group_id: groupId }).select('id, code, expires_at').single())
export const cancelInvites = async groupId => { changed(await supabase.from('agile_invites').update({ cancelled: true }).eq('group_id', groupId).eq('cancelled', false).select('id')) }
export const inviteInfo = async code => ok(await supabase.rpc('agile_invite_info', { p_code: code }))
export const join = async code => ok(await supabase.rpc('agile_join', { p_code: code }))

// ---------------------------------------------------------------- the Board and the Huddle
export const moveTask = async (id, col, position) => { changed(await supabase.from('agile_tasks').update({ col, position }).eq('id', id).select('id')) }
export const addTask = async (groupId, fields) => ok(await supabase.from('agile_tasks').insert({ group_id: groupId, ...fields }).select('id').single()).id
export const updateTask = async (id, fields) => { changed(await supabase.from('agile_tasks').update(fields).eq('id', id).select('id')) }
export const deleteTask = async id => { changed(await supabase.from('agile_tasks').delete().eq('id', id).select('id')) }
export const nudge = async taskId => ok(await supabase.rpc('agile_nudge', { p_task: taskId }))
export const nudgesSeen = async ids => { changed(await supabase.from('agile_nudges').update({ seen: true }).in('id', ids).select('id')) }

// The link at the top of a column is a web address or an uploaded file. `was` is what it pointed to before.
export async function saveLink(groupId, slot, was, { url, file }, onProgress) {
  const path = file ? await upload('agile-files', groupId, file, onProgress) : null
  const row = { url: url || null, storage_path: path, file_name: file ? file.name.slice(-255) : null }
  try {
    const updated = ok(await supabase.from('agile_links').update(row).eq('group_id', groupId).eq('slot', slot).select('slot'))
    if (!updated.length) ok(await supabase.from('agile_links').insert({ group_id: groupId, slot, ...row }))
  } catch (e) { if (path) await dropFile(path); throw e }
  if (was?.storage_path) await dropFile(was.storage_path)
}
export async function removeLink(groupId, link) {
  changed(await supabase.from('agile_links').delete().eq('group_id', groupId).eq('slot', link.slot).select('slot'))
  if (link.storage_path) await dropFile(link.storage_path)
}

// Best effort: a stored file nothing points to is invisible, and goes when the project does.
async function dropFile(path) { try { await supabase.storage.from('agile-files').remove([path]) } catch { /* see above */ } }
export async function addFile(groupId, { file, label, task_id }, onProgress) {
  const storage_path = await upload('agile-files', groupId, file, onProgress)
  try { ok(await supabase.from('agile_files').insert({ group_id: groupId, label, task_id, file_name: file.name.slice(-255), storage_path, size: file.size, mime: typeOf(file.name) })) }
  catch (e) { await dropFile(storage_path); throw e }
}
export const updateFile = async (id, { label, task_id }) => { changed(await supabase.from('agile_files').update({ label, task_id }).eq('id', id).select('id')) }
export async function deleteFile(f) { changed(await supabase.from('agile_files').delete().eq('id', f.id).select('id')); await dropFile(f.storage_path) }
// A private file opens through a link that stops working after a minute.
export const fileUrl = async ({ storage_path, file_name }) =>
  ok(await supabase.storage.from('agile-files').createSignedUrl(storage_path, 60, opensInTab(file_name) ? {} : { download: file_name })).signedUrl

export async function setLike(groupId, ideaId, me, on) {
  if (on) ok(await supabase.from('agile_idea_likes').insert({ group_id: groupId, idea_id: ideaId, user_id: me }))
  else ok(await supabase.from('agile_idea_likes').delete().eq('idea_id', ideaId).eq('user_id', me))
}
export async function setReply(groupId, meetingId, me, reply) {
  if (reply) ok(await supabase.from('agile_meeting_replies').upsert({ group_id: groupId, meeting_id: meetingId, user_id: me, reply }))
  else ok(await supabase.from('agile_meeting_replies').delete().eq('meeting_id', meetingId).eq('user_id', me))
}
export const ideaToTask = async ideaId => ok(await supabase.rpc('agile_idea_to_task', { p_idea: ideaId }))
export const deleteMeeting = async id => { changed(await supabase.from('agile_meetings').delete().eq('id', id).select('id')) }
export async function saveMeeting(groupId, me, m) {
  const row = { title: m.title, meets_on: m.date, meets_at: m.time || null, place: m.place || null }
  if (m.id) { changed(await supabase.from('agile_meetings').update(row).eq('id', m.id).select('id')); return }
  const { id } = ok(await supabase.from('agile_meetings').insert({ group_id: groupId, ...row }).select('id').single())
  await setReply(groupId, id, me, 'yes')
}

// ---------------------------------------------------------------- Ask the group
// Everything that decides a poll or a request for help goes through a function that checks who is asking (007_ask_the_group.sql).
const run = async (fn, args) => ok(await supabase.rpc(fn, args))
export const savePoll = (groupId, { id, title, closes_on, choices }) => run('agile_save_poll', { p_poll: id || null, p_group: groupId, p_title: title, p_closes_on: closes_on, p_choices: choices })
export const vote = (id, choice) => run('agile_vote', { p_poll: id, p_choice: choice }) // true if it was the last vote needed
export const undoVote = id => run('agile_undo_vote', { p_poll: id })
export const closePoll = id => run('agile_close_poll', { p_poll: id })
export const reopenPoll = id => run('agile_reopen_poll', { p_poll: id })
export const pickWinner = (id, choice) => run('agile_pick_winner', { p_poll: id, p_choice: choice })
export const pollToTask = id => run('agile_poll_to_task', { p_poll: id })
export const deletePoll = async id => { changed(await supabase.from('agile_polls').delete().eq('id', id).select('id')) }
export async function saveHelp(groupId, { id, ...fields }) {
  if (id) { changed(await supabase.from('agile_help_requests').update(fields).eq('id', id).select('id')); return id }
  return ok(await supabase.from('agile_help_requests').insert({ group_id: groupId, ...fields }).select('id').single()).id
}
export const offerHelp = (id, on) => run('agile_offer_help', { p_help: id, p_on: on })
export const sortHelp = (id, on) => run('agile_sort_help', { p_help: id, p_on: on })
export const helpSeen = id => run('agile_help_seen', { p_help: id })
export const deleteHelp = async id => { changed(await supabase.from('agile_help_requests').delete().eq('id', id).select('id')) }
// `version` is the one the change was written on top of. Without it, the change goes in whatever has happened since.
export async function saveIdea(groupId, { id, version, ...fields }) {
  if (!id) return ok(await supabase.from('agile_ideas').insert({ group_id: groupId, ...fields }).select('id').single()).id
  const save = supabase.from('agile_ideas').update(fields).eq('id', id)
  const rows = ok(await (version ? save.eq('version', version) : save).select('id'))
  if (rows.length) return id
  throw Object.assign(new Error('Nothing was changed'), await getDoc('idea', id) ? { code: 'AG004' } : {})
}

// ---------------------------------------------------------------- notes and ideas
// Saving says which version it was written on top of. If someone else has saved since, nothing is overwritten.
const TABLE = { note: 'agile_notes', idea: 'agile_ideas' }
export const getDoc = async (kind, id) => ok(await supabase.from(TABLE[kind]).select('*').eq('id', id).maybeSingle())
export async function saveDoc(kind, groupId, { id, title, content, version }) {
  if (version == null) {
    const { data, error } = await supabase.from(TABLE[kind]).insert({ id, group_id: groupId, title, content }).select('*').single()
    if (!error) return { status: 'saved', row: data }
    if (error.code !== '23505') throw error // 23505: our first try did arrive, we just never heard back
    version = 1
  }
  const rows = ok(await supabase.from(TABLE[kind]).update({ title, content }).eq('id', id).eq('version', version).select('*'))
  if (rows.length) return { status: 'saved', row: rows[0] }
  const row = await getDoc(kind, id)
  if (!row) return { status: 'gone' }
  return same(row, { title, content }) ? { status: 'saved', row } : { status: 'conflict', row }
}
export const deleteDoc = async (kind, id) => { changed(await supabase.from(TABLE[kind]).delete().eq('id', id).select('id')) }
export const createBoard = async (groupId, name) => ok(await supabase.from('whiteboards').insert({ group_id: groupId, name }).select('id, name, preview_path, search_text, updated_at').single())

// The database stores the fields of a document in its own order, so compare meaning rather than text.
const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v)
export const same = (a, b) => a.title === b.title && JSON.stringify(sorted(a.content)) === JSON.stringify(sorted(b.content))
