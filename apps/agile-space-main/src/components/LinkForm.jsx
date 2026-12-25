import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { Cross } from './icons.jsx'
import { LINK_NAME } from './board.js'
import { ACCEPT, fileProblem } from '../lib/files.js'

// Sets what a column-top link opens: a web address or an uploaded file.
export default function LinkForm({ slot, link, onSave, onRemove, onClose }) {
  const [url, setUrl] = useState(link?.url || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(null) // null, or how much has uploaded (0 to 1)
  const name = LINK_NAME[slot]

  async function save(value) {
    setBusy(0); setErr('')
    try { await onSave(value, setBusy) } catch { setErr('That didn’t save. Check your connection and try again.'); setBusy(null) }
  }
  function submit(e) {
    e.preventDefault()
    const text = url.trim()
    let full = null
    try { full = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : 'https://' + text) } catch { /* handled below */ }
    if (!full || !/^https?:$/.test(full.protocol) || !full.hostname.includes('.')) { setErr('Paste a web link, like one from Google Docs or Moodle.'); return }
    save({ url: full.href })
  }
  function pick(e) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    const problem = fileProblem(file)
    if (problem) setErr(problem + '.'); else save({ file })
  }

  return (
    <Dialog as="form" label={name} onClose={onClose} onSubmit={submit}>
      <div className="ag-dlg-top"><div><h2>{name}</h2><p className="ag-dlg-note">{link?.file_name ? 'Now: ' + link.file_name : 'Add a link or a file. Everyone in the group can open it.'}</p></div>
        <button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button></div>
      <label className="ag-field">Link<input className="ag-in" data-autofocus type="text" inputMode="url" autoComplete="off" maxLength={2000} value={url} onChange={e => { setUrl(e.target.value); setErr('') }} placeholder="Paste a link" disabled={busy !== null} /></label>
      <p className="ag-err" role="alert">{err}</p>
      {busy !== null && busy > 0 && <span className="ag-prog-track wide" role="progressbar" aria-label="Uploading" aria-valuenow={Math.round(busy * 100)}><span className="ag-prog-fill" style={{ width: busy * 100 + '%' }} /></span>}
      <div className="ag-dlg-foot">
        {link && <button type="button" className="ag-textlink red ag-left" disabled={busy !== null} onClick={onRemove}>Remove</button>}
        <label className={'ag-act ag-btn ag-filebtn' + (busy !== null ? ' off' : '')}>Choose a file<input type="file" accept={ACCEPT} disabled={busy !== null} onChange={pick} /></label>
        <button type="submit" className="ag-cta" disabled={busy !== null}>{busy === null ? 'Save link' : 'Saving…'}</button>
      </div>
    </Dialog>
  )
}
