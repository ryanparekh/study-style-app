// The Assignment brief and Our work, opened from the top of the Board. Both hold files or shared links, which also show in
// the Huddle's Files. The brief is one thing; Our work is as many as the group likes.
import { useState } from 'react'
import { PictureForm } from '../meeting/parts.jsx'
import { Check, Cross, Icon, UploadMark } from '../icons.jsx'
import { ACCEPT, fileProblem, sizeLabel } from '../../lib/files.js'
import { appName, kindName, kindOf, linkName, siteOf, webLink } from '../../lib/links.js'
import brief from './brief.svg'
import work from './work.svg'
import './shelf.css'
import './board-buttons.css'

const SHELF = {
  brief: { name: 'Assignment brief', picture: brief, drop: 'Drop the brief here', add: 'Add the brief', swap: 'Drop a new one to replace it', none: 'Choose the brief or paste a link to it first.', hint: 'A PDF or Word file, up to 25 MB', eg: 'Paste a link, like one from Moodle' },
  work: { name: 'Our work', picture: work, drop: 'Drop your work here', add: 'Add to our work', none: 'Choose a file or paste a link first.', hint: 'Word, PowerPoint, Excel or PDF', eg: 'Paste a link to a shared document' },
}
const bare = name => name.replace(/\.[^.]+$/, '').slice(0, 200)
const about = f => (f.url ? `${kindName(f)}, ${siteOf(f.url)}` : kindName(f) + (f.size ? ', ' + sizeLabel(f.size) : ''))

// A small coloured page, so slides, spreadsheets and documents can be told apart at a glance.
export const KindMark = ({ file }) => <span className={'sh-mark ' + kindOf(file)} aria-hidden="true"><Icon name={kindOf(file) === 'link' ? 'link' : 'file'} size={17} width={2.1} /></span>

