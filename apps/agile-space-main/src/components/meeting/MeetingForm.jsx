// Adding or changing a meeting. First pick a picture, in person or online, then fill in the form beside it.
// The pictures are "Library and bedroom" (option 4) from the design canvas. To change one, replace in-person.svg or
// online.svg in this folder (320 wide, 230 tall) and match its wall colour at the top of meeting.css.
import { useState } from 'react'
import { DayPicker, PickPicture, PictureForm } from './parts.jsx'
import { clockLabel, dayLabel } from '../../lib/dates.js'
import inPerson from './in-person.svg'
import online from './online.svg'

export const KINDS = {
  room: { name: 'In person', hint: 'Meet up in the same place', picture: inPerson, where: 'Where?', eg: 'Library room 4' },
  online: { name: 'Online', hint: 'Join from wherever you are', picture: online, where: 'Meeting link', eg: 'Paste the link' },
}
// A meeting only stores its place, so online ones without a proper link are saved as "Online" or "Online: what they typed".
const isLink = s => /^(https?:\/\/|www\.)\S+$|^[\w-]+(\.[\w-]+)+\/\S+$/i.test(s)
export const read = place => (isLink(place) ? ['online', place] : /^online(: |$)/i.test(place) ? ['online', place.replace(/^online(: )?/i, '')] : ['room', place])
const write = (kind, where) => (kind === 'room' || isLink(where) ? where : where ? `Online: ${where}` : 'Online')

// onFindTime: opens a poll for finding a time instead. asksAgain: a new day or time asks everyone again.
export default function MeetingForm({ meeting, head, asksAgain, onFindTime, onClose, onSave, onDelete }) {
  const [first, was] = read(meeting?.place || '')
  const [kind, setKind] = useState(meeting ? first : null)
  const [picking, setPicking] = useState(!meeting)
  const [title, setTitle] = useState(meeting?.title || '')
  const [date, setDate] = useState(meeting?.date || '')
  const [time, setTime] = useState(meeting?.time || '')
  const [where, setWhere] = useState(was)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const pick = k => { if (kind && k !== kind) setWhere(''); setKind(k); setPicking(false); setErr('') }
  const edit = f => e => { f(e.target.value); setErr('') }

  async function submit(e) {
    e.preventDefault()
    if (!title.trim()) { setErr('Add a title first.'); return }
    if (!date) { setErr('Pick a day first.'); return }
    setBusy(true)
    await onSave({ ...(meeting?.id ? { id: meeting.id } : {}), title: title.trim().slice(0, 200), date, time: time || null, place: write(kind, where.trim()).slice(0, 300) })
    setBusy(false)
  }

  if (picking) return <PickPicture label={head} head="How are you meeting?" kinds={KINDS} kind={kind} onPick={pick} onClose={onClose}
    foot={onFindTime && !meeting && <button type="button" className="hd-else mt-find" onClick={onFindTime}>Not sure when? Find a time that suits everyone</button>} />

  const moved = asksAgain && meeting && date && (date !== meeting.date || (time || '') !== (meeting.time || ''))
  const K = KINDS[kind], place = write(kind, where.trim())
  const when = [dayLabel(date), clockLabel(time), place].filter(Boolean).join(', ')
  return (
    <PictureForm kind={kind} name={K.name} picture={K.picture} label={head} head={head} backLabel={`${K.name}. Change how you’re meeting`} onBack={() => setPicking(true)}
      onClose={onClose} onSubmit={submit} onDelete={onDelete} err={err} note={moved ? 'Everyone will be asked again' : ''} busy={busy} cta={meeting?.id ? 'Save' : 'Add meeting'}
      card={<><span className={'ag-item-t' + (title.trim() ? '' : ' mt-faint')}>{title.trim() || 'Your meeting'}</span><span className="ag-item-p">{when || 'Day, time and place'}</span></>}>
      <label className="ag-field">What’s it about?<input className="ag-in" data-autofocus autoComplete="off" maxLength={200} value={title} onChange={edit(setTitle)} placeholder="Weekly catch-up" /></label>
      <div className="ag-field" role="group" aria-label="Which day?">Which day?<DayPicker value={date} onChange={d => { setDate(d); setErr('') }} /></div>
      <div className="mt-row">
        <label className="ag-field">Time<input className="ag-in" type="time" value={time} onChange={edit(setTime)} /></label>
        <label className="ag-field">{K.where}<input className="ag-in" autoComplete="off" maxLength={280} value={where} onChange={edit(setWhere)} placeholder={K.eg} /></label>
      </div>
    </PictureForm>
  )
}
