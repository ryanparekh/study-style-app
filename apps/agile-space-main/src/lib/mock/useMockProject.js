// ?mock only. Holds the sample project in memory and offers the same actions the real
// database layer (src/lib/db.js, from Stage 2) will offer. Nothing is saved; a refresh resets it.
import { useCallback, useMemo, useRef, useState } from 'react'
import { sampleProject } from './data.js'

let n = 100
const nid = prefix => `${prefix}${++n}`
const wait = () => new Promise(r => setTimeout(r, 120))

export function useMockProject() {
  const [data, setData] = useState(sampleProject)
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
        const top = Math.min(0, ...d.tasks.filter(t => t.col === 'todo').map(t => t.position))
        return { ...d, tasks: [...d.tasks, { id, col: 'todo', position: top - 1, checker_id: null, due_on: null, ...fields }] }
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
    async saveFile(f) {
      if (f.id) update(d => ({ ...d, files: d.files.map(x => (x.id === f.id ? { ...x, ...f } : x)) }))
      else update(d => ({ ...d, files: [...d.files, { ...f, id: nid('f'), created_by: d.me }] }))
      await wait()
    },
    async nudge() { await wait() },
  }), [update])

  return { data, actions, sync: 'synced' }
}
