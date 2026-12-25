import { useEffect, useRef, useState } from 'react'
import { Chevron } from './icons.jsx'
import { dayLabel } from '../lib/dates.js'

// The project's name in the header. Clicking it lists your projects, with "Start another".
export default function ProjectMenu({ group, groups, isOwner, onOpen, onStart, onDetails, onLeave, onSignOut, startOpen = false }) {
  const [open, setOpen] = useState(startOpen)
  const btn = useRef(null)
  const menu = useRef(null)
  useEffect(() => { if (open && !startOpen) menu.current?.querySelector('button')?.focus() }, [open, startOpen])
  const pick = fn => () => { setOpen(false); fn() }

  return (
    <div className="ag-proj-name">
      <button ref={btn} type="button" className="ag-proj-btn" aria-expanded={open} aria-label={`${group.name}: switch project`} onClick={() => setOpen(o => !o)}><b>{group.name}</b><Chevron /></button>
      {group.due_on && <span>due {dayLabel(group.due_on)}</span>}
      {open && <>
        <button type="button" className="ag-catch" aria-label="Close the list" tabIndex={-1} onClick={() => setOpen(false)} />
        <div ref={menu} className="ag-menu ag-pop" role="dialog" aria-label="Your projects" onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }}>
          <div className="ag-menu-h">Your projects</div>
          <div className="ag-menu-list">
            {groups.map(g => (
              <button key={g.id} type="button" className={'ag-menu-item' + (g.id === group.id ? ' on' : '')} aria-current={g.id === group.id || undefined} onClick={pick(() => onOpen(g.id))}>
                <span>{g.name}</span>{g.due_on && <small>{dayLabel(g.due_on)}</small>}
              </button>
            ))}
          </div>
          <button type="button" className="ag-invite" onClick={pick(onStart)}>Start another</button>
          <div className="ag-menu-more">
            {isOwner && <button type="button" className="ag-textlink" onClick={pick(onDetails)}>Project details</button>}
            <button type="button" className="ag-textlink" onClick={pick(onLeave)}>Leave project</button>
            <button type="button" className="ag-textlink" onClick={pick(onSignOut)}>Sign out</button>
          </div>
        </div>
      </>}
    </div>
  )
}
