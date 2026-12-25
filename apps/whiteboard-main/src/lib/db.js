// Every database and storage call Whiteboard makes. Who may do what is decided by the database rules
// (apps/agile-space-main/supabase/migrations/004 and 005), not here.
import { supabase } from './supabase.js'

const ok = ({ data, error }) => { if (error) throw error; return data }
// The rules hide rows rather than complain, so "nothing changed" has to be treated as a failure.
const changed = res => { const rows = ok(res); if (!rows?.length) throw new Error('Nothing was changed'); return rows }
const store = () => supabase.storage.from('whiteboard-files')
const COLUMNS = 'id, name, group_id, owner_id, updated_by, updated_at, preview_path'

export async function listAll() {
  const [boards, groups] = await Promise.all([
    supabase.from('whiteboards').select(COLUMNS).order('updated_at', { ascending: false }), supabase.from('agile_groups').select('id, name, created_by').order('created_at')])
  const people = await Promise.all(ok(groups).map(g => supabase.rpc('agile_people', { p_group: g.id })))
  const owners = ok(await supabase.from('agile_members').select('group_id, user_id').eq('role', 'owner'))
  const names = Object.fromEntries(people.flatMap(p => ok(p)).map(p => [p.user_id, p.full_name]))
  const list = ok(boards)
  const paths = list.map(b => b.preview_path).filter(Boolean)
  const signed = paths.length ? ok(await store().createSignedUrls(paths, 3600)) : []
  const urls = Object.fromEntries(signed.filter(s => s.signedUrl).map(s => [s.path, s.signedUrl]))
  return { names, groups: ok(groups).map(g => ({ ...g, owner: owners.find(o => o.group_id === g.id)?.user_id })), boards: list.map(b => ({ ...b, picture: urls[b.preview_path] || null })) }
}
export async function createBoard({ name, group_id = null, scene, search_text = '' }) {
  const id = crypto.randomUUID()
  ok(await supabase.from('whiteboards').insert({ id, name, group_id, scene, search_text }).select('id').single())
  return id
}
export const renameBoard = async (id, name) => { changed(await supabase.from('whiteboards').update({ name }).eq('id', id).select('id')) }
export const shareBoard = async (id, group) => { ok(await supabase.rpc('whiteboard_move_to_group', { p_board: id, p_group: group })) }
export async function duplicateBoard(id, name) {
  const b = ok(await supabase.from('whiteboards').select('group_id, scene, search_text').eq('id', id).single())
  const copy = await createBoard({ name, group_id: b.group_id, scene: b.scene, search_text: b.search_text })
  try { for (const [f, { ext }] of Object.entries(b.scene.files || {})) ok(await store().copy(`${id}/${f}.${ext}`, `${copy}/${f}.${ext}`)) }
  catch (e) { await deleteBoard(copy); throw e }
  return copy
}
// The titles of the notes and ideas that show this board.
export async function usedIn(id) {
  const rows = ok(await supabase.from('agile_note_boards').select('note_id, idea_id').eq('board_id', id))
  const titles = async (table, ids) => (ids.length ? ok(await supabase.from(table).select('title').in('id', ids)).map(r => r.title || 'Untitled') : [])
  return [...await titles('agile_notes', rows.map(r => r.note_id).filter(Boolean)), ...await titles('agile_ideas', rows.map(r => r.idea_id).filter(Boolean))]
}
// Stored pictures don't disappear with the board, so they are cleared first, while we still have permission.
export async function deleteBoard(id) {
  for (;;) {
    const files = ok(await store().list(id, { limit: 100 }))
    if (!files.length) break
    if (!ok(await store().remove(files.map(f => `${id}/${f.name}`))).length) throw new Error('Could not remove the pictures')
  }
  changed(await supabase.from('whiteboards').delete().eq('id', id).select('id'))
}

// ---------------------------------------------------------------- one open board
export const loadBoard = async id => ok(await supabase.from('whiteboards').select(COLUMNS + ', scene, version, agile_groups(name)').eq('id', id).maybeSingle())
export const peek = async id => ok(await supabase.from('whiteboards').select('name, version, editor_id, editor_session, editor_seen_at').eq('id', id).maybeSingle())
export const startEditing = async (id, session, takeOver = false) => ok(await supabase.rpc('whiteboard_start_editing', { p_board: id, p_session: session, p_take_over: takeOver }))
export const stillEditing = async (id, session) => ok(await supabase.rpc('whiteboard_still_editing', { p_board: id, p_session: session }))
export const save = async (id, session, version, scene, searchText, previewPath) =>
  ok(await supabase.rpc('whiteboard_save', { p_board: id, p_session: session, p_version: version, p_scene: scene, p_search_text: searchText, p_preview_path: previewPath }))
export async function putFile(path, blob) {
  const { error } = await store().upload(path, blob, { contentType: blob.type })
  if (error && !/exist/i.test(error.message)) throw error // the same picture is already there
}
export async function getFile(path) { const { data, error } = await store().download(path); if (error) throw error; return data }
export const dropFile = async path => { try { await store().remove([path]) } catch { /* it goes when the board does */ } }

// Lets the next person in straight away. Sent as the page closes, so nothing has to wait for it.
let token = null
supabase?.auth.onAuthStateChange((_e, s) => { token = s?.access_token || null })
export function stopEditing(id, session) {
  if (!token) return
  return fetch(import.meta.env.SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/whiteboard_stop_editing', {
    method: 'POST', keepalive: true, headers: { apikey: import.meta.env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_board: id, p_session: session }) }).catch(() => {})
}
