import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { Cross } from './icons.jsx'
import { sizeLabel } from '../lib/files.js'
import { siteOf } from '../lib/links.js'

// Label a file and say which task it's for. Used for a new file, and to open, rename or delete one.
export default function FileForm({ file, head, tasks, canDelete, onClose, onSave, onOpen, onDelete, onShowTask }) {
  const [label, setLabel] = useState((file.label ?? file.file_name.replace(/\.[^.]+$/, '')).slice(0, 200))
  const [task, setTask] = useState(file.task_id || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(null) // null, or how much has uploaded (0 to 1)
  const changed = !file.id || label.trim() !== file.label || task !== (file.task_id || '')

  async function submit(e) {
    e.preventDefault()
    if (!label.trim()) { setErr('Give it a label first.'); return }
    if (!changed) { onClose(); return }
    setBusy(0); setErr('')
    try { await onSave({ label: label.trim(), task_id: task || null }, setBusy) }
    catch { setErr(file.id ? 'That didn’t save. Check your connection and try again.' : 'That didn’t upload. Check your connection and try again.'); setBusy(null) }
  }

  return (
    <Dialog as="form" label={head} onClose={onClose} onSubmit={submit}>
      <div className="ag-dlg-top">
        <div><h2>{head}</h2><p className="ag-dlg-note">{file.url ? 'A link to ' + siteOf(file.url) : file.file_name + (file.size ? ', ' + sizeLabel(file.size) : '')}</p></div>
        <button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button>
      </div>
      {file.id && <button type="button" className="ag-act ag-btn ag-openfile" data-autofocus onClick={onOpen}>{file.url ? 'Open link' : 'Open file'}</button>}
      <label className="ag-field">Label<input className="ag-in" data-autofocus={file.id ? undefined : true} autoComplete="off" maxLength={200} value={label} onChange={e => { setLabel(e.target.value); setErr('') }} /></label>
      <label className="ag-field">Which task is it for?
        <select className="ag-in" value={task} onChange={e => setTask(e.target.value)}>
          <option value="">The whole project</option>
          {tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
      </label>
      {busy !== null && !file.id && <span className="ag-prog-track wide" role="progressbar" aria-label="Uploading" aria-valuenow={Math.round(busy * 100)}><span className="ag-prog-fill" style={{ width: busy * 100 + '%' }} /></span>}
      <p className="ag-err" role="alert">{err}</p>
      <div className="ag-dlg-foot">
        {canDelete && <button type="button" className="ag-textlink red ag-left" onClick={onDelete}>Delete</button>}
        {file.id && file.task_id && <button type="button" className="ag-textlink" onClick={() => onShowTask(file.task_id)}>See the task</button>}
        <button type="submit" className="ag-cta" disabled={busy !== null}>{file.id ? (busy !== null ? 'Saving…' : changed ? 'Save' : 'Done') : busy !== null ? `Uploading ${Math.round(busy * 100)}%` : 'Add file'}</button>
      </div>
    </Dialog>
  )
}
