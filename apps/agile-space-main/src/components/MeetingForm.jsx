import { useState } from 'react'
import Dialog from './Dialog.jsx'
import { Cross } from './icons.jsx'

export default function MeetingForm({ meeting, head, onClose, onSave }) {
  const [title, setTitle] = useState(meeting?.title || '')
  const [date, setDate] = useState(meeting?.date || '')
  const [time, setTime] = useState(meeting?.time || '')
  const [place, setPlace] = useState(meeting?.place || '')
  const [err, setErr] = useState('')

  function submit(e) {
    e.preventDefault()
    if (!title.trim()) { setErr('Add a title first.'); return }
    if (!date) { setErr('Pick a day first.'); return }
    onSave({ ...(meeting?.id ? { id: meeting.id } : {}), title: title.trim().slice(0, 200), date, time: time || null, place: place.trim().slice(0, 300) })
  }
  const edit = f => e => { f(e.target.value); setErr('') }

  return (
    <Dialog as="form" label={head} onClose={onClose} onSubmit={submit}>
      <div className="ag-dlg-top"><h2>{head}</h2><button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button></div>
      <label className="ag-field">What’s it about?<input className="ag-in" data-autofocus autoComplete="off" maxLength={200} value={title} onChange={edit(setTitle)} /></label>
      <div className="ag-two-up">
        <label className="ag-field">Day<input className="ag-in" type="date" value={date} onChange={edit(setDate)} /></label>
        <label className="ag-field">Time<input className="ag-in" type="time" value={time} onChange={edit(setTime)} /></label>
      </div>
      <label className="ag-field">Where?<input className="ag-in" autoComplete="off" maxLength={300} value={place} onChange={edit(setPlace)} placeholder="A room or a video link" /></label>
      <div className="ag-dlg-foot"><span className="ag-err" role="alert">{err}</span><button type="submit" className="ag-cta">{meeting?.id ? 'Save' : 'Add meeting'}</button></div>
    </Dialog>
  )
}
