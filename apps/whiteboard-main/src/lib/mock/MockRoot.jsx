// ?mock only (development): sample boards kept in memory. The same functions as lib/db.js.
import { sceneFor, STARTERS } from '../starters.js'

const ME = 'u-ryan'
const now = Date.now()
const boards = []
const files = new Map()
const add = (id, name, group_id, starter, ago, by) => boards.push({ id, name, group_id, owner_id: by, updated_by: by, updated_at: new Date(now - ago * 864e5).toISOString(), preview_path: null, starter, scene: null, version: 1 })
add('b1', 'Finance revision', null, 'revision', 0, ME)
add('b2', 'Dissertation ideas', null, 'essay', 3, ME)
add('b3', 'Slide storyboard', 'g1', 'storyboard', 1, 'u-priya')
const find = id => boards.find(b => b.id === id)
const url = p => (files.has(p) ? URL.createObjectURL(files.get(p)) : null)
async function filled(b) { if (b && !b.scene) b.scene = (await sceneFor(STARTERS.find(s => s.id === b.starter) || STARTERS[0])).scene; return b }

const api = {
  async listAll() { return { names: { 'u-priya': 'Priya' }, groups: [{ id: 'g1', name: 'Rightmove pitch', owner: ME }], boards: [...boards].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(b => ({ ...b, picture: url(b.preview_path) })) } },
  async createBoard({ name, group_id, scene }) { const id = crypto.randomUUID(); add(id, name, group_id, null, 0, ME); find(id).scene = scene; return id },
  async renameBoard(id, name) { find(id).name = name },
  async shareBoard(id, group) { find(id).group_id = group },
  async duplicateBoard(id, name) { const b = await filled(find(id)); const copy = await api.createBoard({ name, group_id: b.group_id, scene: structuredClone(b.scene) }); return copy },
  async usedIn(id) { return id === 'b3' ? ['Slide storyboard'] : [] },
  async deleteBoard(id) { boards.splice(boards.indexOf(find(id)), 1) },
  async loadBoard(id) { const b = await filled(find(id)); return b ? structuredClone(b) : null },
  async peek(id) { const b = find(id); return b ? { name: b.name, version: b.version, editor_id: ME, editor_session: null, editor_seen_at: new Date().toISOString() } : null },
  // ?mock&watching shows what someone else sees while you draw.
  async startEditing(id) { const b = find(id); return !b ? { status: 'unknown' } : new URLSearchParams(window.location.search).has('watching') ? { status: 'watching', version: b.version, editor_name: 'Priya Shah', you: false } : { status: 'editing', version: b.version } },
  async stillEditing() { return true },
  async save(id, _s, _v, scene, _w, preview) { const b = find(id); Object.assign(b, { scene: structuredClone(scene), version: b.version + 1, updated_at: new Date().toISOString(), preview_path: preview || b.preview_path }); return { status: 'saved', version: b.version } },
  async putFile(p, blob) { files.set(p, blob) },
  async getFile(p) { return files.get(p) },
  dropFile(p) { files.delete(p) },
  stopEditing() {},
}
export default function MockRoot({ Boards }) { return <Boards api={api} me={ME} onSignOut={() => window.location.assign('/signin/')} /> }
