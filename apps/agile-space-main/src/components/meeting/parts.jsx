// The two steps shared by Add a meeting and Ask the group: pick a picture, then a form beside the same picture.
import { useState } from 'react'
import Dialog from '../Dialog.jsx'
import { Check, Cross } from '../icons.jsx'
import { dayLabel, todayISO } from '../../lib/dates.js'
import './meeting.css'

const Back = () => <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4l-6 6 6 6" /></svg>
export const Close = ({ onClick }) => <button type="button" className="ag-x" onClick={onClick} aria-label="Close"><Cross /></button>

// kinds: { key: { name, hint, picture } }. `kind` is the one picked before, if they came back.
// onLeave is for Escape or a click outside, which are easy to do by accident; onClose is for the cross.
// With `picked` (a list of keys) they can choose several; then it is a form, with a line under the heading and its own foot.
export function PickPicture({ label, head, note, kinds, kind, picked, foot, className = '', onPick, onSubmit, onClose, onLeave = onClose }) {
  const on = k => (picked ? picked.includes(k) : kind ? k === kind : undefined)
  return (
    <Dialog as={picked ? 'form' : 'div'} label={label} onClose={onLeave} onSubmit={onSubmit} className={'mt mt-pick ' + className}>
      <div className="ag-dlg-top">{note ? <div><h2>{head}</h2><p className="ag-dlg-note">{note}</p></div> : <h2>{head}</h2>}<Close onClick={onClose} /></div>
      <div className="mt-kinds">
        {Object.entries(kinds).map(([k, v], i) => (
          <button key={k} type="button" className={`mt-kind ${k}`} aria-pressed={on(k)} data-autofocus={(kind ? k === kind : i === 0) || undefined} onClick={() => onPick(k)}>
            <span className="mt-pic"><img src={v.picture} alt="" width="320" height="230" /></span>
            <span className="mt-kind-t"><b>{v.name}</b><span>{v.hint}</span>{picked && <span className="hd-box" aria-hidden="true"><Check size={14} width={3.4} /></span>}</span>
          </button>
        ))}
      </div>
      {foot}
    </Dialog>
  )
}

// card: what it will look like in the Huddle, filling in as they type. Without onBack the kind can't be changed.
// Without cta it is only to look at. `top` and `foot` replace the heading and the bottom row. Use as="div" if there are forms inside.
export function PictureForm({ kind, name, picture, label, head, card, backLabel, onBack, err, note, cta, busy, onDelete, onSubmit, onClose, onLeave = onClose, as = 'form', top, foot, children }) {
  return (
    <Dialog as={as} label={label} onClose={onLeave} onSubmit={onSubmit} className={`mt mt-form ${kind}`}>
      <div className="mt-side">
        <div className="mt-card" aria-hidden="true">{card}</div>
        <img key={kind} className="mt-scene" src={picture} alt="" width="320" height="230" />
      </div>
      <div className="mt-main">
        {top || <div className="ag-dlg-top">
          <div className="mt-head">{onBack && <button type="button" className="mt-back" onClick={onBack} aria-label={backLabel}><Back />{name}</button>}<h2>{head}</h2></div>
          <Close onClick={onClose} />
        </div>}
        {children}
        {foot !== undefined ? foot : <div className="ag-dlg-foot">
          <span className={'ag-err' + (!err && note ? ' note' : '')} role="alert">{err || note}</span>
          {onDelete && <button type="button" className="ag-textlink red" onClick={onDelete}>Delete</button>}
          {cta && <button type="submit" className="ag-cta" disabled={busy}>{cta}</button>}
        </div>}
      </div>
    </Dialog>
  )
}

const week = () => Array.from({ length: 7 }, (_, i) => { const d = new Date(todayISO() + 'T12:00'); d.setDate(d.getDate() + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })

// The next seven days as buttons, and "Later" for any other. `optional`: tap the chosen day again to clear it, and no past days.
export function DayPicker({ value, onChange, optional, disabled }) {
  const [days] = useState(week)
  const other = value && !days.includes(value), [wd, n, mon] = other ? dayLabel(value).split(' ') : []
  return (
    <div className="mt-days">
      {days.map((d, i) => {
        const [day, num] = dayLabel(d).split(' ')
        return <button key={d} type="button" className="mt-day" disabled={disabled} aria-pressed={d === value} aria-label={(i ? '' : 'Today, ') + dayLabel(d)} onClick={() => onChange(optional && d === value ? '' : d)}><span>{i ? day : 'Today'}</span><b>{num}</b></button>
      })}
      <label className={'mt-day more' + (other ? ' on' : '')} title={other ? `${wd} ${n} ${mon}` : undefined}>
        {other ? <><span>{mon}</span><b>{n}</b></> : <><span>Later</span><b aria-hidden="true">…</b></>}
        <input type="date" aria-label="Another day" disabled={disabled} min={optional ? days[0] : undefined} value={other ? value : ''} onChange={e => onChange(e.target.value)} onClick={e => { try { e.currentTarget.showPicker() } catch { /* older browsers open it themselves */ } }} />
      </label>
    </div>
  )
}
