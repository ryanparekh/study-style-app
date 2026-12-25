// One open project from the database. Offers the same shape as lib/mock/useMockProject.js.
// For now each change is saved and then the project is read again. Stage 4 makes moves instant,
// and Stage 6 brings in teammates' changes live.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as db from './db.js'

export function useProject(groupId, me) {
  const [state, setState] = useState({ data: null, status: 'loading' }) // loading | ready | gone | failed
  const [sync, setSync] = useState('synced')
  const turn = useRef(0)
  const data = useRef(null)

  const load = useCallback(async () => {
    const mine = ++turn.current // if a newer read has started, this one's answer is out of date
    try {
      const found = await db.loadProject(groupId, me)
      if (mine !== turn.current) return
      data.current = found
      setState({ data: found, status: found ? 'ready' : 'gone' })
      setSync('synced')
    } catch {
      if (mine !== turn.current) return
      setState(s => (s.data ? s : { data: null, status: 'failed' }))
      setSync('offline')
    }
  }, [groupId, me])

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

  const actions = useMemo(() => {
    const saving = fn => async (...args) => {
      setSync('saving')
      try {
        const result = await fn(...args)
        await load()
        return result
      } catch (e) {
        await load() // show what is really saved; also works out whether we are offline
        throw e
      }
    }
    const inCol = (col, not) => data.current.tasks.filter(t => t.col === col && t.id !== not).map(t => t.position)
    return {
      moveTask: saving((id, col, position) => db.moveTask(id, col, position ?? Math.max(0, ...inCol(col, id)) + 1)),
      addTask: saving(fields => db.addTask(groupId, { ...fields, position: Math.min(1, ...inCol('todo')) - 1 })),
      nudge: saving(db.nudge),
      toggleLike: saving(id => db.setLike(groupId, id, me, !data.current.ideas.find(i => i.id === id).likes.includes(me))),
      setReply: saving((id, answer) => db.setReply(groupId, id, me, answer)),
      ideaToTask: saving(db.ideaToTask),
      saveMeeting: saving(m => db.saveMeeting(groupId, me, m)),
      saveDetails: saving(async (fields, sections) => { await db.updateGroup(groupId, fields); await db.saveSections(groupId, data.current.sections, sections) }),
      removeMember: saving(id => db.removeMember(groupId, id)),
    }
  }, [groupId, me, load])

  return { ...state, actions, sync, reload: load }
}
