import { useState } from 'react'
import Dialog from './Dialog.jsx'

// Asks before something that can't be undone.
export default function ConfirmDialog({ title, text, yes, onYes, onClose }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function go() {
    setBusy(true); setErr('')
    try { await onYes() } catch { setErr('That didn’t work. Check your connection and try again.'); setBusy(false) }
  }
  return (
    <Dialog label={title} onClose={onClose}>
      <h2>{title}</h2>
      <p className="ag-dlg-text">{text}</p>
      <div className="ag-dlg-foot">
        <span className="ag-err" role="alert">{err}</span>
        <button type="button" className="ag-textlink" data-autofocus onClick={onClose}>Cancel</button>
        <button type="button" className="ag-cta danger" disabled={busy} onClick={go}>{busy ? 'Please wait…' : yes}</button>
      </div>
    </Dialog>
  )
}
