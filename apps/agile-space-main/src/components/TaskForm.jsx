import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { firstName } from '../lib/people.js'

// Adds a task, or edits one (which also lets you pick who checks it).
export default function TaskForm({ data, task, onClose, onSave, onDelete }) {
  const { me, members, sections } = data
  const [title, setTitle] = useState(task?.title || '')
  const [who, setWho] = useState(task ? task.owner_id || '' : me)
  const [checker, setChecker] = useState(task?.checker_id || '')
  const [section, setSection] = useState(task ? task.section_id || '' : sections[0]?.id || '')
  const [due, setDue] = useState(task?.due_on || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const name = m => (m.user_id === me ? 'You' : firstName(m.full_name) || 'A teammate')

  async function submit(e) {
    e.preventDefault()
    const t = title.trim()
    if (!t) { setErr('Say what needs doing first.'); return }
    setBusy(true)
    await onSave({ title: t, owner_id: who || null, section_id: section || null, due_on: due || null, ...(task ? { checker_id: checker && checker !== who ? checker : null } : {}) })
    setBusy(false)
  }

  return (
    <Dialog as="form" label={task ? 'Edit task' : 'Add a task'} onClose={onClose} onSubmit={submit} className="task-form" light>
      <div><h2>{task ? 'Edit task' : 'Add a task'}</h2>{!task && <p className="lede">The whole group will see it in To do.</p>}</div>
      <label className="ag-field">What needs doing?<input className="ag-in" data-autofocus autoComplete="off" maxLength={200} value={title} onChange={e => { setTitle(e.target.value); setErr('') }} /></label>
      <div className="ag-two-up">
        <label className="ag-field">Who
          <select className="ag-in" value={who} onChange={e => setWho(e.target.value)}>
            {!who && <option value="">Nobody yet</option>}
            {members.map(m => <option key={m.user_id} value={m.user_id}>{name(m)}</option>)}
          </select>
        </label>
        <label className="ag-field">Section
          <select className="ag-in" value={section} onChange={e => setSection(e.target.value)}>
            {(task || sections.length === 0) && <option value="">None</option>}
            {sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>
      <div className={task ? 'ag-two-up' : ''}>
        <label className="ag-field">Due<input className="ag-in" type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
        {task && <label className="ag-field">Checked by
          <select className="ag-in" value={checker === who ? '' : checker} onChange={e => setChecker(e.target.value)}>
            <option value="">Anyone else</option>
            {members.filter(m => m.user_id !== who).map(m => <option key={m.user_id} value={m.user_id}>{name(m)}</option>)}
          </select>
        </label>}
      </div>
      <p className="ag-err" role="alert">{err}</p>
      <div className="ag-dlg-foot">
        {onDelete && <button type="button" className="ag-textlink red ag-left" onClick={onDelete}>Delete task</button>}
        <button type="button" className="ag-textlink" onClick={onClose}>Cancel</button>
        <button type="submit" className="ag-cta" disabled={busy}>{task ? 'Save' : 'Add task'}</button>
      </div>
    </Dialog>
  )
}
