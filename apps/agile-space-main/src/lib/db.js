// Every database call Agile Space makes. Components never talk to Supabase themselves.
// What a student may see or change is decided by the database rules (supabase/migrations), not here.
import { supabase } from './supabase.js'
import { opensInTab, typeOf, upload } from './files.js'
import { slotLabel } from './ask.js'
import { landing } from './handin.js'

const ok = ({ data, error }) => { if (error) throw error; return data }
// The rules hide rows rather than complain, so "nothing changed" has to be treated as a failure.
const changed = res => { const rows = ok(res); if (!rows?.length) throw new Error('Nothing was changed'); return rows }
const run = async (fn, args) => ok(await supabase.rpc(fn, args))

// ---------------------------------------------------------------- projects
export const listGroups = async () => ok(await supabase.from('agile_groups').select('id, name, module, due_on').order('created_at'))
export const createGroup = async ({ name, module, due_on }) => ok(await supabase.rpc('agile_create_group', { p_name: name, p_module: module || null, p_due_on: due_on || null }))
export const updateGroup = async (id, fields) => { changed(await supabase.from('agile_groups').update(fields).eq('id', id).select('id')) }

const clock = t => (t || '').slice(0, 5) // '14:00:00' -> '14:00'
// What hangs off a project, and the order each comes in. Read in one request: asking for each table by itself made the database
// queue them, which took seconds. The same rules decide what you may see. A poll links to its choices twice (its choices, and the
// winner), so that one is named.
const PARTS = { agile_members: 'joined_at', agile_sections: 'position', agile_tasks: 'position', agile_handin: null, agile_checks: 'ticked_at', agile_check_items: 'created_at', agile_meetings: 'meets_on',
  agile_ideas: 'created_at', agile_polls: 'created_at', agile_help_requests: 'created_at', agile_notes: 'created_at', agile_files: 'created_at', agile_nudges: 'created_at' }
const INSIDE = { agile_sections: ', agile_section_people(user_id)', agile_meetings: ', agile_meeting_replies(user_id, reply)', agile_ideas: ', agile_idea_likes(user_id)',
  agile_polls: ', agile_poll_choices!agile_poll_choices_group_id_poll_id_fkey(*), agile_poll_votes(user_id, choice_id), agile_poll_ticks(user_id, choice_id)' }
const WHOLE = '*, ' + Object.keys(PARTS).map(t => `${t}(*${INSIDE[t] || ''})`).join(', ')

