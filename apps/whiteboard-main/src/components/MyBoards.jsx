import { useCallback, useEffect, useRef, useState } from 'react'
import Dialog from './Dialog.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import Screen from './Screen.jsx'
import { Cross, Dots, Plus, StudyStyleMark } from './icons.jsx'
import { Toast, useToast } from './Toast.jsx'
import { STARTERS, sceneFor } from '../lib/starters.js'
import { HOME } from '../lib/signin.js'
import { dayLabel, daysBetween, todayISO } from '../lib/dates.js'

const FAILED = 'That didn’t work. Check your connection and try again'
const local = iso => { const d = new Date(iso); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-') }
function changed(iso) {
  const day = local(iso), ago = daysBetween(day, todayISO())
  return ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : dayLabel(day) + (day.slice(0, 4) === todayISO().slice(0, 4) ? '' : ' ' + day.slice(0, 4))
}

// "My boards": your own boards, then each group's boards under its name.
export default function MyBoards({ api, me, onOpen, onSignOut }) {
  const [all, setAll] = useState(null) // { boards, groups, names }
  const [failed, setFailed] = useState(false)
  const [making, setMaking] = useState(null) // which place a new board goes: { group }
  const [renaming, setRenaming] = useState(null)
  const [sharing, setSharing] = useState(null)
  const [asking, setAsking] = useState(null)
  const { toast, say, clear } = useToast()

  const load = useCallback(async () => { try { setAll(await api.listAll()); setFailed(false) } catch { setFailed(true) } }, [api])
  useEffect(() => {
    load()
    const back = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load])
  const attempt = async (fn, done) => { try { await fn(); await load(); if (done) say(done); return true } catch { say(FAILED); return false } }

  if (!all) {
    return failed
      ? <Screen title="We can’t reach your boards"><p>Check your connection and try again.</p><div className="ag-form-foot end"><button type="button" className="ag-cta" onClick={load}>Try again</button></div></Screen>
      : <Screen title="Loading…" />
  }
  const { boards, groups, names } = all

  async function askDelete(b) {
    let used
    try { used = await api.usedIn(b.id) } catch { say(FAILED); return }
    const titles = [...new Set(used)]
    setAsking({
      title: `Delete ${b.name}?`, yes: 'Delete board',
      text: (titles.length ? `It’s used in ${titles.length === 1 ? `“${titles[0]}”` : `${titles.length} notes, including “${titles[0]}”`}, and will disappear from there. ` : '')
        + (b.group_id ? 'It goes for the whole group. ' : '') + 'It can’t be undone.',
      go: async () => { await api.deleteBoard(b.id); setAsking(null); await load(); say('Board deleted') },
    })
  }
  const card = b => (
    <BoardCard key={b.id} board={b} by={b.group_id && b.updated_by ? (b.updated_by === me ? 'you' : (names[b.updated_by] || '').split(' ')[0]) : ''} onOpen={() => onOpen(b.id)} acts={[
      ['Rename', () => setRenaming(b)],
      ['Duplicate', () => attempt(() => api.duplicateBoard(b.id, b.name.slice(0, 113) + ' (copy)'), 'Board duplicated')],
      !b.group_id && groups.length > 0 && ['Share with a group', () => setSharing(b)],
      (b.owner_id === me || groups.find(g => g.id === b.group_id)?.owner === me) && ['Delete', () => askDelete(b)],
    ].filter(Boolean)} />
  )
  const mine = boards.filter(b => !b.group_id)

  return (
    <main className="wb-home">
      <div className="wb-top">
        <a className="ag-home" href={HOME} aria-label="StudyStyle: all your apps"><StudyStyleMark />StudyStyle</a>
        <button type="button" className="ag-textlink" onClick={onSignOut}>Sign out</button>
      </div>
      <div className="wb-panel">
        <header className="wb-head"><h1>White<span>board</span></h1><button type="button" className="ag-cta" onClick={() => setMaking({ group: null })}><Plus />New board</button></header>
        <section aria-label="My boards"><h2>My boards</h2>
          <div className="wb-grid">{mine.map(card)}{!mine.length && <button type="button" className="wb-empty" onClick={() => setMaking({ group: null })}>Start your first board. Only you can see boards here</button>}</div></section>
        {groups.map(g => {
          const theirs = boards.filter(b => b.group_id === g.id)
          return (
            <section key={g.id} aria-label={g.name}>
              <div className="wb-sec"><h2>{g.name}</h2><button type="button" className="ag-textlink" onClick={() => setMaking({ group: g })}>New board for this group</button></div>
              {theirs.length ? <div className="wb-grid">{theirs.map(card)}</div> : <p className="ag-small">No boards yet. Everyone in the group can open boards here.</p>}
            </section>
          )
        })}
      </div>
      {making && <NewBoard api={api} group={making.group} onClose={() => setMaking(null)} onOpen={onOpen} />}
      {renaming && <Rename board={renaming} onClose={() => setRenaming(null)} onSave={async name => { if (await attempt(() => api.renameBoard(renaming.id, name))) setRenaming(null) }} />}
      {sharing && <Share board={sharing} groups={groups} onClose={() => setSharing(null)} onSave={async g => { if (await attempt(() => api.shareBoard(sharing.id, g.id), `Shared with ${g.name}`)) setSharing(null) }} />}
      {asking && <ConfirmDialog title={asking.title} text={asking.text} yes={asking.yes} onYes={asking.go} onClose={() => setAsking(null)} />}
      <Toast toast={toast} onClear={clear} />
    </main>
  )
}

function BoardCard({ board, by, acts, onOpen }) {
  const [open, setOpen] = useState(false)
  const btn = useRef(null), menu = useRef(null)
  useEffect(() => { if (open) menu.current?.querySelector('button')?.focus() }, [open])
  return (
    <article className="wb-card">
      <button type="button" className="wb-card-btn" onClick={onOpen}>
        <span className="wb-thumb">{board.picture && <img src={board.picture} alt="" loading="lazy" />}</span>
        <span className="wb-card-t">{board.name}</span>
        <span className="wb-card-m">Changed {changed(board.updated_at)}{by && ' by ' + by}</span>
      </button>
      <button ref={btn} type="button" className="wb-more" aria-label={`More for ${board.name}`} aria-expanded={open} onClick={() => setOpen(o => !o)}><Dots /></button>
      {open && <>
        <button type="button" className="ag-catch" aria-label="Close the menu" tabIndex={-1} onClick={() => setOpen(false)} />
        <div ref={menu} className="ag-menu ag-pop" role="menu" onKeyDown={e => {
          const items = [...menu.current.querySelectorAll('button')], i = items.indexOf(document.activeElement)
          if (e.key === 'Escape') { setOpen(false); btn.current.focus() }
          if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus() }
          if (e.key === 'ArrowUp') { e.preventDefault(); items[(i + items.length - 1) % items.length].focus() }
        }}>
          {acts.map(([label, go]) => <button key={label} type="button" role="menuitem" className={'ag-menu-item' + (label === 'Delete' ? ' red' : '')} onClick={() => { setOpen(false); go() }}>{label}</button>)}
        </div>
      </>}
    </article>
  )
}

