import { useRef } from 'react'
import Dialog from './Dialog.jsx'
import { COLS, COL_LABEL } from './board.js'
import { ACCEPT } from '../lib/files.js'
import { Cross, Squiggle } from './icons.jsx'
import { dayLabel, daysLate } from '../lib/dates.js'
import { initialOf } from '../lib/people.js'

// "About this task" beside three steps: Read the brief, Start the work, Finish it.
// The button on the current step moves the task on.
export default function TaskPanel({ task, data, namer, nudged, onClose, onMove, onLink, onNudge, onOpenFile, onAddFile, onShowAsk, onEdit }) {
  const { me, group, sections, files, ideas, polls, helps } = data
  const picker = useRef(null)
  const section = sections.find(s => s.id === task.section_id)
  const owner = namer.member(task.owner_id)
  const mine = task.owner_id === me
  const late = daysLate(task) > 0
  const noBrief = data.shelves && !files.some(f => f.kind === 'brief')
  const step = task.col === 'todo' ? 1 : task.col === 'doing' ? 2 : 3
  const myFiles = files.filter(f => f.task_id === task.id)
  const idea = ideas.find(i => i.task_id === task.id)
  const poll = polls.find(p => p.task_id === task.id)
  const from = poll || idea
  const stuck = helps.filter(h => h.task_id === task.id && !h.sorted_at)
  const ownerName = namer.first(task.owner_id)

  const rows = [
    ['Who', namer.short(task.owner_id)],
    ['Due', task.due_on ? dayLabel(task.due_on) + (late ? ', late' : '') : 'Not set', late],
    task.col === 'done' && task.done_by && ['Marked done by', `${namer.short(task.done_by)}, ${dayLabel(task.done_on)}`],
    section?.marks != null && ['Marks', `Part of ${section.marks} for ${section.name.toLowerCase()}`],
  ].filter(Boolean)

  const steps = [
    noBrief ? { t: 'Read the brief', s: 'Nobody’s added it yet.', b: 'Add the brief', tint: 'rose', wanting: true, go: () => onLink('brief') } : { t: 'Read the brief', s: 'See what a First looks like' + (section ? ' for ' + section.name.toLowerCase() : '') + '.', b: 'Open brief', tint: 'rose', go: () => onLink('brief') },
    {
      t: 'Start the work', tint: 'amber',
      s: task.col === 'todo' ? 'Start it so everyone knows you’re on it.' : task.col === 'doing' ? (mine ? 'You’re' : ownerName + ' is') + ' on this one.' : 'All finished.',
      b: task.col === 'todo' ? 'Start it' : myFiles[0] ? 'Open file' : 'Add a file',
      go: () => { if (task.col === 'todo') onMove(task.id, 'doing'); else if (myFiles[0]) onOpenFile(myFiles[0].id); else picker.current.click() },
    },
    {
      t: 'Finish it', tint: 'green', done: task.col === 'done', go: () => onMove(task.id, 'done'),
      s: task.col === 'done' ? 'It’s in Done for the whole group to see.' : 'Read it against the brief, then move it to Done.',
      b: task.col === 'done' ? 'Done' : task.col === 'doing' ? 'Mark as done' : null, wait: 'Once it’s started',
    },
  ]
  const prev = COLS[COLS.indexOf(task.col) - 1]

  return (
    <Dialog label={task.title} onClose={onClose} className="ag-task">
      <button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button>
      <div className="ag-task-top">
        <span className="ag-task-ini" aria-hidden="true">{owner ? initialOf(owner.full_name) : '?'}</span>
        <div><h2>{task.title}</h2><p>{section ? section.name + ', ' : ''}{group.name}</p></div>
        <b className={'ag-status st-' + task.col}>{COL_LABEL[task.col]}</b>
      </div>
      <div className="ag-task-two">
        <section className="ag-about">
          <h3>About this task</h3>
          {rows.map(([k, v, red]) => <div key={k} className="ag-row"><span>{k}</span><b className={red ? 'late' : ''}>{v}</b></div>)}
          {myFiles.length > 0 && (
            <div className="ag-row"><span>{myFiles.length > 1 ? 'Files' : 'File'}</span>
              <b>{myFiles.map((f, i) => <span key={f.id}>{i > 0 && ', '}<button type="button" className="ag-row-link" onClick={() => onOpenFile(f.id)}>{f.label}</button></span>)}</b>
            </div>
          )}
          {stuck.length > 0 && (
            <div className="ag-row"><span>Help</span>
              <b>{stuck.map(h => <button key={h.id} type="button" className="ag-row-link ask-stuck" onClick={() => onShowAsk(h.id)}>{h.created_by === me ? 'You’re' : namer.first(h.created_by) + ' is'} stuck: {h.title}</button>)}</b>
            </div>
          )}
          {from && (
            <div className="ag-row"><span>Started as</span>
              <b><button type="button" className="ag-row-link" onClick={() => onShowAsk(from.id)}>{(from.created_by === me ? 'Your ' : namer.first(from.created_by) + '’s ') + (poll ? 'poll' : 'idea')}</button></b>
            </div>
          )}
          {late && !mine && owner && (
            <button type="button" className="ag-nudge ag-btn" disabled={nudged} onClick={() => onNudge(task)}>
              {nudged ? ownerName + ' has been nudged' : 'Nudge ' + ownerName}
            </button>
          )}
        </section>
        <section className="ag-steps">
          <h3>{mine ? 'Your steps' : 'Steps'}</h3>
          {steps.map((s, i) => (
            <div key={s.t}>
              {i > 0 && <Squiggle />}
              <div className="ag-step">
                <span className={'ag-step-n' + (i === step ? ' now' : '')} aria-hidden="true">{!s.wanting && (i === 0 || i < step) ? '✓' : i + 1}</span>
                <span className="ag-step-txt"><b>{s.t}</b><span>{s.s}</span></span>
                {!s.b ? <span className="ag-wait">{s.wait}</span> : <button type="button" className={'ag-step-btn ag-btn ' + (i === step ? 'now' : 'tint-' + s.tint)} disabled={s.done} onClick={s.go}>{s.b}</button>}
              </div>
            </div>
          ))}
          <div className="ag-panel-links">
            {prev && <button type="button" className="ag-back" onClick={() => onMove(task.id, prev)}>Move back to {COL_LABEL[prev]}</button>}
            <button type="button" className="ag-back" onClick={onEdit}>Edit task</button>
          </div>
          <input ref={picker} type="file" accept={ACCEPT} hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onAddFile(f, task.id) }} />
        </section>
      </div>
    </Dialog>
  )
}
