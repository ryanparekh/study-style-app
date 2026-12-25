// ?mock only. Holds the sample project in memory and offers the same actions the real
// database layer (src/lib/db.js, from Stage 2) will offer. Nothing is saved; a refresh resets it.
import { useCallback, useMemo, useRef, useState } from 'react'
import { sampleProject } from './data.js'

let n = 100
const nid = prefix => `${prefix}${++n}`
const wait = () => new Promise(r => setTimeout(r, 120))

// The sample project is full; any other project starts empty with just you in it.
function begin(group) {
  const sample = sampleProject()
  if (group.id === sample.group.id) return sample
  return { ...sample, group: { ...group, created_by: sample.me }, members: sample.members.slice(0, 1), sections: [], tasks: [], meetings: [], ideas: [], notes: [], files: [], nudges: [], boards: [], links: {} }
}

export function useMockProject(group) {
  const [data, setData] = useState(() => begin(group))
  const ref = useRef(data)
  ref.current = data

  const update = useCallback(fn => setData(d => { const next = fn(d); ref.current = next; return next }), [])

  const actions = useMemo(() => ({
    async moveTask(id, col, position) {
      update(d => {
        const inCol = d.tasks.filter(t => t.col === col && t.id !== id)
        const pos = position ?? (inCol.length ? Math.max(...inCol.map(t => t.position)) + 1 : 1)
        return { ...d, tasks: d.tasks.map(t => (t.id === id ? { ...t, col, position: pos } : t)) }
      })
      await wait()
    },
    async addTask(fields) {
      const id = nid('t')
      update(d => {
        const last = Math.max(0, ...d.tasks.filter(t => t.col === 'todo').map(t => t.position))
        return { ...d, tasks: [...d.tasks, { id, col: 'todo', position: last + 1, checker_id: null, due_on: null, ...fields }] }
      })
      await wait()
      return id
    },
    async toggleLike(ideaId) {
      const me = ref.current.me
      update(d => ({ ...d, ideas: d.ideas.map(i => (i.id === ideaId ? { ...i, likes: i.likes.includes(me) ? i.likes.filter(u => u !== me) : [...i.likes, me] } : i)) }))
      await wait()
    },
    async setReply(meetingId, answer) {
      const me = ref.current.me
      update(d => ({ ...d, meetings: d.meetings.map(m => {
        if (m.id !== meetingId) return m
        const replies = { ...m.replies }
        if (answer) replies[me] = answer; else delete replies[me]
        return { ...m, replies }
      }) }))
      await wait()
    },
    async ideaToTask(ideaId) {
      const idea = ref.current.ideas.find(i => i.id === ideaId)
      const id = await actions.addTask({ title: idea.title, owner_id: ref.current.me, section_id: null })
      update(d => ({ ...d, ideas: d.ideas.map(i => (i.id === ideaId ? { ...i, task_id: id } : i)) }))
      return id
    },
    async saveMeeting(m) {
      if (m.id) update(d => ({ ...d, meetings: d.meetings.map(x => (x.id === m.id ? { ...x, ...m } : x)) }))
      else update(d => ({ ...d, meetings: [...d.meetings, { ...m, id: nid('m'), created_by: d.me, replies: { [d.me]: 'yes' } }] }))
      await wait()
    },
    async nudge(id) { await wait(); update(d => ({ ...d, nudges: [...d.nudges, { id: nid('x'), task_id: id, from_user: d.me, to_user: 'other', nudged_on: new Date().toISOString().slice(0, 10), seen: false }] })) },
    async nudgesSeen(ids) { update(d => ({ ...d, nudges: d.nudges.map(x => (ids.includes(x.id) ? { ...x, seen: true } : x)) })) },
    async orderColumn(col, ids) { update(d => ({ ...d, tasks: d.tasks.map(t => (ids.includes(t.id) ? { ...t, col, position: ids.indexOf(t.id) + 1 } : t)) })) },
    async updateTask(id, fields) { await wait(); update(d => ({ ...d, tasks: d.tasks.map(t => (t.id === id ? { ...t, ...fields } : t)) })) },
    async deleteTask(id) { await wait(); update(d => ({ ...d, tasks: d.tasks.filter(t => t.id !== id), ideas: d.ideas.map(i => (i.task_id === id ? { ...i, task_id: null } : i)), files: d.files.map(f => (f.task_id === id ? { ...f, task_id: null } : f)) })) },
    async deleteMeeting(id) { await wait(); update(d => ({ ...d, meetings: d.meetings.filter(m => m.id !== id) })) },
    async saveLink(slot, { url, file }, onProgress) { onProgress?.(0.5); await wait(); update(d => ({ ...d, links: { ...d.links, [slot]: { slot, url: url || null, storage_path: file ? 'mock' : null, file_name: file?.name || null, file } } })) },
    async removeLink(slot) { await wait(); update(d => ({ ...d, links: { ...d.links, [slot]: null } })) },
    async addFile({ file, label, task_id }, onProgress) { onProgress?.(0.5); await wait(); update(d => ({ ...d, files: [...d.files, { id: nid('f'), label, task_id, file, file_name: file.name, size: file.size, created_by: d.me }] })) },
    async updateFile(id, fields) { await wait(); update(d => ({ ...d, files: d.files.map(f => (f.id === id ? { ...f, ...fields } : f)) })) },
    async deleteFile(f) { await wait(); update(d => ({ ...d, files: d.files.filter(x => x.id !== f.id) })) },
    async saveDoc(kind, { id, title, content }) {
      await wait()
      const list = kind + 's', old = ref.current[list].find(x => x.id === id)
      const row = { likes: [], task_id: null, created_by: ref.current.me, ...old, id, title, content, updated_by: ref.current.me, version: (old?.version || 0) + 1 }
      update(d => ({ ...d, [list]: old ? d[list].map(x => (x.id === id ? row : x)) : [...d[list], row] }))
      return { status: 'saved', row }
    },
    async deleteDoc(kind, id) { await wait(); update(d => ({ ...d, [kind + 's']: d[kind + 's'].filter(x => x.id !== id) })) },
    async createBoard(name) { await wait(); const id = nid('b'); update(d => ({ ...d, boards: [...d.boards, { id, name, picture: null, search_text: '' }] })); return id },
    async boardDrawn(id, picture) { if (picture) update(d => ({ ...d, boards: d.boards.map(b => (b.id === id ? { ...b, picture: URL.createObjectURL(picture) } : b)) })) },
    async fileUrl(f) { return URL.createObjectURL(f.file || new Blob(['Sample file'], { type: 'text/plain' })) },
    async saveDetails(fields, sections) {
      await wait()
      update(d => ({ ...d, group: { ...d.group, ...fields }, sections: sections.map(s => ({ ...s, id: s.id || nid('s') })) }))
    },
    async removeMember(id) {
      await wait()
      update(d => ({ ...d, members: d.members.filter(m => m.user_id !== id),
        tasks: d.tasks.map(t => ({ ...t, owner_id: t.owner_id === id ? null : t.owner_id, checker_id: t.checker_id === id ? null : t.checker_id })) }))
    },
  }), [update])

  return { data, status: 'ready', actions, sync: 'synced', reload: () => {} }
}
