// One open board: loading it, saving as you draw, and letting one person draw at a time.
// The database has the final say (see 004_whiteboards.sql). In short:
//  - each open tab has its own ID, and only the tab holding the board can save to it;
//  - after two minutes without drawing, someone else can take over;
//  - a save that arrives too late becomes a separate copy, so nobody's work is overwritten.
import { useCallback, useEffect, useRef, useState } from 'react'
import { CaptureUpdateAction } from '@excalidraw/excalidraw'
import { dropDraft, getDraft, putDraft } from './drafts.js'
import { storable, toDataURL } from './images.js'
import { SMALL } from './small.js'
import { markOf, pictureOf, wordsIn } from './scene.js'

const SESSION = crypto.randomUUID() // this tab
// Held for as long as this tab is open, so another tab can tell whether unsaved work belongs to one that's still going.
navigator.locks?.request('whiteboard-' + SESSION, () => new Promise(() => {}))
const tabIsOpen = async session => (await navigator.locks?.query())?.held.some(l => l.name === 'whiteboard-' + session) || false
const IDLE = 2 * 60 * 1000
const wait = ms => new Promise(r => setTimeout(r, ms))

export function useBoard(api, id, me, onMoved) {
  const [state, setState] = useState({ status: 'loading' }) // loading | ready | gone | failed
  const [mode, setMode] = useState({ editing: false }) // { editing } or { editing: false, who, you, free }
  const [saved, setSaved] = useState('saved') // saved | saving | offline | toobig
  const r = useRef(null)
  const moved = useRef(onMoved); moved.current = onMoved

  // ---------------------------------------------------------------- reading
  const images = useCallback(async (files, known = {}) => {
    const got = await Promise.all(Object.entries(files || {}).map(async ([f, { ext }]) => {
      try { return { id: f, created: Date.now(), ...(known[f] || await api.getFile(`${id}/${f}.${ext}`).then(async b => ({ mimeType: b.type, dataURL: await toDataURL(b) }))) } } catch { return null }
    }))
    return Object.fromEntries(got.filter(Boolean).map(f => [f.id, f]))
  }, [api, id])

  const snapshot = useCallback(() => {
    const x = r.current.ex, elements = x.getSceneElements(), all = x.getFiles(), s = x.getAppState()
    const used = [...new Set(elements.filter(e => e.type === 'image' && e.fileId && all[e.fileId]).map(e => e.fileId))]
    return { elements, appState: { viewBackgroundColor: s.viewBackgroundColor, gridModeEnabled: !!s.gridModeEnabled }, used, all, mark: markOf(elements, s, all) }
  }, [])

  // Puts the newest saved drawing on screen (used while watching, and when editing comes back to this tab).
  const refresh = useCallback(async () => {
    const b = await api.loadBoard(id)
    const g = r.current
    if (!g || !b) return
    const files = await images(b.scene.files, g.ex?.getFiles())
    g.version = b.version; g.preview = b.preview_path; g.touched = false
    for (const [f, v] of Object.entries(b.scene.files || {})) g.stored.set(f, v)
    if (g.ex) {
      g.ex.addFiles(Object.values(files))
      g.ex.updateScene({ elements: b.scene.elements, appState: b.scene.appState, captureUpdate: CaptureUpdateAction.NEVER })
      g.ex.history.clear()
    }
    setState(s => ({ ...s, board: b, initial: g.ex ? s.initial : { elements: b.scene.elements, appState: b.scene.appState, files } }))
  }, [api, id, images])

  const follow = useCallback(res => setMode({ editing: false, who: res.editor_name, you: res.you, free: !!res.free }), [])

  // ---------------------------------------------------------------- saving
  // Pictures first, then the drawing, so a saved board never points at a picture that isn't there.
  const store = useCallback(async (board, used, all, known) => {
    const files = {}
    for (const f of used) {
      if (!known?.has(f)) {
        const { blob, ext } = await storable(all[f].dataURL)
        await api.putFile(`${board}/${f}.${ext}`, blob)
        known?.set(f, { ext })
        files[f] = { ext }
      } else files[f] = known.get(f)
    }
    return files
  }, [api])

  const saveOnce = useCallback(async withPicture => {
    const g = r.current
    const snap = snapshot()
    const files = await store(id, snap.used, snap.all, g.stored)
    let preview = null
    if (withPicture) {
      try { const blob = await pictureOf({ ...snap, files: snap.all }, { side: 1100 }); preview = `${id}/preview-${crypto.randomUUID()}.png`; await api.putFile(preview, blob); g.picture = blob } catch { preview = null }
    }
    const res = await api.save(id, SESSION, g.version, { elements: snap.elements, appState: snap.appState, files }, wordsIn(snap.elements), preview)
    if (res.status === 'copy') {
      await store(res.board_id, snap.used, snap.all)
      if (SMALL) await api.stopEditing(res.board_id, SESSION) // the note opens the copy afresh, as if in a new tab
      g.dirty = false; g.over = true
      await dropDraft(me, id)
      moved.current(res.board_id, res.name)
      return
    }
    g.version = res.version; g.beat = Date.now()
    if (preview) { if (g.preview) api.dropFile(g.preview); g.preview = preview; g.pictured = snap.mark; g.picturedAt = Date.now() }
    if (snapshot().mark === snap.mark) { g.dirty = false; setSaved('saved'); await dropDraft(me, id) }
  }, [api, id, me, snapshot, store])

  // Saves until there is nothing left to save. Gives back whether everything is safely stored.
  const flush = useCallback((picture = true) => {
    const g = r.current
    if (!g?.ex || g.over || (!g.editing && !g.dirty)) return Promise.resolve(true)
    clearTimeout(g.timer); clearTimeout(g.pictureTimer); g.timer = null; g.due = 0
    if (g.running) { g.wantPicture ||= picture; return g.running.then(ok => (ok && (g.dirty || g.wantPicture) && !g.over ? flush(picture) : ok)) }
    const needsPicture = () => picture && g.pictured !== snapshot().mark
    if (!g.dirty && !needsPicture()) return Promise.resolve(true)
    g.wantPicture = false
    g.running = saveOnce(needsPicture()).then(() => {
      if (!g.dirty && !g.over && g.pictured !== snapshot().mark) g.pictureTimer = setTimeout(() => flush(true), 2500) // a picture once they pause
      return true
    }, e => {
      if (e.code === '23514' || e.code === '54000') { setSaved('toobig'); return false }
      setSaved('offline'); g.timer = setTimeout(() => flush(picture), 5000)
      return false
    }).finally(() => { g.running = null; if (g.dirty && !g.over && !g.timer && !g.closed) schedule() }) // eslint-disable-line no-use-before-define
    return g.running
  }, [saveOnce, snapshot]) // eslint-disable-line react-hooks/exhaustive-deps

  // A moment after the last stroke, but at least every four seconds while drawing carries on.
  const schedule = useCallback(() => {
    const g = r.current
    g.due ||= Date.now() + 4000
    clearTimeout(g.timer)
    g.timer = setTimeout(() => { g.timer = null; flush(Date.now() - (g.picturedAt || 0) > 10000) }, Math.max(0, Math.min(900, g.due - Date.now())))
  }, [flush])

  const keepOnDevice = useCallback(() => {
    const g = r.current
    if (g.draftTimer) return
    g.draftTimer = setTimeout(() => {
      g.draftTimer = null
      if (!g.dirty || g.over || !g.ex) return
      const snap = snapshot()
      const fresh = snap.used.filter(f => !g.stored.has(f))
      putDraft(me, id, {
        session: SESSION, version: g.version, words: wordsIn(snap.elements), at: Date.now(),
        scene: { elements: snap.elements, appState: snap.appState, files: Object.fromEntries(snap.used.filter(f => g.stored.has(f)).map(f => [f, g.stored.get(f)])) },
        images: Object.fromEntries(fresh.map(f => [f, { mimeType: snap.all[f].mimeType, dataURL: snap.all[f].dataURL }])),
      })
    }, 300)
  }, [id, me, snapshot])

  const onChange = useCallback((elements, appState, files) => {
    const g = r.current
    if (!g?.ex || g.over || !g.editing) return
    const mark = markOf(elements.filter(e => !e.isDeleted), appState, files)
    if (mark === g.mark) return
    g.mark = mark
    if (!g.touched) return // the library settling in, not the student
    g.dirty = true
    setSaved(s => (s === 'offline' ? s : 'saving'))
    keepOnDevice(); schedule()
  }, [keepOnDevice, schedule])

  // ---------------------------------------------------------------- whose turn it is
  const claim = useCallback(async (takeOver = false) => {
    const g = r.current
    const res = await api.startEditing(id, SESSION, takeOver)
    if (r.current !== g || g.over) return
    if (res.status === 'unknown') { g.over = !g.dirty; setState({ status: 'gone' }); return }
    if (res.status === 'watching') { g.editing = false; follow(res); return }
    if (res.version !== g.version) await refresh()
    g.editing = true; g.beat = Date.now()
    setMode({ editing: true })
  }, [api, id, refresh, follow])

  // Called whenever they draw or type. Tells the database someone is still here, at most every 20 seconds.
  const onActive = useCallback(() => {
    const g = r.current
    if (!g?.editing) return
    g.touched = true
    if (Date.now() - g.beat < 20000) return
    g.beat = Date.now()
    api.stillEditing(id, SESSION).then(still => { if (!still && r.current === g && !g.dirty) claim().catch(() => {}) }, () => {})
  }, [api, id, claim])

  const look = useCallback(async () => {
    const g = r.current
    if (!g || g.over || document.visibilityState !== 'visible') return
    let row
    try { row = await api.peek(id) } catch { return }
    if (r.current !== g || g.over) return
    if (!row) { if (g.dirty) flush(false); else { g.over = true; setState({ status: 'gone' }) } return } // over: nothing left to save
    setState(s => (s.board && s.board.name !== row.name ? { ...s, board: { ...s.board, name: row.name } } : s))
    if (g.editing) { if (row.editor_session && row.editor_session !== SESSION) { if (g.dirty) flush(false); else claim().catch(() => {}) } return }
    if (row.version !== g.version) await refresh().catch(() => {})
    if (!row.editor_id) claim().catch(() => {})
    else if (Date.now() - new Date(row.editor_seen_at) > IDLE) setMode(m => (m.editing || m.free ? m : { ...m, free: true }))
  }, [api, id, claim, refresh, flush])

  // ---------------------------------------------------------------- opening and closing
  useEffect(() => {
    const g = r.current = { stored: new Map(), version: 0, beat: 0 }
    let live = true
    const openIt = async () => {
      setState({ status: 'loading' })
      try {
        let res = await api.startEditing(id, SESSION)
        if (!live) return
        const draft = await getDraft(me, id)
        if (draft && !await tabIsOpen(draft.session)) {
          // Work that never reached the database. The same rules decide whether it goes in or becomes a copy.
          const known = Object.fromEntries(Object.entries(draft.images))
          const from = { ...draft.scene.files }
          const all = { ...await images(from), ...known }
          const files = { ...from }
          if (res.status !== 'unknown') Object.assign(files, await store(id, Object.keys(known), known))
          // While we hold the board here, saving has to be done as this tab.
          const as = res.status === 'editing' && res.version === draft.version ? SESSION : draft.session
          if (as !== SESSION && res.status === 'editing') api.stopEditing(id, SESSION)
          if (as !== SESSION) await wait(400)
          const out = await api.save(id, as, draft.version, { ...draft.scene, files }, draft.words, null)
          if (out.status === 'copy') { await store(out.board_id, Object.keys(all), all); if (SMALL) await api.stopEditing(out.board_id, as) }
          await dropDraft(me, id)
          if (!live) return
          if (out.status === 'copy') { g.over = true; moved.current(out.board_id, out.name); return }
          if (as !== SESSION) res = await api.startEditing(id, SESSION, true)
          else res.version = out.version
          g.stale = true // its picture is out of date
        }
        if (res.status === 'unknown') { setState({ status: 'gone' }); return }
        const b = await api.loadBoard(id)
        if (!live) return
        if (!b) { setState({ status: 'gone' }); return }
        const files = await images(b.scene.files)
        if (!live) return
        g.version = b.version; g.preview = b.preview_path; g.beat = Date.now(); g.editing = res.status === 'editing'
        for (const [f, v] of Object.entries(b.scene.files || {})) g.stored.set(f, v)
        if (g.editing) setMode({ editing: true }); else follow(res)
        setSaved('saved')
        setState({ status: 'ready', board: b, initial: { elements: b.scene.elements, appState: b.scene.appState, files } })
      } catch { if (live) setState({ status: 'failed', again: openIt }) }
    }
    openIt()

    const poll = setInterval(look, 8000)
    const hide = () => { if (document.visibilityState === 'hidden') { if (g.dirty) flush(true) } else look() }
    const online = () => { if (g.dirty) flush(true); else look() }
    const gone = () => { if (g.editing && !g.dirty) { api.stopEditing(id, SESSION); g.editing = false } }
    const back = e => { if (e.persisted) claim().catch(() => {}) }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('online', online); window.addEventListener('pagehide', gone); window.addEventListener('pageshow', back)
    return () => {
      live = false; g.closed = true
      clearInterval(poll); clearTimeout(g.timer); clearTimeout(g.pictureTimer)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('online', online); window.removeEventListener('pagehide', gone); window.removeEventListener('pageshow', back)
      if (g.editing && !g.over) api.stopEditing(id, SESSION)
    }
  }, [id, me]) // eslint-disable-line react-hooks/exhaustive-deps

  const attach = useCallback(ex => {
    const g = r.current
    g.ex = ex
    const fit = () => { const all = ex.getSceneElements(); if (all.length && r.current === g) ex.scrollToContent(all, { fitToViewport: true, viewportZoomFactor: 0.8, maxZoom: 1, animate: false }) }
    setTimeout(fit, 60)
    // A board made from a starter, or recovered from this device, has no up-to-date picture yet.
    setTimeout(() => { if (r.current === g && g.ex === ex && !g.closed) { const m = snapshot().mark; g.mark ??= m; if (g.editing && (g.stale || (!g.preview && ex.getSceneElements().length))) flush(true); else g.pictured ??= m } }, 1500)
  }, [flush, snapshot])

  return {
    ...state, mode, saved, attach, onChange, onActive,
    takeOver: () => claim(true),
    setName: name => setState(s => ({ ...s, board: { ...s.board, name } })),
    // Before leaving the page: finish saving, but don't hold anyone up for long. Anything unsaved is on this device.
    leave: () => Promise.race([flush(true), wait(6000)]),
    // The same inside a note, which needs to know how it went, and lets the next person in at once.
    async finish() {
      const g = r.current
      const all = flush(true).then(ok => (ok && g.dirty && !g.over ? flush(true) : ok))
      const ok = await Promise.race([all, wait(5000).then(() => false)])
      if (!ok || g.dirty) { await wait(400); return { ok: false } } // long enough for the copy on this device to be written
      if (g.editing && !g.over) { g.over = true; await Promise.race([api.stopEditing(id, SESSION), wait(1500)]) }
      return { ok: true, picture: g.picture || null }
    },
  }
}