function NewBoard({ api, group, onClose, onOpen }) {
  const [busy, setBusy] = useState(null)
  const [err, setErr] = useState('')
  async function make(s) {
    setBusy(s.id); setErr('')
    try { onOpen(await api.createBoard({ name: s.title || s.name, group_id: group?.id || null, ...await sceneFor(s) })) } catch { setErr(FAILED + '.'); setBusy(null) }
  }
  return (
    <Dialog label="New board" onClose={onClose} className="wb-new">
      <div className="ag-dlg-top"><div><h2>New board</h2><p className="ag-dlg-note">{group ? `Everyone in ${group.name} can open it.` : 'Only you can open it.'}</p></div>
        <button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button></div>
      <div className="wb-starters">
        {STARTERS.map((s, i) => <button key={s.id} type="button" className="wb-starter" data-autofocus={i === 0 || undefined} disabled={!!busy} onClick={() => make(s)}><Sketch id={s.id} /><span>{busy === s.id ? 'Opening…' : s.name}</span></button>)}
      </div>
      <p className="ag-err" role="alert">{err}</p>
    </Dialog>
  )
}

const b = (x, y, w, h, f) => <rect key={x + '-' + y} x={x} y={y} width={w} height={h} rx="3" fill={f} stroke="#141a20" strokeOpacity=".35" />
const SKETCH = {
  blank: null,
  storyboard: [b(8, 12, 30, 18, '#ffd8a8'), b(45, 12, 30, 18, '#fcc2d7'), b(82, 12, 30, 18, '#ffec99'), b(8, 40, 30, 18, '#b2f2bb'), b(45, 40, 30, 18, '#a5d8ff'), b(82, 40, 30, 18, '#d0bfff')],
  essay: [b(8, 8, 104, 9, '#ffd8a8'), b(8, 21, 104, 9, '#ffec99'), b(8, 35, 31, 12, '#a5d8ff'), b(44.5, 35, 31, 12, '#a5d8ff'), b(81, 35, 31, 12, '#a5d8ff'), b(8, 52, 49, 10, '#fcc2d7'), b(63, 52, 49, 10, '#b2f2bb')],
  plan: [b(8, 8, 104, 10, '#ffd8a8'), b(8, 25, 22, 13, '#fcc2d7'), b(35, 25, 22, 13, '#ffec99'), b(62, 25, 22, 13, '#d0bfff'), b(89, 25, 23, 13, '#b2f2bb'), b(8, 45, 49, 17, '#fff'), b(63, 45, 49, 17, '#fff')],
  revision: [<path key="l" d="M60 35L26 16M60 35L94 16M60 35L26 55M60 35L94 55" stroke="#141a20" strokeOpacity=".4" />, <ellipse key="e" cx="60" cy="35" rx="18" ry="9" fill="#ffd8a8" stroke="#141a20" strokeOpacity=".35" />, b(10, 9, 28, 12, '#fcc2d7'), b(82, 9, 28, 12, '#a5d8ff'), b(10, 49, 28, 12, '#ffec99'), b(82, 49, 28, 12, '#b2f2bb')],
}
const Sketch = ({ id }) => <svg viewBox="0 0 120 70" fill="none" aria-hidden="true">{SKETCH[id]}</svg>

