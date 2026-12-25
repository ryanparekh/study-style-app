// ?mock only. The same functions as lib/db.js, kept in memory. Nothing is saved.
import { useMockProject } from './useMockProject.js'
import { ME, sampleProject } from './data.js'

const wait = () => new Promise(r => setTimeout(r, 150))
const CODE = 'a1b2c3d4'.repeat(8)
const sample = sampleProject().group
let groups = [{ id: 'g-supply', name: 'Supply chain report', module: 'Operations', due_on: '2027-03-12' }, sample]
let invite = { id: 'inv1', code: CODE, expires_at: '2027-01-25T12:00:00Z' }
let n = 0

export const mockApi = {
  boardUrl: (id, extra) => 'http://localhost:5179/?mock&' + new URLSearchParams({ ...extra, board: extra.small ? id : 'b3' }), // the Whiteboard app's own sample
  useProject: id => useMockProject(groups.find(g => g.id === id)),
  async listGroups() { await wait(); return [...groups] },
  async createGroup(f) { await wait(); const id = `g-new${++n}`; groups = [...groups, { id, name: f.name, module: f.module, due_on: f.due_on || null }]; return id },
  async deleteGroup(id) { await wait(); groups = groups.filter(g => g.id !== id) },
  async removeMember(id, user) { await wait(); if (user === ME) groups = groups.filter(g => g.id !== id) },
  async countBoards(id) { return id === sample.id ? 1 : 0 },
  async currentInvite() { await wait(); return invite },
  async createInvite() { await wait(); invite = { id: `inv${++n}`, code: CODE, expires_at: '2027-01-25T12:00:00Z' }; return invite },
  async cancelInvites() { await wait(); invite = null },
  // ?mock&invite=ok, or full, expired, cancelled, unknown, to see each screen.
  async inviteInfo(code) {
    await wait()
    return ['full', 'expired', 'cancelled', 'unknown'].includes(code) ? { status: code }
      : { status: 'ok', group_name: 'Rightmove pitch', module: 'Corporate Finance', due_on: '2027-02-02', people: 5, invited_by: 'Priya' }
  },
  async join() { await wait(); return { status: 'joined', group_id: sample.id } },
}
export const noProjects = () => { groups = [] }
