import { useState } from 'react'
import { codeFrom } from '../lib/address.js'

// "Start a group project" and "I have an invite link". Used on its own page and in a dialog.
export default function StartProject({ onCreate, onInvite, onCancel }) {
  const [mode, setMode] = useState('start') // start | invite
  const [name, setName] = useState('')
  const [module, setModule] = useState('')
  const [due, setDue] = useState('')
  const [link, setLink] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const edit = f => e => { f(e.target.value); setErr('') }
  const swap = m => { setMode(m); setErr('') }

  async function submit(e) {
    e.preventDefault()
    if (mode === 'invite') {
      const code = codeFrom(link)
      if (code) onInvite(code); else setErr('That doesn’t look like an invite link. Paste the whole link.')
      return
    }
    if (!name.trim()) { setErr('Give your project a name first.'); return }
    setBusy(true)
    try { await onCreate({ name: name.trim(), module: module.trim(), due_on: due }) } catch { setErr('That didn’t save. Check your connection and try again.'); setBusy(false) }
  }

  return (
    <form className="ag-form" onSubmit={submit} noValidate>
      {mode === 'start' ? <>
        <label className="ag-field">Project name<input className="ag-in" key="name" data-autofocus autoComplete="off" maxLength={120} value={name} onChange={edit(setName)} placeholder="Group presentation" /></label>
        <label className="ag-field">Module<input className="ag-in" autoComplete="off" maxLength={120} value={module} onChange={edit(setModule)} placeholder="Optional" /></label>
        <label className="ag-field">Due date<input className="ag-in" type="date" value={due} onChange={edit(setDue)} /></label>
      </> : (
        <label className="ag-field">Invite link<input className="ag-in" key="link" autoFocus autoComplete="off" value={link} onChange={edit(setLink)} placeholder="Paste the link you were sent" /></label>
      )}
      <p className="ag-err" role="alert">{err}</p>
      <div className="ag-form-foot">
        <button type="button" className="ag-textlink" onClick={() => swap(mode === 'start' ? 'invite' : 'start')}>{mode === 'start' ? 'I have an invite link' : 'Start a project instead'}</button>
        <span className="ag-form-end">
          {onCancel && <button type="button" className="ag-textlink" onClick={onCancel}>Cancel</button>}
          <button type="submit" className="ag-cta" disabled={busy}>{mode === 'invite' ? 'Open invite' : busy ? 'Starting…' : 'Start project'}</button>
        </span>
      </div>
    </form>
  )
}
