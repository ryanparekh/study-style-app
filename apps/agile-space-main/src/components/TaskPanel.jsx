import { useRef } from 'react'
import Dialog from './Dialog.jsx'
import { COLS, COL_LABEL, canCheck } from './board.js'
import { ACCEPT } from '../lib/files.js'
import { Cross, Squiggle } from './icons.jsx'
import { dayLabel, daysLate } from '../lib/dates.js'
import { initialOf } from '../lib/people.js'

// "About this task" beside three steps: Read the brief, Do the work, Get it checked.
// The button on the current step moves the task on.
export default function TaskPanel({ task, data, namer, nudged, onClose, onMove, onLink, onNudge, onOpenFile, onAddFile, onOpenIdea, onEdit }) {
  const { me, group, members, sections, files, ideas } = data
  const picker = useRef(null)
  const section = sections.find(s => s.id === task.section_id)
  const owner = namer.member(task.owner_id)
  const mine = task.owner_id === me
  const late = daysLate(task) > 0
  const step = task.col === 'todo' || task.col === 'doing' ? 1 : task.col === 'review' ? 2 : 3
  const myFiles = files.filter(f => f.task_id === task.id)
  const idea = ideas.find(i => i.task_id === task.id)
  const ownerName = namer.first(task.owner_id)
  const mayCheck = canCheck(task, me, members)
  const checkerSays = task.checker_id ? (task.checker_id === me ? 'You read' : namer.first(task.checker_id) + ' reads') : 'A teammate reads'

  const rows = [
    ['Who', namer.short(task.owner_id)],
    ['Due', task.due_on ? dayLabel(task.due_on) + (late ? ', late' : '') : 'Not set', late],
    section?.marks != null && ['Marks', `Part of ${section.marks} for ${section.name.toLowerCase()}`],
    ['Checked by', task.checker_id ? namer.short(task.checker_id) : owner ? 'Anyone but ' + (mine ? 'you' : ownerName) : 'Anyone'],
  ].filter(Boolean)

  const steps = [
    { t: 'Read the brief', s: 'See what a First looks like' + (section ? ' for ' + section.name.toLowerCase() : '') + '.', b: 'Open brief', tint: 'rose', go: () => onLink('brief') },
    {
      t: 'Do the work',
      s: task.col === 'todo' ? 'Start it so everyone knows you’re on it.' : task.col === 'doing' ? (mine ? 'You’re' : ownerName + ' is') + ' on this one.' : task.col === 'review' ? (mine ? 'You’ve' : ownerName + ' has') + ' sent it to be checked.' : 'All finished.',
      b: task.col === 'todo' ? 'Start it' : task.col === 'doing' ? 'Send to review' : myFiles[0] ? 'Open file' : 'Add a file',
      tint: 'amber',
      go: () => {
        if (task.col === 'todo') onMove(task.id, 'doing')
        else if (task.col === 'doing') onMove(task.id, 'review')
        else if (myFiles[0]) onOpenFile(myFiles[0].id)
        else picker.current.click()
      },
    },
    {
      t: 'Get it checked', tint: 'green', done: task.col === 'done', go: () => onMove(task.id, 'done'),
      s: checkerSays + ' it against the brief.',
      b: task.col === 'done' ? 'Checked' : task.col === 'review' && mayCheck ? 'Looks good' : null,
      wait: task.col !== 'review' ? 'After Review' : task.checker_id ? 'Waiting for ' + namer.first(task.checker_id) : 'Waiting for a teammate',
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
          {idea && (
            <div className="ag-row"><span>Started as</span>
              <b><button type="button" className="ag-row-link" onClick={() => onOpenIdea(idea.id)}>{idea.created_by === me ? 'Your idea' : namer.first(idea.created_by) + '’s idea'}</button></b>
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
                <span className={'ag-step-n' + (i === step ? ' now' : '')} aria-hidden="true">{i === 0 || i < step ? '✓' : i + 1}</span>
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
