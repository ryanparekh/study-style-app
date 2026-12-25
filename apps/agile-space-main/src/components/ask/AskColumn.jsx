import { useRef } from 'react'
import { COL_LABEL } from '../board.js'
import { Act, Like } from '../acts.jsx'
import { Check, Icon, Plus } from '../icons.jsx'
import { dayLabel, todayISO } from '../../lib/dates.js'
import { boardIds, previewText } from '../../lib/content.js'
import { andList } from '../../lib/handin.js'
import { askerOf, canDo, myVote, plainWhy, pollState } from '../../lib/ask.js'
import '../meeting/meeting.css'
import './ask.css'

const KIND = { poll: ['Poll', 2.6], idea: ['Idea', 2.2], help: ['Help', 2.2] }

// One choice: circle, name, votes, and a bar out of everyone in the group. Orange when it leads. A button when it can be tapped.
// names: who picked it, only for finding a time.
function Choice({ choice, n, lead, of, on, names, onClick }) {
  const inside = <>
    <span className="ask-dot" aria-hidden="true"><Check size={11} width={4} /></span><span className="l">{choice.label}</span><span aria-hidden="true">{n}</span>
    <span className={'ask-bar' + (lead ? ' lead' : '')} aria-hidden="true"><span style={{ width: Math.round((n / of) * 100) + '%' }} /></span>
    {names && <span className="ask-names">{names}</span>}
  </>
  const label = `${choice.label}, ${n} ${n === 1 ? 'vote' : 'votes'}${names ? ': ' + names : ''}`
  return onClick ? <button type="button" className={'ask-vote' + (names !== undefined ? ' many' : '')} aria-pressed={on} aria-label={label} onClick={onClick}>{inside}</button> : <div className={'ask-vote' + (on ? ' on' : '') + (names !== undefined ? ' many' : '')} role="img" aria-label={label + (on ? ', your vote' : '')}>{inside}</div>
}

