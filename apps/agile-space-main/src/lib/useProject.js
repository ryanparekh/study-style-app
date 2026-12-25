// One open project from the database. Offers the same shape as lib/mock/useMockProject.js.
// Every change shows straight away, is saved in order, and is taken back if it can't be saved.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as db from './db.js'
import { todayISO } from './dates.js'

// Who marked a task done, and when, until the database has said so itself (see agile_task_done in 008). was: how it stood before, for an undo.
const finished = (t, col, me, was) => (col !== 'done' ? { done_by: null, done_on: null } : t.col === 'done' ? {} : was?.col === 'done' ? { done_by: was.done_by, done_on: was.done_on } : { done_by: me, done_on: todayISO() })

export function useProject(groupId, me) {
  const [state, setState] = useState({ data: null, status: 'loading' }) // loading | ready | gone | failed
  const [sync, setSync] = useState('synced') // synced | saving | offline
  const data = useRef(null)
  const turn = useRef(0) // goes up whenever a read already under way has gone out of date
  const pending = useRef(0)
  const queue = useRef(Promise.resolve())

  const put = useCallback((next, status) => { data.current = next; setState({ data: next, status }) }, [])

  const load = useCallback(async () => {
    if (pending.current) return // the last change to finish reads everything again
    const mine = ++turn.current
    try {
      const found = await db.loadProject(groupId, me)
      if (mine !== turn.current) return
      put(found, found ? 'ready' : 'gone')
      setSync('synced')
    } catch {
      if (mine !== turn.current) return
      if (!data.current) setState({ data: null, status: 'failed' })
      setSync('offline')
    }
  }, [groupId, me, put])

  useEffect(() => {
    load()
    const back = () => { if (document.visibilityState === 'visible') load() }
    const off = () => setSync('offline')
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', load)
    window.addEventListener('offline', off)
    return () => {
      turn.current++
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', load)
      window.removeEventListener('offline', off)
    }
  }, [load])

  // Teammates' changes. A burst of them leads to one read, at most every two seconds. If live updates aren't
  // available, look every half minute instead, and try to listen again each time.
  const myDoc = useRef(0) // when this tab last saved a note, so it doesn't re-read everything because of itself
  useEffect(() => {
    let stop = null, timer = null, last = 0, live = false
    const soon = () => { timer ||= setTimeout(() => { timer = null; last = Date.now(); load() }, Math.max(300, last + 2000 - Date.now())) }
    const heard = ({ what, by }) => { if (by === me && (what === 'agile_notes' || what === 'agile_ideas') && Date.now() - myDoc.current < 5000) return; soon() }
    const start = () => {
      stop?.()
      stop = db.listen(groupId, heard, ok => { if (ok && !live) soon(); live = ok; if (!ok) { stop?.(); stop = null } })
    }
    start()
    const look = setInterval(() => { if (live || document.visibilityState !== 'visible') return; load(); if (!stop) start() }, 30000)
    return () => { clearInterval(look); clearTimeout(timer); stop?.() }
  }, [groupId, me, load])

  // While we can't reach the database, keep trying quietly.
  useEffect(() => {
    if (sync !== 'offline') return
    const t = setInterval(load, 8000)
    return () => clearInterval(t)
  }, [sync, load])

  const actions = useMemo(() => {
    const patch = fn => { if (data.current) put(fn(data.current), 'ready') }
    // save: the database call. show and undo: how the screen changes meanwhile, and how to take that back.
    const run = (save, show, undo) => {
      turn.current++; pending.current++
      setSync('saving')
      if (show) patch(show)
      const saved = queue.current.then(save)
      queue.current = saved.catch(() => {})
      return saved.then(async result => { pending.current--; await load(); return result }, e => {
        pending.current--
        if (undo) patch(undo)
        if (!e.code) setSync('offline') // no answer from the database at all
        load() // not waited for, so the student hears about it straight away
        throw e
      })
    }
    const editTask = (id, fields) => d => ({ ...d, tasks: d.tasks.map(t => (t.id === id ? { ...t, ...fields } : t)) })
    const task = id => data.current.tasks.find(t => t.id === id)
    // How a poll or request looks meanwhile, and how it looked before.
    const edit = (list, id, fields) => {
      const old = data.current[list].find(x => x.id === id), to = f => d => ({ ...d, [list]: d[list].map(x => (x.id === id ? { ...x, ...f } : x)) })
      return [to(fields), to(Object.fromEntries(Object.keys(fields).map(k => [k, old[k]])))]
    }
    const ideaLikes = (id, on) => d => ({ ...d, ideas: d.ideas.map(i => (i.id === id ? { ...i, likes: on ? [...i.likes, me] : i.likes.filter(u => u !== me) } : i)) })
    const reply = (id, answer) => d => ({ ...d, meetings: d.meetings.map(m => { if (m.id !== id) return m; const replies = { ...m.replies }; if (answer) replies[me] = answer; else delete replies[me]; return { ...m, replies } }) })

    return {
      moveTask(id, col, position, was) {
        const { col: c, position: p, done_by, done_on } = task(id)
        return run(() => db.moveTask(id, col, position), editTask(id, { col, position, ...finished(task(id), col, me, was) }), editTask(id, { col: c, position: p, done_by, done_on }))
      },
      // Renumbers a column when two cards have ended up too close together to fit one between them.
      orderColumn(col, ids) {
        const before = data.current.tasks
        const at = new Map(ids.map((id, i) => [id, i + 1]))
        return run(async () => { for (const [id, position] of at) await db.moveTask(id, col, position) },
          d => ({ ...d, tasks: d.tasks.map(t => (at.has(t.id) ? { ...t, ...finished(t, col, me), col, position: at.get(t.id) } : t)) }), d => ({ ...d, tasks: before }))
      },
      addTask: fields => run(() => db.addTask(groupId, { ...fields, position: Math.max(0, ...data.current.tasks.filter(t => t.col === 'todo').map(t => t.position)) + 1 })),
      updateTask: (id, fields) => { const old = task(id); return run(() => db.updateTask(id, fields), editTask(id, fields), editTask(id, Object.fromEntries(Object.keys(fields).map(k => [k, old[k]])))) },
      deleteTask: id => run(() => db.deleteTask(id)),
      nudge: id => run(() => db.nudge(id)),
      nudgesSeen: ids => run(() => db.nudgesSeen(ids), d => ({ ...d, nudges: d.nudges.map(n => (ids.includes(n.id) ? { ...n, seen: true } : n)) })),
      toggleLike(id) {
        const on = !data.current.ideas.find(i => i.id === id).likes.includes(me)
        return run(() => db.setLike(groupId, id, me, on), ideaLikes(id, on), ideaLikes(id, !on))
      },
      setReply(id, answer) {
        const old = data.current.meetings.find(m => m.id === id).replies[me]
        return run(() => db.setReply(groupId, id, me, answer), reply(id, answer), reply(id, old))
      },
      ideaToTask: id => run(() => db.ideaToTask(id)),
      // ---- Ask the group
      saveIdea: idea => run(() => db.saveIdea(groupId, idea)),
      savePoll: poll => run(() => db.savePoll(groupId, poll)),
      deletePoll: id => run(() => db.deletePoll(id)),
      // Gives back the poll if this was the vote that decided it.
      async vote(id, choice) {
        const { votes } = data.current.polls.find(p => p.id === id)
        const set = list => d => ({ ...d, polls: d.polls.map(p => (p.id === id ? { ...p, votes: list(p.votes.filter(v => v.user_id !== me)) } : p)) })
        const old = votes.filter(v => v.user_id === me)
        if (!await run(() => db.vote(id, choice), set(rest => (choice ? [...rest, { user_id: me, choice_id: choice }] : rest)), set(rest => [...rest, ...old]))) return null
        const now = data.current.polls.find(p => p.id === id)
        return now && { ...now, closed_at: now.closed_at || new Date().toISOString() }
      },
      // Finding a time: each time ticks on and off by itself.
      tickTime(id, choice) {
        const mine = v => v.user_id === me && v.choice_id === choice, { votes } = data.current.polls.find(p => p.id === id), on = !votes.some(mine)
        const set = yes => d => ({ ...d, polls: d.polls.map(p => (p.id === id ? { ...p, votes: [...p.votes.filter(v => !mine(v)), ...(yes ? [{ user_id: me, choice_id: choice }] : [])] } : p)) })
        return run(() => db.tickTime(id, choice, on), set(on), set(!on))
      },
      pollToMeeting: id => run(() => db.pollToMeeting(id)),
      undoVote: id => run(() => db.undoVote(id)),
      closePoll: id => run(() => db.closePoll(id), ...edit('polls', id, { closed_at: new Date().toISOString() })),
      reopenPoll: id => { const { closes_on: day } = data.current.polls.find(p => p.id === id); return run(() => db.reopenPoll(id), ...edit('polls', id, { closed_at: null, winner_id: null, closes_on: day < todayISO() ? null : day })) },
      pickWinner: (id, choice) => run(() => db.pickWinner(id, choice), ...edit('polls', id, { winner_id: choice })),
      pollToTask: id => run(() => db.pollToTask(id)),
      saveHelp: help => run(() => db.saveHelp(groupId, help)),
      deleteHelp: id => run(() => db.deleteHelp(id)),
      offerHelp: (id, on) => run(() => db.offerHelp(id, on), ...edit('helps', id, { helper_id: on ? me : null })),
      sortHelp: (id, on) => run(() => db.sortHelp(id, on), ...edit('helps', id, { sorted_at: on ? new Date().toISOString() : null, sorted_by: on ? me : null })),
      helpSeen: id => run(() => db.helpSeen(id), ...edit('helps', id, data.current.helps.find(h => h.id === id).to_user === me ? { asked_seen: true } : { offer_seen: true })),
      // Notes and ideas save as you type, so they skip the full re-read that other changes do.
      async saveDoc(kind, doc) {
        myDoc.current = Date.now()
        const res = await db.saveDoc(kind, groupId, doc)
        myDoc.current = Date.now()
        if (res.status === 'saved') patch(d => { const list = kind + 's', has = d[list].some(x => x.id === res.row.id); const row = kind === 'idea' ? { likes: [], ...d.ideas.find(x => x.id === res.row.id), ...res.row } : res.row; return { ...d, [list]: has ? d[list].map(x => (x.id === row.id ? row : x)) : [...d[list], row] } })
        return res
      },
      deleteDoc: (kind, id) => run(() => db.deleteDoc(kind, id)),
      async createBoard(name) { const b = await db.createBoard(groupId, name); patch(d => ({ ...d, boards: [...d.boards, { ...b, picture: null }] })); return b.id },
      boardDrawn: () => load(), // its new picture, name and words
      saveMeeting: m => run(() => db.saveMeeting(groupId, me, m)),
      deleteMeeting: id => run(() => db.deleteMeeting(id)),
      addFile: (f, onProgress) => run(() => db.addFile(groupId, f, onProgress)),
      updateFile: (id, fields) => run(() => db.updateFile(id, fields)),
      markFinal: (id, final) => run(() => db.markFinal(id, final), ...edit('files', id, { final })),
      deleteFile: f => run(() => db.deleteFile(f)),
      fileUrl: db.fileUrl,
      saveDetails: fields => run(() => db.updateGroup(groupId, fields)),
      // ---- the three Board buttons
      saveSections: (list, moves) => run(() => db.saveSections(groupId, list, moves)),
      restoreSections: was => run(() => db.restoreSections(groupId, was)),
      setEveryone: (id, everyone) => run(() => db.setEveryone(id, everyone), ...edit('sections', id, { everyone })),
      setOnSection(id, user, on) {
        const people = data.current.sections.find(s => s.id === id).people.filter(u => u !== user)
        return run(() => db.setOnSection(groupId, id, user, on), edit('sections', id, { people: on ? [...people, user] : people })[0], edit('sections', id, { people: on ? people : [...people, user] })[0])
      },
      saveKinds: kinds => run(() => db.saveKinds(groupId, kinds)),
      handIn: on => run(() => db.handIn(groupId, on)),
      tick(item, on) {
        const { checks } = data.current, rest = d => d.checks.filter(c => c.item !== item)
        return run(() => db.tick(groupId, item, on), d => ({ ...d, checks: [...rest(d), ...(on ? [{ item, user_id: me }] : [])] }), d => ({ ...d, checks: [...rest(d), ...checks.filter(c => c.item === item)] }))
      },
      addCheckItem: text => run(() => db.addCheckItem(groupId, text)),
      editCheckItem: (id, text) => run(() => db.editCheckItem(id, text), ...edit('checkItems', id, { text })),
      deleteCheckItem: id => run(() => db.deleteCheckItem(id)),
      removeMember: id => run(() => db.removeMember(groupId, id)),
    }
  }, [groupId, me, load, put])

  return { ...state, actions, sync, reload: load }
}
