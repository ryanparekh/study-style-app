import { useEffect, useRef, useState } from 'react'
import { TYPES, TYPE_LABEL, safeUrl } from '../lib/format.js'

const STAGE_OPTS = [['applied', 'Applied'], ['online_test', 'Online test'], ['video_interview', 'Interview'], ['assessment_centre', 'Assessment'], ['offer', 'Offer'], ['rejected', 'Rejected']]
const blank = { firm_name: '', title: '', type: 'summer_internship', locations: '', opens_on: '', deadline: '', deadline_type: 'fixed', apply_url: '', stage: 'applied' }

// "+ Add": a role the student found themselves. It's saved only to their own
// applications, never to the shared roles list.
export default function AddRole({ open, onClose, onSave }) {
  const ref = useRef(null)
  const [f, setF] = useState(blank)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) { setF(blank); setError(''); d.showModal() }
    if (!open && d.open) d.close()
  }, [open])

  const set = k => e => setF(prev => ({ ...prev, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!f.firm_name.trim() || !f.title.trim()) return setError('Please enter the firm and the role title.')
    let url = null
    if (f.apply_url.trim()) {
      url = safeUrl(f.apply_url.trim())
      if (!url) return setError('That link should start with https://')
    }
    if (f.deadline_type === 'fixed' && !f.deadline) return setError('Pick a deadline date, or choose "Rolling" or "Not sure".')
    setBusy(true)
    const err = await onSave({
      firm_name: f.firm_name.trim(),
      title: f.title.trim(),
      type: f.type,
      locations: f.locations.split(',').map(s => s.trim()).filter(Boolean),
      opens_on: f.opens_on || null,
      deadline: f.deadline_type === 'fixed' ? f.deadline : null,
      deadline_type: f.deadline_type,
      apply_url: url,
      stage: f.stage,
      extracted_from_link: false,
      extraction_status: 'manual',
    })
    setBusy(false)
    if (err) setError(err); else onClose()
  }

  return (
    <dialog ref={ref} className="add-dlg" onClose={onClose} onClick={e => { if (e.target === ref.current) onClose() }}>
      <form onSubmit={submit} noValidate>
        <h2>Add a role</h2>
        <p>Found one yourself? Add it here. It's only visible to you.</p>
        <label>Firm<input value={f.firm_name} maxLength={120} onChange={set('firm_name')} required /></label>
        <label>Role title<input value={f.title} maxLength={160} onChange={set('title')} required /></label>
        <div className="two">
          <label>Type
            <select value={f.type} onChange={set('type')}>{TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select>
          </label>
          <label>Stage
            <select value={f.stage} onChange={set('stage')}>{STAGE_OPTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
          </label>
        </div>
        <label><span>Locations <span>(separate with commas)</span></span><input value={f.locations} maxLength={200} onChange={set('locations')} placeholder="London, Manchester" /></label>
        <div className="two">
          <label>Opens on<input type="date" value={f.opens_on} onChange={set('opens_on')} /></label>
          <label>Deadline
            <select value={f.deadline_type} onChange={set('deadline_type')}>
              <option value="fixed">A set date</option>
              <option value="rolling">Rolling</option>
              <option value="unknown">Not sure</option>
            </select>
          </label>
        </div>
        {f.deadline_type === 'fixed' && <label>Deadline date<input type="date" value={f.deadline} onChange={set('deadline')} /></label>}
        <label><span>Link to the application <span>(optional)</span></span><input type="url" value={f.apply_url} maxLength={500} onChange={set('apply_url')} placeholder="https://" /></label>
        {error && <p className="err" role="alert">{error}</p>}
        <div className="acts">
          <button type="button" className="dlg-cancel" onClick={onClose}>Cancel</button>
          <button type="submit" className="icd-btn-or" disabled={busy}>{busy ? 'Saving…' : 'Add role'}</button>
        </div>
      </form>
    </dialog>
  )
}
