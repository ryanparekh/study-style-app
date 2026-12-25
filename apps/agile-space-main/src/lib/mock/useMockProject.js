// ?mock only. Holds the sample project in memory and offers the same actions the real
// database layer (src/lib/db.js, from Stage 2) will offer. Nothing is saved; a refresh resets it.
import { useCallback, useMemo, useRef, useState } from 'react'
import { nothingYet, sampleProject } from './data.js'
import { todayISO } from '../dates.js'
import { pollState } from '../ask.js'
import { landing } from '../handin.js'

// The database names the task in the same way (agile_poll_to_task).
function pollTaskTitle(question, answer) {
  const room = 200 - answer.length - 2
  const q = question.length > room ? question.slice(0, room - 1).trim() + '…' : question
  return q + (/[?!.…:]$/.test(q) ? ' ' : ': ') + answer
}
let n = 100
const nid = prefix => `${prefix}${++n}`
let tick = 0
const stamp = () => `2027-01-11T12:00:${String(++tick).padStart(4, '0')}` // the sample's own clock, always the newest
// Who marked a task done, and when. Goes if it leaves Done.
const finished = (t, col, me, was) => (col !== 'done' ? { ...t, done_by: null, done_on: null } : t.col === 'done' ? t : { ...t, done_by: was?.done_by || me, done_on: was?.done_on || todayISO() })
const wait = () => new Promise(r => setTimeout(r, 120))

// The sample project is full; any other project starts empty with just you in it.
function begin(group) {
  const sample = sampleProject()
  if (group.id === sample.group.id) return sample
  return { ...sample, group: { ...group, created_by: sample.me }, members: sample.members.slice(0, 1), ...nothingYet }
}

