import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { firstName } from '../lib/people.js'

export default function AddTaskForm({ data, onClose, onAdd }) {
  const { me, members, sections } = data
  const [title, setTitle] = useState('')
  const [who, setWho] = useState(me)
  const [section, setSection] = useState(sections[0]?.id || '')
  const [due, setDue] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    const t = title.trim()
    if (!t) { setErr('Say what needs doing first.'); return }
    setBusy(true)
    await onAdd({ title: t.slice(0, 200), owner_id: who, section_id: section || null, due_on: due || null })
    setBusy(false)
  }

  return (
    <Dialog as="form" label="Add a task" onClose={onClose} onSubmit={submit} className="task-form" light>
      <div><h2>Add a task</h2><p className="lede">The whole group will see it in To do.</p></div>
      <label className="ag-field">What needs doing?<input className="ag-in" data-autofocus maxLength={200} value={title} onChange={e => { setTitle(e.target.value); setErr('') }} /></label>
      <div className="ag-two-up">
        <label className="ag-field">Who
          <select className="ag-in" value={who} onChange={e => setWho(e.target.value)}>
            {members.map(m => <option key={m.user_id} value={m.user_id}>{firstName(m.full_name) || 'A teammate'}</option>)}
          </select>
        </label>
        <label className="ag-field">Section
          <select className="ag-in" value={section} onChange={e => setSection(e.target.value)}>
            {sections.length === 0 && <option value="">None</option>}
            {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>
      <label className="ag-field">Due<input className="ag-in" type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
      <p className="ag-err" role="alert">{err}</p>
      <div className="ag-dlg-foot">
        <button type="button" className="ag-textlink" onClick={onClose}>Cancel</button>
        <button type="submit" className="ag-cta" disabled={busy}>Add task</button>
      </div>
    </Dialog>
  )
}
