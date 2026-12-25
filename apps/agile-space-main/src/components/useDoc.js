import { useCallback, useEffect, useRef, useState } from 'react'
import { dropDraft, keepDraft } from '../lib/drafts.js'
import { isBlank } from '../lib/content.js'

// Saves one note or idea as it is written. `read()` gives the current { title, content }.
// state: saved | saving | offline | toobig | conflict | gone. Nothing is ever overwritten without asking: a save made on top
// of an older version comes back as a conflict, with the other person's version in `theirs`.
export function useDoc({ kind, id, item, me, groupId, actions, read, onSaved }) {
  const [state, setState] = useState('saved')
  const [theirs, setTheirs] = useState(null)
  const g = useRef({ version: item?.version ?? null, dirty: false, timer: null, due: 0, running: null }).current
  const latest = useRef({}); latest.current = { read, onSaved }

  const doc = useCallback(() => { const { title, content } = latest.current.read(); return { id, title: title.trim().slice(0, 200) || 'Untitled', content, version: g.version } }, [g, id])

  const save = useCallback(() => {
    clearTimeout(g.timer); g.timer = null; g.due = 0
    if (g.running) return g.running.then(ok => (ok && g.dirty ? save() : ok))
    if (!g.dirty || g.stopped) return Promise.resolve(!g.dirty)
    const now = doc()
    g.dirty = false
    setState('saving')
    g.running = actions.saveDoc(kind, now).then(res => {
      if (res.status === 'saved') {
        const first = g.version == null
        g.version = res.row.version
        if (!g.dirty) { dropDraft(me, groupId, kind, id); setState('saved') }
        if (first) latest.current.onSaved?.()
        return true
      }
      g.dirty = true; g.stopped = true
      setTheirs(res.row || null); setState(res.status)
      return false
    }, e => {
      g.dirty = true
      if (e.code === '23514' || e.code === '54000') { setState('toobig'); return false }
      setState('offline')
      if (!g.closed) g.timer = setTimeout(save, 5000)
      return false
    }).finally(() => { g.running = null; if (g.dirty && !g.stopped && !g.timer && !g.closed) schedule() }) // eslint-disable-line no-use-before-define
    return g.running
  }, [actions, doc, g, groupId, id, kind, me]) // eslint-disable-line react-hooks/exhaustive-deps

  // A moment after the last key, but at least every four seconds while typing carries on.
  const schedule = useCallback(() => {
    g.due ||= Date.now() + 4000
    clearTimeout(g.timer)
    g.timer = setTimeout(save, Math.max(0, Math.min(800, g.due - Date.now())))
  }, [g, save])

  const changed = useCallback(() => {
    const now = doc()
    if (g.version == null && now.title === 'Untitled' && isBlank(now.content)) return // an empty new note isn't worth keeping
    g.dirty = true
    keepDraft(me, groupId, kind, now)
    if (g.stopped) return
    setState(s => (s === 'offline' ? s : 'saving'))
    schedule()
  }, [doc, g, groupId, kind, me, schedule])

  useEffect(() => {
    g.closed = false
    const again = () => { if (g.dirty) save() }
    const hide = () => { if (document.visibilityState === 'hidden') again() }
    window.addEventListener('online', again); document.addEventListener('visibilitychange', hide)
    return () => { g.closed = true; clearTimeout(g.timer); g.timer = null; window.removeEventListener('online', again); document.removeEventListener('visibilitychange', hide) }
  }, [g, save])

  return {
    state, theirs, changed, save,
    clean: () => !g.dirty && !g.running, isStopped: () => !!g.stopped, version: () => g.version,
    // The editor now shows what is in the database.
    adopt(row) { g.version = row.version; g.dirty = false; g.stopped = false; dropDraft(me, groupId, kind, id); setTheirs(null); setState('saved') },
    // Save what is in the editor on top of theirs, or as new if theirs was deleted.
    insist(row) { g.version = row ? row.version : null; g.dirty = true; g.stopped = false; setTheirs(null); return save() },
    forget() { g.dirty = false; g.stopped = true; dropDraft(me, groupId, kind, id) },
  }
}
