// The sections of the assignment and what each is worth, copied from the brief. Anyone in the group can change them.
import { useRef, useState } from 'react'
import { PictureForm } from '../meeting/parts.jsx'
import { Cross, Plus } from '../icons.jsx'
import { KindMark } from './ShelfForm.jsx'
import { marksText, totalMarks } from '../../lib/handin.js'
import { siteOf } from '../../lib/links.js'
import brief from './brief.svg'
import '../ask/ask.css'
import './shelf.css'
import './board-buttons.css'

let n = 0
const row = s => ({ key: ++n, id: s?.id, name: s?.name || '', marks: s?.marks == null ? '' : String(s.marks) })
const tidy = s => s.trim().replace(/\s+/g, ' ')
const number = r => (/^\d*\.?\d*$/.test(r.marks) && Number(r.marks)) || 0

// file: the brief, if there is one. draft: what they had typed if they clicked away by accident; onClose(draft) hands it back.
// onRemoving(section, others, moves, go) asks first when a section has tasks in it, and where they should go: go(section or null).
// moves: { removed section: where its tasks go }, saved along with the rest. It has every section being removed in it.
export default function MarksForm({ sections, file, addedBy, draft, onSave, onOpenFile, onReplaceFile, onRemoving, onClose }) {
  const [rows, setRows] = useState(() => draft?.rows || (sections.length ? sections.map(row) : [row(), row()]))
  const [moves, setMoves] = useState(draft?.moves || {})
  const [touched, setTouched] = useState(!!draft)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const box = useRef(null)
  const had = useRef(sections.map(s => s.id)) // what was here when this opened, so one a teammate adds meanwhile isn't taken out
  const change = fn => { setRows(fn); setTouched(true); setErr('') }
  const set = (key, o) => change(l => l.map(r => (r.key === key ? { ...r, ...o } : r)))
  const drop = r => change(l => l.filter(x => x.key !== r.key))
  function add() { change(l => [...l, row()]); setTimeout(() => { const all = box.current?.querySelectorAll('.ag-section-row'); all?.[all.length - 1]?.querySelector('input').focus() }, 0) }

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const kept = rows.filter(r => r.name.trim() || r.marks)
    if (!kept.length && !sections.length) { setErr('Add at least one section.'); return }
    if (kept.some(r => !r.name.trim())) { setErr('Give each section a name.'); return }
    if (kept.some(r => r.marks && !(/^(\d+\.?\d*|\.\d+)$/.test(r.marks) && Number(r.marks) <= 1000))) { setErr('Marks should be a number, like 40.'); return }
    if (new Set(kept.map(r => tidy(r.name).toLowerCase())).size < kept.length) { setErr('Two sections have the same name.'); return }
    setBusy(true)
    try { await onSave(kept.map(r => ({ id: r.id, name: tidy(r.name), marks: r.marks === '' ? null : Number(r.marks) })), { ...Object.fromEntries(had.current.filter(id => !kept.some(r => r.id === id)).map(id => [id, null])), ...moves }) }
    catch { setErr('That didn’t save. Check your connection and try again.'); setBusy(false) }
  }

  const named = rows.filter(r => r.name.trim()), total = totalMarks(rows.map(r => ({ marks: number(r) }))), most = Math.max(1e-9, ...rows.map(number))
  const card = <>
    <span className="ag-item-t">What it’s worth</span>
    <div className="hd-live">{(named.length ? named.slice(0, 5) : [{ key: 'a', name: 'First section', marks: '' }, { key: 'b', name: 'Second section', marks: '' }]).map(r => (
      <div key={r.key}><span className={named.length ? 'l' : 'l mt-faint'}>{r.name}</span><span>{number(r)}</span><span className="b"><span style={{ width: (number(r) / most) * 100 + '%' }} /></span></div>
    ))}</div>
  </>
  const leave = () => onClose(touched ? { rows, moves } : null)
  return (
    <PictureForm kind="shelf-brief marks" picture={brief} label="Assignment brief" head="Assignment brief" card={card} onSubmit={submit} onClose={() => onClose(null)} onLeave={leave}
      foot={<div className="ag-dlg-foot"><span className="ag-err" role="alert">{err}</span><span className="hd-total">{!err && total > 0 && `${marksText(total)} in total`}</span><button type="submit" className="ag-cta" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>}>
      {file && (
        <div className="sh-row sh-brief">
          <div className="sh-open"><KindMark file={file} /><span className="sh-row-t"><b>{file.file_name || siteOf(file.url)}</b><span>Added by {addedBy}</span></span></div>
          <button type="button" className="ag-act ag-btn sh-act" onClick={onReplaceFile}>Replace</button>
          <button type="button" className="ag-act ag-btn sh-act" onClick={onOpenFile}>Open</button>
        </div>
      )}
      <div className="hd-set" ref={box}>
        <h3>Sections and marks</h3>
        <p>Copy them from the marking table in your brief.</p>
        {rows.map((r, i) => (
          <div key={r.key} className="ag-section-row">
            <input className="ag-in" autoComplete="off" aria-label="Section name" maxLength={80} data-autofocus={(!sections.length && i === 0) || undefined} value={r.name} onChange={e => set(r.key, { name: e.target.value })} placeholder="Section" />
            <input className="ag-in" autoComplete="off" inputMode="decimal" maxLength={7} aria-label={`Marks for ${r.name.trim() || 'this section'}`} value={r.marks} onChange={e => set(r.key, { marks: e.target.value.replace(/[^0-9.]/g, '') })} placeholder="Marks" />
            <button type="button" className="ag-x" aria-label={`Remove ${r.name.trim() || 'this section'}`} onClick={() => (r.id ? onRemoving(r.id, rows.filter(x => x.id && x.key !== r.key), moves, to => { setMoves(old => ({ ...old, [r.id]: to })); drop(r) }) : drop(r))}><Cross /></button>
          </div>
        ))}
        <button type="button" className="ask-more" onClick={add}><Plus />Add a section</button>
      </div>
    </PictureForm>
  )
}