export function useMockProject(group) {
  const [data, setData] = useState(() => begin(group))
  const ref = useRef(data)
  ref.current = data

  const update = useCallback(fn => setData(d => { const next = fn(d); ref.current = next; return next }), [])

  const actions = useMemo(() => ({
    // was: how the card stood before, when this is an undo, so the name of whoever finished it comes back too.
    async moveTask(id, col, position, was) {
      update(d => {
        const inCol = d.tasks.filter(t => t.col === col && t.id !== id)
        const pos = position ?? (inCol.length ? Math.max(...inCol.map(t => t.position)) + 1 : 1)
        return { ...d, tasks: d.tasks.map(t => (t.id === id ? { ...finished(t, col, d.me, was), col, position: pos } : t)) }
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
    // ---- Ask the group
    async savePoll({ id, title, closes_on, choices, times = false }) {
      const pid = id || nid('p'), made = choices?.map(c => ({ id: nid('c'), ...(times ? c : { label: c }) }))
      update(d => ({ ...d, polls: id ? d.polls.map(p => (p.id === id ? { ...p, title, closes_on, choices: made || p.choices } : p))
        : [...d.polls, { id: pid, times, title, closes_on, choices: made, votes: [], created_by: d.me, created_at: stamp(), closed_at: null, winner_id: null, task_id: null }] }))
      await wait()
      return pid
    },
    async vote(id, choice) {
      const settle = (p, d) => {
        const votes = [...p.votes.filter(v => v.user_id !== d.me), ...(choice ? [{ user_id: d.me, choice_id: choice }] : [])], now = { ...p, votes }
        if (votes.length < d.members.length) return now
        now.closed_at = stamp()
        return { ...now, winner_id: pollState(now, d.members).winner?.id || null }
      }
      update(d => ({ ...d, polls: d.polls.map(p => (p.id === id ? settle(p, d) : p)) }))
      await wait()
      const now = ref.current.polls.find(p => p.id === id)
      return now.closed_at ? now : null
    },
    // Finding a time: each choice ticks on and off by itself, so it can't close on the last vote. Whoever asked closes it, or its day passes.
    async tickTime(id, choice) {
      update(d => ({ ...d, polls: d.polls.map(p => { if (p.id !== id) return p; const mine = v => v.user_id === d.me && v.choice_id === choice; return { ...p, votes: p.votes.some(mine) ? p.votes.filter(v => !mine(v)) : [...p.votes, { user_id: d.me, choice_id: choice }] } }) }))
      await wait()
    },
    // Whoever said they could do that time is down as going.
    async pollToMeeting(pid) {
      const p = ref.current.polls.find(x => x.id === pid), w = pollState(p, ref.current.members).winner, id = nid('m')
      update(d => ({ ...d, polls: d.polls.map(x => (x.id === pid ? { ...x, meeting_id: id } : x)),
        meetings: [...d.meetings, { id, title: p.title, date: w.date, time: w.time, place: null, created_by: d.me, replies: Object.fromEntries(p.votes.filter(v => v.choice_id === w.id).map(v => [v.user_id, 'yes'])) }] }))
      await wait()
      return id
    },
    async undoVote(id) { update(d => ({ ...d, polls: d.polls.map(p => (p.id === id ? { ...p, closed_at: null, winner_id: null, votes: p.votes.filter(v => v.user_id !== d.me) } : p)) })); await wait() },
    async closePoll(id) { update(d => ({ ...d, polls: d.polls.map(p => (p.id === id ? { ...p, closed_at: stamp(), winner_id: pollState({ ...p, closed_at: 'now' }, d.members).winner?.id || null } : p)) })); await wait() },
    async reopenPoll(id) { update(d => ({ ...d, polls: d.polls.map(p => (p.id === id ? { ...p, closed_at: null, winner_id: null, closes_on: p.closes_on < todayISO() ? null : p.closes_on } : p)) })); await wait() },
    async pickWinner(id, choice) { update(d => ({ ...d, polls: d.polls.map(p => (p.id === id ? { ...p, winner_id: choice } : p)) })); await wait() },
    async pollToTask(pid) {
      const p = ref.current.polls.find(x => x.id === pid)
      const id = await actions.addTask({ title: pollTaskTitle(p.title, pollState(p, ref.current.members).winner.label), owner_id: ref.current.me, section_id: null })
      update(d => ({ ...d, polls: d.polls.map(x => (x.id === pid ? { ...x, task_id: id } : x)) }))
      return id
    },
    async deletePoll(id) { await wait(); update(d => ({ ...d, polls: d.polls.filter(p => p.id !== id) })) },
    async saveIdea({ id, version, ...fields }) {
      const iid = id || nid('i')
      update(d => ({ ...d, ideas: id ? d.ideas.map(i => (i.id === id ? { ...i, ...fields, version: i.version + 1 } : i)) : [...d.ideas, { id: iid, ...fields, likes: [], task_id: null, created_by: d.me, created_at: stamp(), version: 1 }] }))
      await wait()
      return iid
    },
    async saveHelp({ id, ...fields }) {
      const hid = id || nid('h')
      update(d => ({ ...d, helps: id ? d.helps.map(h => (h.id === id ? { ...h, ...fields } : h)) : [...d.helps, { id: hid, ...fields, helper_id: null, sorted_by: null, sorted_at: null, asked_seen: false, offer_seen: false, created_by: d.me, created_at: stamp() }] }))
      await wait()
      return hid
    },
    async offerHelp(id, yes) { update(d => ({ ...d, helps: d.helps.map(h => (h.id === id ? { ...h, helper_id: yes ? d.me : null, offer_seen: false } : h)) })); await wait() },
    async sortHelp(id, yes) { update(d => ({ ...d, helps: d.helps.map(h => (h.id === id ? { ...h, sorted_at: yes ? stamp() : null, sorted_by: yes ? d.me : null } : h)) })); await wait() },
    async helpSeen(id) { update(d => ({ ...d, helps: d.helps.map(h => (h.id !== id ? h : h.to_user === d.me ? { ...h, asked_seen: true } : { ...h, offer_seen: true })) })) },
    async deleteHelp(id) { await wait(); update(d => ({ ...d, helps: d.helps.filter(h => h.id !== id) })) },
    async saveMeeting(m) {
      // A different day or time asks everyone again. Whoever moved it keeps their own answer.
      const again = (x, me) => (x.date === m.date && (x.time || null) === (m.time || null) ? {} : { moved_from: { date: x.date, time: x.time }, moved_by: me, replies: x.replies[me] ? { [me]: x.replies[me] } : {} })
      if (m.id) update(d => ({ ...d, meetings: d.meetings.map(x => (x.id === m.id ? { ...x, ...again(x, d.me), ...m } : x)) }))
      else update(d => ({ ...d, meetings: [...d.meetings, { ...m, id: nid('m'), created_by: d.me, replies: { [d.me]: 'yes' } }] }))
      await wait()
    },
    async nudge(id) { await wait(); update(d => ({ ...d, nudges: [...d.nudges, { id: nid('x'), task_id: id, from_user: d.me, to_user: 'other', nudged_on: new Date().toISOString().slice(0, 10), seen: false }] })) },
    async nudgesSeen(ids) { update(d => ({ ...d, nudges: d.nudges.map(x => (ids.includes(x.id) ? { ...x, seen: true } : x)) })) },
    async orderColumn(col, ids) { update(d => ({ ...d, tasks: d.tasks.map(t => (ids.includes(t.id) ? { ...finished(t, col, d.me), col, position: ids.indexOf(t.id) + 1 } : t)) })) },
    async updateTask(id, fields) { await wait(); update(d => ({ ...d, tasks: d.tasks.map(t => (t.id === id ? { ...t, ...fields } : t)) })) },
    async deleteTask(id) { await wait(); update(d => ({ ...d, tasks: d.tasks.filter(t => t.id !== id), ...Object.fromEntries(['ideas', 'polls', 'helps'].map(k => [k, d[k].map(x => (x.task_id === id ? { ...x, task_id: null } : x))])), files: d.files.map(f => (f.task_id === id ? { ...f, task_id: null } : f)) })) },
    async deleteMeeting(id) { await wait(); update(d => ({ ...d, meetings: d.meetings.filter(m => m.id !== id), polls: d.polls.map(p => (p.meeting_id === id ? { ...p, meeting_id: null } : p)) })) },
    async saveLink(slot, { url, file }, onProgress) { onProgress?.(0.5); await wait(); update(d => ({ ...d, links: { ...d.links, [slot]: { slot, url: url || null, storage_path: file ? 'mock' : null, file_name: file?.name || null, file } } })) },
    async removeLink(slot) { await wait(); update(d => ({ ...d, links: { ...d.links, [slot]: null } })) },
    async addFile({ file, url = null, label, task_id, kind = null }, onProgress) {
      if (file) { onProgress?.(0.5); await wait() }
      await wait()
      // One brief at a time: the one it replaces stays in Files as an ordinary file.
      const before = d => (kind === 'brief' ? d.files.map(f => (f.kind === 'brief' ? { ...f, kind: null, label: 'Old assignment brief' } : f)) : d.files)
      update(d => ({ ...d, files: [...before(d), { id: nid('f'), kind, url, label, task_id, file, file_name: file?.name || null, size: file?.size || null, final: false, created_by: d.me }] }))
    },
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
      update(d => ({ ...d, group: { ...d.group, ...fields }, sections: sections ? sections.map(s => ({ ...s, id: s.id || nid('s') })) : d.sections }))
    },
    // ---- the three Board buttons
    // moves: { a removed section: where its tasks go }. Anything not in it is left without a section.
    async saveSections(list, moves = {}) {
      await wait()
      const ids = list.map(s => s.id)
      update(d => ({ ...d, sections: list.map(s => ({ ...d.sections.find(x => x.id === s.id), ...s, id: s.id || nid('s') })), tasks: d.tasks.map(t => (ids.includes(t.section_id) ? t : { ...t, section_id: landing(moves, t.section_id) })).map(t => (t.section_id && !ids.includes(t.section_id) ? { ...t, section_id: null } : t)) }))
    },
    // Undo for that: the sections as they were, with their people, and their tasks back in them.
    async restoreSections(was) {
      const here = was.sections.map(s => s.id)
      update(d => ({ ...d, sections: was.sections, tasks: d.tasks.map(t => (here.includes(was.at[t.id]) ? { ...t, section_id: was.at[t.id] } : t)) }))
      await wait()
    },
    async setEveryone(id, yes) { update(d => ({ ...d, sections: d.sections.map(s => (s.id === id ? { ...s, everyone: yes } : s)) })); await wait() },
    async setOnSection(id, user, yes) { update(d => ({ ...d, sections: d.sections.map(s => (s.id === id ? { ...s, people: [...(s.people || []).filter(u => u !== user), ...(yes ? [user] : [])] } : s)) })); await wait() },
    async markFinal(id, yes) { update(d => ({ ...d, files: d.files.map(f => (f.id === id ? { ...f, final: yes } : f)) })); await wait() },
    async saveKinds(kinds) { await wait(); update(d => ({ ...d, handin: { handed_at: null, handed_by: null, ...d.handin, kinds } })) },
    async handIn(yes) { await wait(); update(d => ({ ...d, handin: { ...d.handin, handed_at: yes ? '2027-01-11T12:00:00Z' : null, handed_by: yes ? d.me : null } })) },
    async tick(item, on) { update(d => ({ ...d, checks: [...d.checks.filter(c => c.item !== item), ...(on ? [{ item, user_id: d.me }] : [])] })); await wait() },
    async addCheckItem(text) { update(d => ({ ...d, checkItems: [...d.checkItems, { id: nid('k'), text, created_by: d.me }] })); await wait() },
    async editCheckItem(id, text) { update(d => ({ ...d, checkItems: d.checkItems.map(i => (i.id === id ? { ...i, text } : i)) })); await wait() },
    async deleteCheckItem(id) { await wait(); update(d => ({ ...d, checkItems: d.checkItems.filter(i => i.id !== id), checks: d.checks.filter(c => c.item !== id) })) },
    async removeMember(id) {
      await wait()
      update(d => ({ ...d, members: d.members.filter(m => m.user_id !== id), sections: d.sections.map(s => ({ ...s, people: s.people?.filter(u => u !== id) })),
        polls: d.polls.map(p => ({ ...p, votes: p.votes.filter(v => v.user_id !== id) })),
        helps: d.helps.map(h => ({ ...h, helper_id: h.helper_id === id ? null : h.helper_id, to_user: h.to_user === id ? null : h.to_user })),
        tasks: d.tasks.map(t => ({ ...t, owner_id: t.owner_id === id ? null : t.owner_id, checker_id: t.checker_id === id ? null : t.checker_id })) }))
    },
  }), [update])

  return { data, status: 'ready', actions, sync: 'synced', reload: () => {} }
}
