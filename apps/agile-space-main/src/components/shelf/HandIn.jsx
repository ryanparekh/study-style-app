// The Hand-in checklist: first pick what you're handing in, then one list. Some lines tick themselves (see lib/handin.js),
// the group ticks the rest, and "We've handed it in" finishes it.
import { useState } from 'react'
import { PickPicture, PictureForm } from '../meeting/parts.jsx'
import { Check, OpenArrow, Pencil } from '../icons.jsx'
import { dateOf, dayLabel } from '../../lib/dates.js'
import { HANDIN, andList, dueText, kindsIn } from '../../lib/handin.js'
import report from './handin-report.svg'
import slides from './handin-slides.svg'
import video from './handin-video.svg'
import tick from './handin-check.svg'
import '../ask/ask.css'
import './shelf.css'
import './board-buttons.css'

const KINDS = {
  report: { name: HANDIN.report.name, hint: 'An essay or written report', picture: report },
  slides: { name: HANDIN.slides.name, hint: 'Slides you talk through', picture: slides },
  video: { name: HANDIN.video.name, hint: 'A recording you share a link to', picture: video },
}

// was: what they picked before, or null the first time. onSave([]) means it's something else.
export function HandInPick({ was, onSave, onClose }) {
  const [picked, setPicked] = useState(kindsIn(was))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(kinds) { if (busy) return; setBusy(true); await onSave(kinds); setBusy(false) }
  return (
    <PickPicture label="What are you handing in?" head="What are you handing in?" note="Pick everything you need to hand in." className="ask-pick hd-pick" kinds={KINDS} picked={picked} onClose={onClose}
      onPick={k => { setPicked(l => (l.includes(k) ? l.filter(x => x !== k) : [...l, k])); setErr('') }}
      onSubmit={e => { e.preventDefault(); if (picked.length) save(kindsIn(picked)); else setErr('Pick at least one.') }}
      foot={<div className="hd-foot">
        <button type="button" className="hd-else" disabled={busy} onClick={() => save([])}>It’s something else</button>
        <span className="ag-err" role="alert">{err}</span>
        <button type="submit" className="ag-cta" disabled={busy}>Make our checklist</button>
      </div>} />
  )
}

const Dot = ({ square }) => <span className={'ck-dot' + (square ? ' sq' : '')} aria-hidden="true"><Check size={14} width={3.4} /></span>

function Auto({ line, onGo }) {
  const text = <><Dot /><span className="t">{line.text}<small>{line.why}</small></span></>
  return line.ok ? <div className="ck-row on">{text}<span className="sr-only">Ticked</span></div> : <button type="button" className="ck-row" onClick={() => onGo(line.go)}>{text}<span className="sr-only">Not yet. Show me</span><OpenArrow /></button>
}

function Item({ line, namer, me, canChange, onTick, onEdit, onDelete }) {
  const [text, setText] = useState(null) // while its words are being changed
  const on = !!line.tick, by = on && (line.tick.user_id === me ? 'you' : namer.first(line.tick.user_id))
  if (text !== null) {
    const save = async e => { e.preventDefault(); const t = text.trim(); if (!t || t === line.text || await onEdit(line.own, t)) setText(null) }
    return (
      <li><form className="ck-own ck-edit" onSubmit={save} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setText(null) } }}>
        <input className="ag-in" autoFocus autoComplete="off" maxLength={200} aria-label="Change this" value={text} onChange={e => setText(e.target.value)} />
        <button type="submit" className="ag-act ag-btn">Save</button>
        <button type="button" className="ag-textlink red" onClick={() => onDelete(line.own)}>Delete</button>
      </form></li>
    )
  }
  return (
    <li className={canChange ? 'ck-mine' : undefined}>
      <button type="button" role="checkbox" aria-checked={on} className={'ck-row' + (on ? ' on' : '')} onClick={() => onTick(line.key, !on)}><Dot square /><span className="t">{line.text}{by && <small>Ticked by {by}</small>}</span></button>
      {canChange && <button type="button" className="sh-x ck-pen" aria-label={`Change ${line.text}`} title="Change" onClick={() => setText(line.text)}><Pencil /></button>}
    </li>
  )
}