// line: what it says under the name. onFinal is for Our work: one version of each thing is the one to hand in.
function Row({ file, title, line = about(file), onOpen, onRemove, onFinal }) {
  const text = <><KindMark file={file} /><span className="sh-row-t"><b>{title}</b><span>{line}</span></span></>
  return (
    <li className="sh-row">
      {onOpen ? <button type="button" className="sh-open" onClick={onOpen} aria-label={`Open ${title}, ${line}`}>{text}{!onFinal && <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 14L14 6M7 6h7v7" /></svg>}</button> : <div className="sh-open">{text}</div>}
      {onFinal && <button type="button" className="ag-act ag-btn sh-final" aria-pressed={!!file.final} aria-label={`${title}: ${file.final ? 'final version' : 'mark as final'}`} onClick={() => onFinal(file, !file.final)}>{file.final && <Check size={14} width={3.4} />}{file.final ? 'Final' : 'Mark as final'}</button>}
      {onRemove && <button type="button" className="sh-x" onClick={onRemove} aria-label={`Leave out ${title}`}><Cross /></button>}
    </li>
  )
}

// have: what is already there. onSave([{ file } or { url, label }], onProgress). onSkip: add the marks without the brief.
export default function ShelfForm({ shelf, have, namer, me, onSave, onFinal, onSkip, onOpen, onDelete, onClose }) {
  const S = SHELF[shelf], many = shelf === 'work', now = many ? null : have[0]
  const [picked, setPicked] = useState([]) // files chosen but not added yet
  const [link, setLink] = useState('')
  const [name, setName] = useState('')
  const [over, setOver] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(null) // null, or how much has uploaded (0 to 1)
  const url = webLink(link)

  function take(files) {
    const problem = files.map(fileProblem).find(Boolean)
    const good = files.filter(f => !fileProblem(f))
    setErr(problem ? problem + '.' : '')
    if (good.length) setPicked(old => (many ? [...old, ...good.filter(f => !old.some(o => o.name === f.name && o.size === f.size))] : good.slice(0, 1)))
  }
  async function submit(e) {
    e.preventDefault()
    if (busy !== null) return
    if (link.trim() && !url) { setErr('Paste a web link, like one from Google Docs or OneDrive.'); return }
    const items = [...picked.map(file => ({ file, label: many ? bare(file.name) : S.name })), ...(url && (many || !picked.length) ? [{ url, label: many ? name.trim() || linkName(url) : S.name }] : [])]
    if (!items.length) { setErr(S.none); return }
    setBusy(0); setErr('')
    // Whatever did go in is taken off the list, so trying again doesn't add it twice.
    try { await onSave(items, setBusy, done => { if (done.file) setPicked(old => old.filter(f => f !== done.file)); else { setLink(''); setName('') } }) }
    catch { setErr('That didn’t upload. Check your connection and try again.'); setBusy(null) }
  }

  const chosen = picked.map(f => ({ file_name: f.name, size: f.size }))
  const fresh = chosen[0] || (url ? { url } : null)
  const count = have.length + picked.length + (url ? 1 : 0)
  const names = [...picked.map(f => bare(f.name)), ...(url ? [name.trim() || linkName(url)] : []), ...have.map(f => f.label)]
  const card = many
    ? <><span className="ag-item-t">Our work</span><span className={'ag-item-p sh-names' + (count ? '' : ' mt-faint')}>{count ? names.slice(0, count > 3 ? 2 : 3).join('\n') + (count > 3 ? `\nand ${count - 2} more` : '') : 'Slides, spreadsheets, documents'}</span></>
    : <><span className="ag-item-t">Assignment brief</span><span className={'ag-item-p' + (fresh || now ? '' : ' mt-faint')}>{(fresh || now) ? (fresh || now).file_name || siteOf((fresh || now).url) : 'So everyone can check it'}</span></>
  const drop = !many && picked.length > 0 ? null : (
    <div className={'sh-drop' + (over ? ' over' : '') + (have.length || picked.length ? ' small' : '')}
      onDragOver={e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); if (!over) setOver(true) }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false) }}
      onDrop={e => { e.preventDefault(); setOver(false); if (busy === null) take([...(e.dataTransfer?.files || [])]) }}>
      <UploadMark />
      <span className="sh-drop-t"><b>{over ? 'Let go to add it' : now ? S.swap : S.drop}</b><span>{S.hint}</span></span>
      <label className="ag-act ag-btn ag-filebtn">Choose {many ? 'files' : 'a file'}<input type="file" aria-label={many ? 'Choose files' : 'Choose a file'} accept={ACCEPT} multiple={many} disabled={busy !== null} data-autofocus onChange={e => { take([...e.target.files]); e.target.value = '' }} /></label>
    </div>
  )

  return (
    <PictureForm kind={'shelf-' + shelf} picture={S.picture} label={S.name} head={S.name} card={card} err={err} busy={busy !== null} onClose={onClose} onSubmit={submit}
      onDelete={onDelete} cta={busy !== null ? (busy > 0 ? `Uploading ${Math.round(busy * 100)}%` : 'Saving…') : now ? 'Replace it' : S.add}>
      {have.length > 0 && (
        <div className="sh-have">{!many && <h3>Added by {now.created_by === me ? 'you' : namer.first(now.created_by)}</h3>}
          <ul className="sh-list">{have.map(f => <Row key={f.id} file={f} title={many ? f.label : f.file_name || siteOf(f.url)} onOpen={() => onOpen(f)} {...(many ? { onFinal, line: `${appName(f)}, from ${f.created_by === me ? 'you' : namer.first(f.created_by)}` } : {})} />)}</ul></div>
      )}
      {picked.length > 0 && (
        <div className="sh-have"><h3>Ready to add</h3>
          <ul className="sh-list">{picked.map((f, i) => <Row key={f.name + f.size} file={chosen[i]} title={many ? bare(f.name) : f.name} onRemove={busy === null ? () => { setPicked(picked.filter(x => x !== f)); setErr('') } : null} />)}</ul></div>
      )}
      {drop}
      {(many || !picked.length) && (
        <div className={many && url ? 'sh-link two' : 'sh-link'}>
          <label className="ag-field">Or share a link<input className="ag-in" type="text" inputMode="url" autoComplete="off" maxLength={2000} disabled={busy !== null} value={link} onChange={e => { setLink(e.target.value); setErr('') }} placeholder={S.eg} /></label>
          {many && url && <label className="ag-field">What is it?<input className="ag-in" autoComplete="off" maxLength={200} disabled={busy !== null} value={name} onChange={e => setName(e.target.value)} placeholder={linkName(url)} /></label>}
        </div>
      )}
      {onSkip && busy === null && <button type="button" className="hd-else sh-skip" onClick={onSkip}>Add the marks without it</button>}
      {busy > 0 && <span className="ag-prog-track wide" role="progressbar" aria-label="Uploading" aria-valuenow={Math.round(busy * 100)}><span className="ag-prog-fill" style={{ width: busy * 100 + '%' }} /></span>}
    </PictureForm>
  )
}
