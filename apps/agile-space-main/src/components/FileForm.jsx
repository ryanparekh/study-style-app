import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { Cross } from './icons.jsx'

// Label a file and say which task it's for. Used for a new file and to rename one.
export default function FileForm({ file, head, tasks, onClose, onSave }) {
  const [label, setLabel] = useState(file.label ?? file.file_name.replace(/\.[^.]+$/, ''))
  const [task, setTask] = useState(file.task_id || '')
  const [err, setErr] = useState('')

  function submit(e) {
    e.preventDefault()
    if (!label.trim()) { setErr('Give it a label first.'); return }
    onSave({ ...file, label: label.trim().slice(0, 200), task_id: task || null })
  }

  return (
    <Dialog as="form" label={head} onClose={onClose} onSubmit={submit}>
      <div className="ag-dlg-top">
        <div><h2>{head}</h2><p className="ag-dlg-note">{file.file_name}</p></div>
        <button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button>
      </div>
      <label className="ag-field">Label<input className="ag-in" data-autofocus autoComplete="off" maxLength={200} value={label} onChange={e => { setLabel(e.target.value); setErr('') }} /></label>
      <label className="ag-field">Which task is it for?
        <select className="ag-in" value={task} onChange={e => setTask(e.target.value)}>
          <option value="">The whole project</option>
          {tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
      </label>
      <div className="ag-dlg-foot"><span className="ag-err" role="alert">{err}</span><button type="submit" className="ag-cta">{file.id ? 'Save' : 'Add file'}</button></div>
    </Dialog>
  )
}