// Everything in one project, or null if it doesn't exist or isn't yours (the two look the same on purpose).
export async function loadProject(id, me) {
  let whole = supabase.from('agile_groups').select(WHOLE).eq('id', id)
  for (const [t, by] of Object.entries(PARTS)) if (by) whole = whole.order(by, { referencedTable: t })
  const [found, people, boards] = (await Promise.all([
    whole.order('position', { referencedTable: 'agile_polls.agile_poll_choices' }).maybeSingle(), supabase.rpc('agile_people', { p_group: id }),
    supabase.from('whiteboards').select('id, name, preview_path, search_text, updated_at').eq('group_id', id),
  ])).map(ok)
  if (!found) return null
  const { agile_members: members, agile_sections: sections, agile_tasks: tasks, agile_handin: handin, agile_checks: checks, agile_check_items: checkItems, agile_meetings: meetings,
    agile_ideas: ideas, agile_polls: polls, agile_help_requests: helps, agile_notes: notes, agile_files: files, agile_nudges: nudges, ...group } = found
  if (!members.some(m => m.user_id === me)) return null
  const names = new Map(people.map(p => [p.user_id, p.full_name]))
  return {
    // The Board used to have a Review column. Anything still in it shows as In progress.
    me, group, sections: sections.map(({ agile_section_people: on, ...s }) => ({ ...s, people: on.map(p => p.user_id) })), handin, checks, checkItems,
    tasks: tasks.map(t => (t.col === 'review' ? { ...t, col: 'doing' } : t)), notes, files, nudges, boards: await withPictures(boards),
    members: members.map(m => ({ ...m, full_name: names.get(m.user_id) || '' })),
    meetings: meetings.map(({ agile_meeting_replies: replies, ...m }) => ({ ...m, date: m.meets_on, time: clock(m.meets_at), moved_from: m.moved_from_on ? { date: m.moved_from_on, time: clock(m.moved_from_at) } : null,
      replies: Object.fromEntries(replies.map(r => [r.user_id, r.reply])) })),
    ideas: ideas.map(({ agile_idea_likes: likes, ...i }) => ({ ...i, likes: likes.map(l => l.user_id) })),
    // Finding a time has ticks, as many each as they like, where other polls have one vote each.
    polls: polls.map(({ agile_poll_choices: choices, agile_poll_votes: votes, agile_poll_ticks: ticks, ...p }) => ({ ...p, votes: p.times ? ticks : votes,
      choices: choices.map(c => { if (!p.times) return c; const s = { date: c.meets_on, time: clock(c.meets_at) }; return { ...c, ...s, label: slotLabel(s) } }) })), helps,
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

// Sections and marks, saved in one go. moves: { a removed section: where its tasks go }. Gives back the IDs of the new ones.
export const saveSections = (groupId, list, moves) => run('agile_save_sections', { p_group: groupId, p_sections: list.map(({ id, name, marks }) => ({ id: id || null, name, marks })), p_moves: Object.fromEntries(Object.keys(moves).map(id => [id, landing(moves, id)])) })
export const restoreSections = (groupId, { sections, at, added }) => run('agile_restore_sections', { p_group: groupId, p_sections: sections.map(({ id, name, marks, everyone, people }) => ({ id, name, marks, everyone, people })), p_tasks: at, p_added: added })
export const setEveryone = async (id, everyone) => { changed(await supabase.from('agile_sections').update({ everyone }).eq('id', id).select('id')) }
export async function setOnSection(groupId, section_id, user_id, on) {
  if (on) ok(await supabase.from('agile_section_people').upsert({ group_id: groupId, section_id, user_id }, { onConflict: 'section_id,user_id', ignoreDuplicates: true }))
  else ok(await supabase.from('agile_section_people').delete().eq('section_id', section_id).eq('user_id', user_id))
}

// ---------------------------------------------------------------- the hand-in checklist
export const saveKinds = (groupId, kinds) => run('agile_save_kinds', { p_group: groupId, p_kinds: kinds })
export const handIn = (groupId, on) => run('agile_hand_in', { p_group: groupId, p_on: on })
// The database fills in who ticked it. If a teammate got there first, their tick stays.
export async function tick(groupId, item, on) {
  if (on) ok(await supabase.from('agile_checks').upsert({ group_id: groupId, item }, { onConflict: 'group_id,item', ignoreDuplicates: true }))
  else ok(await supabase.from('agile_checks').delete().eq('group_id', groupId).eq('item', item))
}
export const addCheckItem = async (groupId, text) => { ok(await supabase.from('agile_check_items').insert({ group_id: groupId, text })) }
export const editCheckItem = async (id, text) => { changed(await supabase.from('agile_check_items').update({ text }).eq('id', id).select('id')) }
export const deleteCheckItem = async id => { changed(await supabase.from('agile_check_items').delete().eq('id', id).select('id')) }

// ---------------------------------------------------------------- deleting a project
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

// ---------------------------------------------------------------- files, the brief and Our work
// Best effort: a stored file nothing points to is invisible, and goes when the project does.
async function dropFile(path) { try { await supabase.storage.from('agile-files').remove([path]) } catch { /* see above */ } }
// A file or a web link. kind: 'brief', 'work' or nothing. A new brief takes over; the old one stays as an ordinary file.
export async function addFile(groupId, { file, url, label, task_id, kind }, onProgress) {
  const row = { group_id: groupId, label, task_id: task_id || null, kind: kind || null }
  if (!file) { ok(await supabase.from('agile_files').insert({ ...row, url })); return }
  const storage_path = await upload('agile-files', groupId, file, onProgress)
  try { ok(await supabase.from('agile_files').insert({ ...row, file_name: file.name.slice(-255), storage_path, size: file.size, mime: typeOf(file.name) })) }
  catch (e) { await dropFile(storage_path); throw e }
}
export const updateFile = async (id, { label, task_id }) => { changed(await supabase.from('agile_files').update({ label, task_id }).eq('id', id).select('id')) }
export const markFinal = async (id, final) => { changed(await supabase.from('agile_files').update({ final }).eq('id', id).select('id')) }
export async function deleteFile(f) { changed(await supabase.from('agile_files').delete().eq('id', f.id).select('id')); if (f.storage_path) await dropFile(f.storage_path) }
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
// Everything that decides a poll or a request for help goes through a function that checks who is asking (007_ask_the_group.sql, and 008 for finding a time).
// times: finding a time, so the choices are days and times.
export const savePoll = (groupId, { id, title, closes_on, choices, times }) => run('agile_save_poll', { p_poll: id || null, p_group: groupId, p_title: title, p_closes_on: closes_on, p_choices: times ? null : choices, p_slots: (times && choices?.map(({ date, time }) => ({ date, time }))) || null })
export const tickTime = (id, choice, on) => run('agile_tick_time', { p_poll: id, p_choice: choice, p_on: on })
export const pollToMeeting = id => run('agile_poll_to_meeting', { p_poll: id })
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