// list: lib/handin.js's checklist(). canChange(item) says whether you can edit one of the group's own lines.
export function HandInList({ list, handin, group, me, namer, canChange, onKinds, onGo, onTick, onAddItem, onEditItem, onDeleteItem, onHandIn, onClose }) {
  const [own, setOwn] = useState('')
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const kinds = kindsIn(handin.kinds).map((k, i) => (i ? HANDIN[k].name.toLowerCase() : HANDIN[k].name))
  const name = kinds.length ? andList(kinds) : 'Something else', handed = handin.handed_at
  const things = n => (n === 1 ? '1 thing' : `${n} things`)

  async function add(e) {
    e.preventDefault()
    const text = own.trim().replace(/\s+/g, ' ')
    if (!text) return
    setOwn(''); setSure(false)
    if (list.groups.at(-1).items.some(i => i.text.toLowerCase() === text.toLowerCase())) return // already on the list
    if (!await onAddItem(text)) setOwn(text)
  }
  async function hand() {
    if (busy) return
    if (!handed && list.left && !sure) { setSure(true); return }
    setBusy(true); await onHandIn(!handed); setBusy(false); setSure(false)
  }
  const who = handed && (handin.handed_by === me ? 'you' : namer.first(handin.handed_by))
  const foot = handed ? `Handed in by ${who}, ${dayLabel(dateOf(handed))}` : sure && list.left ? `${things(list.left)} ${list.left === 1 ? 'isn’t' : 'aren’t'} ticked. Is it handed in anyway?` : list.left ? `${things(list.left)} left` : 'Everything’s ready'
  const card = <>
    <span className="ck-num"><b>{list.ready}</b> of {list.count} ready</span>
    <span className="ck-track"><span style={{ width: (list.ready / list.count) * 100 + '%' }} /></span>
    <span className="ag-item-p mm-next">{dueText(group.due_on)}</span>
  </>
  return (
    <PictureForm as="div" kind="check" name={name} picture={tick} label="Hand-in checklist" head="Hand-in checklist" backLabel={`${name}. Change what you’re handing in`} onBack={onKinds} onClose={onClose} card={card}
      foot={<div className="ag-dlg-foot"><span className="ag-err" role="status">{foot}</span><button type="button" className="ag-cta" disabled={busy} onClick={hand}>{handed ? 'Not handed in yet' : sure && list.left ? 'Yes, it’s handed in' : 'We’ve handed it in'}</button></div>}>
      <p className="sr-only">{list.ready} of {list.count} ready. {dueText(group.due_on)}</p>
      <div className="ck-two">
        <div className="ck-g"><h3 className="hd-h">These tick themselves</h3><ul className="ck-list">{list.autos.map(a => <li key={a.key}><Auto line={a} onGo={onGo} /></li>)}</ul></div>
        <div>{list.groups.map(g => (
          <div key={g.key} className="ck-g"><h3 className="hd-h">{g.name}</h3>
            {g.items.length > 0 && <ul className="ck-list">{g.items.map(i => <Item key={i.key} line={i} namer={namer} me={me} canChange={!!i.own && canChange(i.own)} onTick={(k, on) => { setSure(false); onTick(k, on) }} onEdit={onEditItem} onDelete={onDeleteItem} />)}</ul>}
            {g.key === 'own' && <form className="ck-own" onSubmit={add}><input className="ag-in" autoComplete="off" maxLength={200} aria-label="Something else your brief asks for" value={own} onChange={e => setOwn(e.target.value)} placeholder="Something else it asks for" /><button type="submit" className="ag-act ag-btn">Add</button></form>}
          </div>
        ))}</div>
      </div>
    </PictureForm>
  )
}