function Card({ kind, x, data, namer, landing, on, canOpen }) {
  const { me, members, tasks, sections, boards } = data
  const box = useRef(null)
  const asker = askerOf(x, members), mine = asker === me // mine: asked by me, or by someone who has left a project I own
  const who = id => (id === me ? 'you' : namer.first(id))
  const task = tasks.find(t => t.id === x.task_id)
  const taskAct = task ? <Act onClick={() => on.showTask(task.id)}>Task: {COL_LABEL[task.col]}</Act> : null
  // Some buttons go once they've done their job. Keep the keyboard on this card rather than sending it back to the top.
  const run = fn => async () => { await fn(); setTimeout(() => { if (document.activeElement === document.body) box.current?.focus({ preventScroll: true }) }, 60) }

  let text = '', picture, votes, strip, calm, meta, acts
  if (kind === 'poll') {
    const s = pollState(x, members), voted = `${s.votes} of ${members.length} ${x.times ? 'answered' : 'voted'}`, vote = myVote(x, me)
    const can = c => canDo(x, c.id, members), names = c => (x.times ? andList([...can(c).filter(u => u !== me).map(u => namer.first(u)), ...(can(c).includes(me) ? ['you'] : [])], 5).replace(/^you/, 'You') : undefined)
    const row = (c, onClick) => <Choice key={c.id} choice={c} n={s.count(c.id)} lead={s.top > 0 && s.count(c.id) === s.top} of={members.length} on={x.times ? can(c).includes(me) : vote === c.id} names={names(c)} onClick={onClick && run(onClick)} />
    meta = `${voted}. Asked by ${who(x.created_by)}`
    if (s.state === 'open') {
      votes = x.choices.map(c => row(c, () => (x.times ? on.tickTime(x, c.id) : on.vote(x, c.id))))
      if (x.times) text = 'Tick every time you can do.'
      if (x.closes_on) meta = `${voted}. Closes ${x.closes_on === todayISO() ? 'today' : dayLabel(x.closes_on)}`
      if (mine && s.votes) acts = <Act onClick={run(() => on.close(x))}>Close the poll</Act>
    } else if (s.state === 'decided') {
      strip = 'Decided: ' + s.winner.label
      votes = x.choices.map(c => row(c)) // everyone's votes stay where they were, with the answer underneath
      acts = x.meeting_id ? <Act onClick={() => on.showMeeting(x.meeting_id)}>See the meeting</Act> : x.times ? <Act onClick={run(() => on.pollMeeting(x))}>Make it a meeting</Act> : taskAct || <Act onClick={run(() => on.pollTask(x))}>Make it a task</Act>
    } else if (s.state === 'tie') {
      calm = true
      strip = 'It’s a tie. ' + (mine ? 'Pick the winner' : namer.first(asker) + ' picks the winner')
      votes = x.choices.map(c => row(c, mine && s.leaders.includes(c) && (() => on.pickWinner(x, c))))
    } else {
      calm = true; strip = 'Nobody voted'
      if (mine) acts = <Act onClick={run(() => on.reopen(x))}>Open it again</Act>
    }
  } else if (kind === 'idea') {
    const part = sections.find(s => s.id === x.section_id)
    text = previewText(x.content)
    picture = boardIds(x.content).map(id => boards.find(b => b.id === id)?.picture).find(Boolean)
    meta = `From ${who(x.created_by)}${part ? '. For ' + part.name : ''}`
    acts = <><Like on={x.likes.includes(me)} count={x.likes.length} title={x.title} onClick={() => on.like(x)} />{taskAct || <Act onClick={run(() => on.ideaTask(x))}>Make it a task</Act>}</>
  } else {
    const done = !!x.sorted_at, helping = x.helper_id === me
    if (done) strip = 'Sorted' + (x.sorted_by && x.sorted_by === x.helper_id ? ' by ' + who(x.sorted_by) : '')
    meta = (task ? `For ${task.title}. ` : '') + (done ? 'Asked by ' : 'From ') + who(x.created_by)
      + (done ? '' : x.helper_id ? (helping ? '. You’re helping' : `. ${namer.first(x.helper_id)} is helping`) : x.to_user ? '. Asking ' + who(x.to_user) : '')
    if (!done) {
      const sorted = <Act onClick={run(() => on.sorted(x))}>It’s sorted</Act>
      acts = mine && !helping ? sorted : helping ? <><Act on onClick={run(() => on.offer(x, false))}>You’re helping</Act>{sorted}</> : x.helper_id ? null : <Act onClick={run(() => on.offer(x, true))}>I can help</Act>
    }
  }

  const editWord = kind === 'idea' && (plainWhy(x.content) === null || (data.shelves && !mine)) ? 'Open' : 'Edit' // a sketch or checklist opens in the note editor
  const top = <>
    <span className="ag-item-t">{x.title}</span>
    {text && <span className="ag-item-p ask-why">{text}</span>}
    {picture && <span className="ag-thumb" aria-hidden="true"><img src={picture} alt="" loading="lazy" /></span>}
  </>
  return (
    <article ref={box} tabIndex={-1} data-ask={x.id} aria-label={`${KIND[kind][0]}: ${x.title}`} className={'ag-card ask-card' + (landing ? ' ag-land' : '')}>
      <div className="ask-head"><span className="ask-kind"><Icon name={kind} size={15} width={KIND[kind][1]} />{x.times ? 'Find a time' : KIND[kind][0]}</span>
        {canOpen(kind, x) && <button type="button" className="ask-edit" aria-label={`${editWord} ${x.title}`} onClick={() => on.open(kind, x)}>{editWord}</button>}</div>
      <div className="ask-body">{top}</div>
      {votes && <div className="ask-votes" role="group" aria-label={x.title}>{votes}</div>}
      {strip && <div className={'ask-done ag-pop' + (calm ? ' calm' : '')}>{!calm && <Check />}<span>{strip}</span></div>}
      <p className="ask-meta">{meta}</p>
      {acts && <div className="ag-acts">{acts}</div>}
    </article>
  )
}

export default function AskColumn({ data, items, namer, none, landId, on, canOpen, onAdd }) {
  return (
    <section aria-label="Ask the group" className="ag-col ask-col">
      <h2 className="ag-col-h big"><Icon name="ask" width={2} />Ask the group</h2>
      <div className="ag-scroll ask-list">
        {items.map(({ kind, x }) => <Card key={x.id} kind={kind} x={x} data={data} namer={namer} landing={landId === x.id} on={on} canOpen={canOpen} />)}
        {none && <p className="ag-empty">No matches</p>}
      </div>
      <button type="button" className="ag-add ag-btn tint-violet" onClick={onAdd}><Plus />Ask something</button>
    </section>
  )
}
