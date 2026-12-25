import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { Cross, OpenArrow } from './icons.jsx'
import { marksText, totalMarks } from '../lib/handin.js'

// Owner only: the project's name, module and due date, who is in it, and deleting it. onMarks opens the sections' own form.
export default function ProjectDetails({ data, onSave, onRemove, onDelete, onMarks, onClose }) {
  const { group, me, members } = data
  const [name, setName] = useState(group.name)
  const [module, setModule] = useState(group.module || '')
  const [due, setDue] = useState(group.due_on || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const edit = f => e => { f(e.target.value); setErr('') }

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) { setErr('The project needs a name.'); return }
    setBusy(true)
    try {
      await onSave({ name: name.trim(), module: module.trim() || null, due_on: due || null })
    } catch { setErr('That didn’t save. Check your connection and try again.'); setBusy(false) }
  }

  return (
    <Dialog as="form" label="Project details" onClose={onClose} onSubmit={submit} className="ag-details">
      <div className="ag-dlg-top"><h2>Project details</h2><button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button></div>
      <label className="ag-field">Project name<input className="ag-in" autoComplete="off" maxLength={120} value={name} onChange={edit(setName)} /></label>
      <div className="ag-two-up">
        <label className="ag-field">Module<input className="ag-in" autoComplete="off" maxLength={120} value={module} onChange={edit(setModule)} placeholder="Optional" /></label>
        <label className="ag-field">Due date<input className="ag-in" type="date" value={due} onChange={edit(setDue)} /></label>
      </div>
      <div className="ag-set"><b className="ag-set-h">Sections and marks</b>
        <button type="button" className="ag-act ag-btn ag-tomarks" onClick={onMarks}><span>{!data.sections.length ? 'Add your sections' : (data.sections.length === 1 ? '1 section' : `${data.sections.length} sections`) + (totalMarks(data.sections) ? `, ${marksText(totalMarks(data.sections))}` : '')}</span><OpenArrow /></button>
      </div>
      {members.length > 1 && (
        <fieldset className="ag-set">
          <legend>People</legend>
          {members.filter(m => m.user_id !== me).map(m => (
            <div key={m.user_id} className="ag-person"><span className="ag-person-name">{m.full_name || 'A teammate'}</span>
              <button type="button" className="ag-textlink" aria-label={`Remove ${m.full_name || 'this person'}`} onClick={() => onRemove(m)}>Remove</button></div>
          ))}
        </fieldset>
      )}
      <p className="ag-err" role="alert">{err}</p>
      <div className="ag-form-foot">
        <button type="button" className="ag-textlink red" onClick={onDelete}>Delete project</button>
        <button type="submit" className="ag-cta" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </Dialog>
  )
}
