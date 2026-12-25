import { useEffect, useRef, useState } from 'react'
import { daysLate } from '../lib/dates.js'
import { initialOf } from '../lib/people.js'

const MAX_FACES = 6

function loadOf(tasks, userId) {
  const open = tasks.filter(t => t.owner_id === userId && t.col !== 'done')
  const late = open.filter(t => daysLate(t) > 0).length
  if (late) return { text: late === 1 ? '1 task late' : `${late} tasks late`, late: true }
  if (open.length) return { text: open.length === 1 ? '1 task left' : `${open.length} tasks left`, late: false }
  return { text: tasks.some(t => t.owner_id === userId) ? 'All done' : 'No tasks yet', late: false }
}

// Overlapping initials in the top bar. Clicking them lists everyone in the group. With onPick, tapping a name shows their
// tasks on the Board, and you come first.
export default function PeopleMenu({ people, meId, groupName, tasks, onInvite, onPick, startOpen = false }) {
  const [open, setOpen] = useState(startOpen)
  const btn = useRef(null)
  const menu = useRef(null)
  const shown = people.slice(Math.max(0, people.length - MAX_FACES))
  const hidden = people.length - shown.length
  const Row = onPick ? 'button' : 'div'

  useEffect(() => { if (open && !startOpen) menu.current?.querySelector('button')?.focus() }, [open, startOpen])
  const close = () => { setOpen(false); btn.current?.focus() }
  // On the page, not the list, so Escape still works after a click that leaves nothing focused.
  useEffect(() => {
    if (!open) return
    const onKey = e => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
  const rows = onPick ? [...people].sort((a, b) => (b.user_id === meId) - (a.user_id === meId)) : people

  return (
    <div className="ag-people">
      <button ref={btn} type="button" className="ag-faces" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={`People in this group, ${people.length}`}>
        {hidden > 0 && <span className="ag-face ag-more" aria-hidden="true">+{hidden}</span>}
        {shown.map(p => <span key={p.user_id} className="ag-face" aria-hidden="true" style={{ background: p.bg, color: p.fg }}>{initialOf(p.full_name)}</span>)}
      </button>
      {open && <>
        <button type="button" className="ag-catch" aria-label="Close the list" tabIndex={-1} onClick={() => setOpen(false)} />
        <div ref={menu} className="ag-menu ag-pop" role="dialog" aria-label="People in this group">
          <div className="ag-menu-h">{groupName} group</div>
          {rows.map(p => {
            const load = loadOf(tasks, p.user_id)
            return (
              <Row key={p.user_id} {...(onPick ? { type: 'button', onClick: () => { close(); onPick(p.user_id) } } : {})} className="ag-person">
                <span className="ag-face" aria-hidden="true" style={{ background: p.bg, color: p.fg }}>{initialOf(p.full_name)}</span>
                <span className="ag-person-name">{p.user_id === meId ? 'You' : p.full_name || 'A teammate'}</span>
                <span className={'ag-person-load' + (load.late ? ' late' : '')}>{load.text}</span>
              </Row>
            )
          })}
          <button type="button" className="ag-invite" onClick={() => { setOpen(false); onInvite() }}>Invite someone</button>
        </div>
      </>}
    </div>
  )
}
