import { useState } from 'react'
import Dialog from './Dialog.jsx'

// Asks before something big. choice: { label, options: [[value, name]] } adds one thing to pick, given to onYes.
export default function ConfirmDialog({ title, text, yes, choice, onYes, onClose }) {
  const [picked, setPicked] = useState(choice?.options[0][0])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function go() {
    setBusy(true); setErr('')
    try { await onYes(picked) } catch { setErr('That didn’t work. Check your connection and try again.'); setBusy(false) }
  }
  return (
    <Dialog label={title} onClose={onClose}>
      <h2>{title}</h2>
      <p className="ag-dlg-text">{text}</p>
      {choice && <label className="ag-field">{choice.label}<select className="ag-in" value={picked} onChange={e => setPicked(e.target.value)}>{choice.options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>}
      <div className="ag-dlg-foot">
        <span className="ag-err" role="alert">{err}</span>
        <button type="button" className="ag-textlink" data-autofocus onClick={onClose}>Cancel</button>
        <button type="button" className="ag-cta danger" disabled={busy} onClick={go}>{busy ? 'Please wait…' : yes}</button>
      </div>
    </Dialog>
  )
}
