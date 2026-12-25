import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { Cross, OpenArrow, Plus } from './icons.jsx'
import { marksText, totalMarks } from '../lib/handin.js'

let key = 0
const blank = () => ({ key: ++key, name: '', marks: '' })

// Owner only: the project's name, module, due date and sections, who is in it, and deleting it.
export default function ProjectDetails({ data, onSave, onRemove, onDelete, onMarks, onClose }) {
  const { group, me, members } = data
  const [name, setName] = useState(group.name)
  const [module, setModule] = useState(group.module || '')
  const [due, setDue] = useState(group.due_on || '')
  const [sections, setSections] = useState(() => data.sections.map(s => ({ ...s, key: ++key, marks: s.marks ?? '' })))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const edit = f => e => { f(e.target.value); setErr('') }
  const change = (k, field) => e => { setSections(l => l.map(s => (s.key === k ? { ...s, [field]: e.target.value } : s))); setErr('') }

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) { setErr('The project needs a name.'); return }
    const kept = sections.filter(s => s.name.trim() || s.marks !== '')
    if (kept.some(s => !s.name.trim())) { setErr('Give each section a name.'); return }
    if (kept.some(s => s.marks !== '' && !(Number(s.marks) >= 0 && Number(s.marks) <= 1000))) { setErr('Marks should be a number, like 40.'); return }
    setBusy(true)
    try {
      await onSave({ name: name.trim(), module: module.trim() || null, due_on: due || null },
        onMarks ? undefined : kept.map(s => ({ id: s.id, name: s.name.trim(), marks: s.marks === '' ? null : Number(s.marks) })))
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
      {/* onMarks: sections have a form of their own, opened from the brief. Until the database is ready the real app edits them here. */}
      {onMarks ? <div className="ag-set"><b className="ag-set-h">Sections and marks</b>
        <button type="button" className="ag-act ag-btn ag-tomarks" onClick={onMarks}><span>{!data.sections.length ? 'Add your sections' : (data.sections.length === 1 ? '1 section' : `${data.sections.length} sections`) + (totalMarks(data.sections) ? `, ${marksText(totalMarks(data.sections))}` : '')}</span><OpenArrow /></button>
      </div> : <fieldset className="ag-set">
        <legend>Sections and marks</legend>
        {sections.length === 0 && <p className="ag-small">Split the work into parts, like Valuation for 40 marks.</p>}
        {sections.map(s => (
          <div key={s.key} className="ag-section-row">
            <input className="ag-in" aria-label="Section name" maxLength={80} value={s.name} onChange={change(s.key, 'name')} placeholder="Section" />
            <input className="ag-in" aria-label={`Marks for ${s.name || 'this section'}`} inputMode="decimal" value={s.marks} onChange={change(s.key, 'marks')} placeholder="Marks" />
            <button type="button" className="ag-x" aria-label={`Remove ${s.name || 'this section'}`} onClick={() => setSections(l => l.filter(x => x.key !== s.key))}><Cross /></button>
          </div>
        ))}
        <button type="button" className="ag-act ag-btn ag-add-section" onClick={() => setSections(l => [...l, blank()])}><Plus />Add a section</button>
      </fieldset>}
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
