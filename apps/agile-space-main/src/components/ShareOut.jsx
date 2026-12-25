// Gives someone's unfinished tasks to other people, all in one go. For when somebody has too much on, or has gone quiet.
import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { Close } from './meeting/parts.jsx'
import { dayLabel, daysLate, lateText } from '../lib/dates.js'

// tasks: theirs that aren't done. open: everyone's that aren't done. people: everyone, you last. onSave([[task id, new person or null]]).
export default function ShareOut({ person, tasks, open, people, me, namer, onSave, onClose }) {
  const [to, setTo] = useState({}) // { task id: person }; '' is nobody
  const [busy, setBusy] = useState(false)
  const name = namer.first(person), others = [...people].reverse().filter(p => p.user_id !== person)
  const moves = tasks.filter(t => t.id in to && to[t.id] !== person).map(t => [t.id, to[t.id] || null])
  // How much each person already has, with what's being given to them here, so it's easy to be fair.
  const load = id => open.filter(t => t.owner_id === id).length + moves.filter(([, u]) => u === id).length
  async function submit(e) { e.preventDefault(); if (busy) return; if (!moves.length) { onClose(); return } setBusy(true); await onSave(moves); setBusy(false) }
  return (
    <Dialog as="form" label={`Share out ${name}’s tasks`} onClose={onClose} onSubmit={submit} className="so">
      <div className="ag-dlg-top"><div><h2>Share out {name}’s tasks</h2><p className="ag-dlg-note">Pick who takes each one. The number is how many they’ll have.</p></div><Close onClick={onClose} /></div>
      <ul className="so-list">{tasks.map((t, i) => {
        const late = daysLate(t)
        return <li key={t.id}><span className="so-t"><b>{t.title}</b><span className={late ? 'late' : ''}>{late ? lateText(late) : t.due_on ? `Due ${dayLabel(t.due_on)}` : 'No date'}</span></span>
          <select className="ag-in" data-autofocus={i === 0 || undefined} aria-label={`Who takes ${t.title}?`} value={to[t.id] ?? person} onChange={e => setTo({ ...to, [t.id]: e.target.value })}>
            <option value={person}>Keep with {name}</option>
            {others.map(p => <option key={p.user_id} value={p.user_id}>{p.user_id === me ? 'You' : namer.first(p.user_id)} ({load(p.user_id)})</option>)}
            <option value="">Nobody yet</option>
          </select></li>
      })}</ul>
      <div className="ag-dlg-foot"><button type="submit" className="ag-cta" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
    </Dialog>
  )
}
