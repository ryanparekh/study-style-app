import { useState } from 'react'
import { COL_LABEL, matches } from './board.js'
import { Icon, Plus, UploadMark } from './icons.jsx'
import { ACCEPT } from '../lib/files.js'
import { clockLabel, dayLabel } from '../lib/dates.js'
import { boardIds, previewText, searchText } from '../lib/content.js'

function Card({ title, preview, picture, meta, acts, onOpen }) {
  return (
    <article className="ag-card">
      <button type="button" className={'ag-item-btn' + (acts ? ' has-acts' : '')} onClick={onOpen}>
        <span className="ag-item-t">{title}</span>
        {preview && <span className="ag-item-p">{preview}</span>}
        {picture && <span className="ag-thumb" aria-hidden="true"><img src={picture} alt="" loading="lazy" /></span>}
        <span className="ag-item-m">{meta}</span>
      </button>
      {acts && <div className="ag-acts">{acts}</div>}
    </article>
  )
}

const Act = ({ on, onClick, children }) => (
  <button type="button" className="ag-act ag-btn" aria-pressed={on === undefined ? undefined : !!on} onClick={onClick}>{children}</button>
)

function Column({ label, icon, add, tint, onAdd, children }) {
  return (
    <section aria-label={label} className="ag-col">
      <h2 className="ag-col-h big"><Icon name={icon} />{label}</h2>
      <div className="ag-scroll">
        {children}
        <button type="button" className={`ag-add ag-btn tint-${tint}`} onClick={onAdd}><Plus />{add}</button>
      </div>
    </section>
  )
}

export default function Huddle({ data, namer, q, onOpen, onAdd, onReply, onLike, onMakeTask, onShowTask, onFile }) {
  const { me, meetings, ideas, notes, files, tasks, members, boards } = data
  // The first board in a note that has a picture.
  const pictureIn = doc => boardIds(doc).map(id => boards.find(b => b.id === id)?.picture).find(Boolean)
  const [zone, setZone] = useState(false)
  const from = id => 'From ' + (id === me ? 'you' : namer.first(id))
  const taskOf = id => tasks.find(t => t.id === id)

  function dropFile(e) {
    e.preventDefault()
    setZone(false)
    const f = e.dataTransfer?.files?.[0]
    if (f) onFile(f)
  }

  return (
    <div className="ag-cols ag-r">
      <Column label="Meetings" icon="meeting" add="Add a meeting" tint="green" onAdd={() => onAdd('meeting')}>
        {meetings.filter(m => matches(q, m.title, m.place, namer.first(m.created_by))).map(m => {
          const going = Object.values(m.replies || {}).filter(a => a === 'yes').length
          const mine = m.replies?.[me]
          return (
            <Card key={m.id} title={m.title} onOpen={() => onOpen('meeting', m.id)}
              preview={[dayLabel(m.date), clockLabel(m.time), m.place].filter(Boolean).join(', ')}
              meta={`${going} of ${members.length} going`}
              acts={<>
                <Act on={mine === 'yes'} onClick={() => onReply(m, mine === 'yes' ? null : 'yes')}>I’m in</Act>
                <Act on={mine === 'no'} onClick={() => onReply(m, mine === 'no' ? null : 'no')}>I can’t make it</Act>
              </>} />
          )
        })}
      </Column>

      <Column label="Ideas" icon="idea" add="Add an idea" tint="violet" onAdd={() => onAdd('idea')}>
        {ideas.filter(i => matches(q, i.title, namer.first(i.created_by), searchText(i.content, boards))).map(i => {
          const liked = i.likes.includes(me)
          const n = i.likes.length
          const t = taskOf(i.task_id)
          return (
            <Card key={i.id} title={i.title} preview={previewText(i.content)} picture={pictureIn(i.content)} onOpen={() => onOpen('idea', i.id)}
              meta={`${from(i.created_by)}, ${n} ${n === 1 ? 'like' : 'likes'}`}
              acts={<>
                <Act on={liked} onClick={() => onLike(i)}>{liked ? 'Liked' : 'Like it'}</Act>
                {t ? <Act onClick={() => onShowTask(t.id)}>Task: {COL_LABEL[t.col]}</Act> : <Act onClick={() => onMakeTask(i)}>Make it a task</Act>}
              </>} />
          )
        })}
      </Column>

      <Column label="Notes" icon="note" add="Add a note" tint="amber" onAdd={() => onAdd('note')}>
        {notes.filter(n => matches(q, n.title, namer.first(n.created_by), searchText(n.content, boards))).map(n => (
          <Card key={n.id} title={n.title} preview={previewText(n.content)} picture={pictureIn(n.content)}
            meta={from(n.created_by)} onOpen={() => onOpen('note', n.id)} />
        ))}
      </Column>

      <section aria-label="Files" className={'ag-files' + (zone ? ' over' : '')}
        onDragOver={e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); if (!zone) setZone(true) }}
        onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setZone(false) }}
        onDrop={dropFile}>
        <h2 className="ag-col-h big"><Icon name="file" />Files</h2>
        <div className="ag-scroll">
          {files.filter(f => matches(q, f.label, f.file_name, namer.first(f.created_by))).map(f => {
            const t = taskOf(f.task_id)
            return <Card key={f.id} title={f.label} meta={(t ? 'For ' + t.title : 'For the whole project') + '. ' + from(f.created_by)} onOpen={() => onOpen('file', f.id)} />
          })}
          <div className="ag-drop">
            <UploadMark />
            <b>{zone ? 'Let go to add it' : 'Drop a file here'}</b>
            <label className="ag-pick ag-btn"><Plus />Add a file
              <input type="file" aria-label="Add a file" accept={ACCEPT} onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
            </label>
          </div>
        </div>
      </section>
    </div>
  )
}
