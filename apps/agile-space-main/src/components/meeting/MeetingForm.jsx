// Adding or changing a meeting. First pick a picture, in person or online, then fill in the form beside it.
// The pictures are "Library and bedroom" (option 4) from the design canvas. To change one, replace in-person.svg or
// online.svg in this folder (320 wide, 230 tall) and match its wall colour at the top of meeting.css.
import { useState } from 'react'
import Dialog from '../Dialog.jsx'
import { Cross } from '../icons.jsx'
import { clockLabel, dayLabel, todayISO } from '../../lib/dates.js'
import inPerson from './in-person.svg'
import online from './online.svg'
import './meeting.css'

const KINDS = {
  room: { name: 'In person', hint: 'Meet up in the same place', picture: inPerson, where: 'Where?', eg: 'Library room 4' },
  online: { name: 'Online', hint: 'Join from wherever you are', picture: online, where: 'Meeting link', eg: 'Paste the link' },
}
// A meeting only stores its place, so online ones without a proper link are saved as "Online" or "Online: what they typed".
const isLink = s => /^(https?:\/\/|www\.)\S+$|^[\w-]+(\.[\w-]+)+\/\S+$/i.test(s)
const read = place => (isLink(place) ? ['online', place] : /^online(: |$)/i.test(place) ? ['online', place.replace(/^online(: )?/i, '')] : ['room', place])
const write = (kind, where) => (kind === 'room' || isLink(where) ? where : where ? `Online: ${where}` : 'Online')

const week = () => Array.from({ length: 7 }, (_, i) => { const d = new Date(todayISO() + 'T12:00'); d.setDate(d.getDate() + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })

const Back = () => <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l-6 6 6 6" /></svg>

export default function MeetingForm({ meeting, head, onClose, onSave, onDelete }) {
  const [first, was] = read(meeting?.place || '')
  const [kind, setKind] = useState(meeting ? first : null)
  const [picking, setPicking] = useState(!meeting)
  const [title, setTitle] = useState(meeting?.title || '')
  const [date, setDate] = useState(meeting?.date || '')
  const [time, setTime] = useState(meeting?.time || '')
  const [where, setWhere] = useState(was)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [days] = useState(week)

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

  // One dialog for both steps, so the shade stays put. The key moves focus to the new step's first control.
  if (picking) return (
    <Dialog key="pick" label={head} onClose={onClose} className="mt mt-pick">
      <div className="ag-dlg-top"><h2>How are you meeting?</h2><button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button></div>
      <div className="mt-kinds">
        {Object.entries(KINDS).map(([k, v], i) => (
          <button key={k} type="button" className={`mt-kind ${k}`} aria-pressed={kind ? k === kind : undefined} data-autofocus={(kind ? k === kind : i === 0) || undefined} onClick={() => pick(k)}>
            <span className="mt-pic"><img src={v.picture} alt="" width="320" height="230" /></span>
            <span className="mt-kind-t"><b>{v.name}</b><span>{v.hint}</span></span>
          </button>
        ))}
      </div>
    </Dialog>
  )

  const K = KINDS[kind], other = date && !days.includes(date), place = write(kind, where.trim())
  const when = [dayLabel(date), clockLabel(time), place].filter(Boolean).join(', ')
  return (
    <Dialog key="form" as="form" label={head} onClose={onClose} onSubmit={submit} className={`mt mt-form ${kind}`}>
      <div className="mt-side">
        {/* The card as it will look in the Huddle, filling in as you type. */}
        <div className="mt-card" aria-hidden="true">
          <span className={'ag-item-t' + (title.trim() ? '' : ' mt-faint')}>{title.trim() || 'Your meeting'}</span>
          <span className="ag-item-p">{when || 'Day, time and place'}</span>
        </div>
        <img key={kind} className="mt-scene" src={K.picture} alt="" width="320" height="230" />
      </div>
      <div className="mt-main">
        <div className="ag-dlg-top">
          <div className="mt-head"><button type="button" className="mt-back" onClick={() => setPicking(true)} aria-label={`${K.name}. Change how you’re meeting`}><Back />{K.name}</button><h2>{head}</h2></div>
          <button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button>
        </div>
        <label className="ag-field">What’s it about?<input className="ag-in" data-autofocus autoComplete="off" maxLength={200} value={title} onChange={edit(setTitle)} placeholder="Valuation check-in" /></label>
        <div className="ag-field" role="group" aria-label="Which day?">Which day?
          <div className="mt-days">
            {days.map((d, i) => { const [wd, n] = dayLabel(d).split(' '); return <button key={d} type="button" className="mt-day" aria-pressed={d === date} aria-label={(i ? '' : 'Today, ') + dayLabel(d)} onClick={() => { setDate(d); setErr('') }}><span>{i ? wd : 'Today'}</span><b>{n}</b></button> })}
            <label className={'mt-day more' + (other ? ' on' : '')}>
              {other ? <><span>{dayLabel(date).split(' ')[2]}</span><b>{dayLabel(date).split(' ')[1]}</b></> : <><span>Later</span><b aria-hidden="true">…</b></>}
              <input type="date" aria-label="Another day" value={other ? date : ''} onChange={edit(setDate)} onClick={e => { try { e.currentTarget.showPicker() } catch { /* older browsers open it themselves */ } }} />
            </label>
          </div>
        </div>
        <div className="mt-row">
          <label className="ag-field">Time<input className="ag-in" type="time" value={time} onChange={edit(setTime)} /></label>
          <label className="ag-field">{K.where}<input className="ag-in" autoComplete="off" maxLength={280} value={where} onChange={edit(setWhere)} placeholder={K.eg} /></label>
        </div>
        <div className="ag-dlg-foot"><span className="ag-err" role="alert">{err}</span>{onDelete && <button type="button" className="ag-textlink red" onClick={onDelete}>Delete</button>}<button type="submit" className="ag-cta" disabled={busy}>{meeting?.id ? 'Save' : 'Add meeting'}</button></div>
      </div>
    </Dialog>
  )
}