function Rename({ board, onClose, onSave }) {
  const [name, setName] = useState(board.name)
  const [err, setErr] = useState('')
  return (
    <Dialog as="form" label="Rename board" onClose={onClose} onSubmit={e => { e.preventDefault(); if (name.trim()) onSave(name.trim()); else setErr('Give it a name first.') }}>
      <h2>Rename board</h2>
      <label className="ag-field">Name<input className="ag-in" data-autofocus autoComplete="off" maxLength={120} value={name} onFocus={e => e.target.select()} onChange={e => { setName(e.target.value); setErr('') }} /></label>
      <div className="ag-dlg-foot"><span className="ag-err" role="alert">{err}</span><button type="button" className="ag-textlink" onClick={onClose}>Cancel</button><button type="submit" className="ag-cta">Save</button></div>
    </Dialog>
  )
}

function Share({ board, groups, onClose, onSave }) {
  const [id, setId] = useState(groups[0].id)
  return (
    <Dialog as="form" label="Share with a group" onClose={onClose} onSubmit={e => { e.preventDefault(); onSave(groups.find(g => g.id === id)) }}>
      <h2>Share {board.name}</h2>
      <p className="ag-dlg-text">Everyone in the group will be able to open it and draw on it. A shared board can’t be made private again, but you can duplicate it first to keep your own.</p>
      <label className="ag-field">Group<select className="ag-in" data-autofocus value={id} onChange={e => setId(e.target.value)}>{groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
      <div className="ag-dlg-foot"><button type="button" className="ag-textlink" onClick={onClose}>Cancel</button><button type="submit" className="ag-cta">Share</button></div>
    </Dialog>
  )
}
