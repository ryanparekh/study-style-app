// Asking the group something: pick Poll, Idea or Help, then fill in the form beside the same picture. Also changes one.
import { useRef, useState } from 'react'
import { DayPicker, PickPicture, PictureForm } from '../meeting/parts.jsx'
import { Cross, Plus } from '../icons.jsx'
import { firstName, initialOf } from '../../lib/people.js'
import { todayISO } from '../../lib/dates.js'
import { WHY_MAX, askerOf, plainWhy, pollState, slotLabel } from '../../lib/ask.js'
import poll from './poll.svg'
import idea from './idea.svg'
import help from './help.svg'
import './ask.css'

const KINDS = {
  poll: { name: 'Poll', hint: 'Let everyone choose', picture: poll, head: 'New poll', cta: 'Ask the group', faint: 'Your question', none: 'Add your question first.' },
  idea: { name: 'Idea', hint: 'See what people think', picture: idea, head: 'New idea', cta: 'Share idea', faint: 'Your idea', none: 'Add your idea first.' },
  help: { name: 'Help', hint: 'Get unstuck together', picture: help, head: 'Ask for help', cta: 'Ask for help', faint: 'What you’re stuck on', none: 'Say what you’re stuck on first.' },
}
const BLANK = { title: '', why: '', section_id: '', task_id: '', to_user: null, choices: ['', ''], closes_on: '', times: false, slots: [{ date: '', time: '' }, { date: '', time: '' }] }
const fromItem = (kind, x) => ({
  ...BLANK, kind, title: x.title, why: kind === 'idea' ? plainWhy(x.content) || '' : '', section_id: x.section_id || '', task_id: x.task_id || '', to_user: x.to_user || null,
  choices: kind === 'poll' ? x.choices.map(c => c.label) : BLANK.choices, closes_on: x.closes_on || '', times: !!x.times, slots: x.times ? x.choices : BLANK.slots,
})
const tidy = s => s.trim().replace(/\s+/g, ' ')

// begin: 'times' goes straight to finding a time for a meeting. onlyMine: an idea can only be changed by whoever wrote it.
// canFindTime: offers that from the poll form too.
// `draft` is what they had typed if they clicked away by accident. onClose(draft) hands it back; the cross and saving clear it.
export default function AskForm({ item, kind: itemKind, draft, begin, onlyMine, canFindTime, data, people, namer, head, onSave, onDelete, onClose }) {
  const { me, members, sections, tasks } = data
  const [f, setF] = useState(() => (item ? fromItem(itemKind, item) : begin ? { ...BLANK, kind: 'poll', times: true } : draft || { ...BLANK, kind: null }))
  const [picking, setPicking] = useState(!item && !begin)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const choices = useRef(null)
  const version = useRef(item?.version) // which version of an idea they started from, so nobody's change is written over by accident
  const set = o => { setF(old => ({ ...old, ...o })); setErr('') }
  const text = name => e => set({ [name]: e.target.value })
  const leave = () => onClose(item ? null : f)
  const shut = () => onClose(null)
  const { kind } = f, times = kind === 'poll' && f.times, K = times ? { ...KINDS.poll, head: 'Find a time', faint: 'Your meeting', none: 'Say what it’s for first.' } : KINDS[kind]

  if (picking) return (
    <PickPicture label="Ask the group" head="What do you need from the group?" className="ask-pick" kinds={KINDS} kind={kind} onClose={shut} onLeave={leave}
      onPick={k => { set(k === kind ? { times: false } : { ...BLANK, kind: k }); setPicking(false) }} />
  )

  // What can still be changed. Anyone in the group can improve an idea; a poll or a request belongs to whoever asked.
  const state = item && kind === 'poll' ? pollState(item, members) : null
  const asker = item && item.created_by !== me && (kind !== 'idea' || (onlyMine && askerOf(item, members) !== me)) ? (namer.member(item.created_by) ? namer.first(item.created_by) : 'the person who asked') : null
  const fixed = !!asker || (state && state.state !== 'open') || (kind === 'help' && !!item?.sorted_at)
  const voted = !!state?.votes
  // Once someone votes, even while this is open, the question and choices are what they voted on.
  const question = voted ? item.title : f.title, options = voted ? item.choices.map(c => c.label) : times ? f.slots.filter(s => s.date && s.time).map(slotLabel) : f.choices
  const title = tidy(question)
  const note = asker ? `Only ${asker} can change this` : fixed ? (kind === 'poll' ? 'This poll has closed' : 'This one’s sorted') : voted ? 'People have voted, so only the day can change' : ''

  const filled = options.map(tidy).filter(Boolean)
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    if (!title) { setErr(K.none); return }
    if (times && !voted) {
      const used = f.slots.filter(s => s.date || s.time)
      if (used.some(s => !s.date || !s.time)) { setErr('Give each one a day and a time.'); return }
      if (used.length < 2) { setErr('Add at least two times.'); return }
      if (used.some(s => s.date < todayISO())) { setErr('One of those days has already gone.'); return }
    }
    if (kind === 'poll') {
      if (filled.length < 2) { setErr('Add at least two choices.'); return }
      if (new Set(filled.map(c => c.toLowerCase())).size < filled.length) { setErr(times ? 'Two of those times are the same.' : 'Two of your choices are the same.'); return }
      if (f.closes_on && f.closes_on < todayISO()) { setErr('Pick a day that hasn’t gone yet.'); return }
    }
    setBusy(true)
    const problem = await onSave(kind, { title, why: f.why.trim(), section_id: f.section_id || null, task_id: f.task_id || null, to_user: f.to_user, closes_on: f.closes_on || null, times, choices: voted ? null : times ? f.slots.filter(s => s.date && s.time).map(({ date, time }) => ({ date, time, label: slotLabel({ date, time }) })).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)) : filled, version: version.current })
    if (problem === 'AG004') version.current = null // they have been told; saving again is on purpose
    setBusy(false)
  }
  const setSlot = (i, o) => set({ slots: f.slots.map((s, j) => (j === i ? { ...s, ...o } : s)) })
  const focusChoice = i => setTimeout(() => choices.current?.querySelectorAll('input')[i]?.focus(), 0)

  const task = tasks.find(t => t.id === f.task_id)
  const rows = filled.length ? filled : times ? ['First time', 'Second time'] : ['First choice', 'Second choice']
  const card = <>
    <span className={'ag-item-t' + (title ? '' : ' mt-faint')}>{title || K.faint}</span>
    {kind === 'poll' && <div className="ask-votes preview">{rows.slice(0, 4).map((r, i) => <div key={i} className={'ask-vote' + (times ? ' many' : '') + (filled.length ? '' : ' mt-faint')}><span className="ask-dot" /><span className="l">{i === 3 && rows.length > 4 ? `${rows.length - 3} more choices` : r}</span><span>{state && !(i === 3 && rows.length > 4) && voted ? state.count(item.choices[i]?.id) : 0}</span><span className="ask-bar" /></div>)}</div>}
    {kind === 'idea' && <span className={'ag-item-p' + (f.why.trim() ? '' : ' mt-faint')}>{f.why.trim() || 'Why it would help'}</span>}
    {kind === 'help' && <span className="ag-item-p">{(task ? `For ${task.title}. ` : '') + 'Asking ' + (f.to_user ? namer.first(f.to_user) : 'everyone')}</span>}
  </>
  const others = people.filter(p => p.user_id !== me)
  const open = tasks.filter(t => t.col !== 'done' || t.id === f.task_id)

  return (
    <PictureForm kind={kind} name={K.name} picture={K.picture} label={item ? head : K.head} head={item ? head : K.head} card={card} backLabel={`${K.name}. Choose something else`} onBack={item ? null : () => setPicking(true)}
      onClose={shut} onLeave={leave} onSubmit={submit} onDelete={onDelete} err={err} note={note} busy={busy} cta={fixed ? null : item ? 'Save' : K.cta}>
      {kind === 'poll' && <>
        <label className="ag-field">{times ? 'What’s it for?' : 'What are you asking?'}<input className="ag-in" data-autofocus={!voted || undefined} disabled={fixed || voted} autoComplete="off" maxLength={200} value={question} onChange={text('title')} placeholder={times ? 'Weekly catch-up' : 'Which topic do we pick?'} /></label>
        {times ? <div className="ag-field" role="group" aria-label="Times">Which times could work?
          <div className="ask-slots" ref={choices}>
            {f.slots.map((s, i) => (
              <span key={i} className={'ask-slot' + (f.slots.length > 2 && !fixed && !voted ? ' cut' : '')}>
                <input className="ag-in" type="date" min={todayISO()} disabled={fixed || voted} aria-label={`Day ${i + 1}`} value={s.date} onChange={e => setSlot(i, { date: e.target.value })} />
                <input className="ag-in" type="time" disabled={fixed || voted} aria-label={`Time ${i + 1}`} value={s.time || ''} onChange={e => setSlot(i, { time: e.target.value })} />
                {f.slots.length > 2 && !fixed && !voted && <button type="button" className="sh-x" aria-label={`Remove time ${i + 1}`} onClick={() => set({ slots: f.slots.filter((_, j) => j !== i) })}><Cross /></button>}
              </span>
            ))}
            {f.slots.length < 6 && !fixed && !voted && <button type="button" className="ask-more" onClick={() => set({ slots: [...f.slots, { date: f.slots.at(-1).date, time: '' }] })}><Plus />Add a time</button>}
          </div>
        </div> : <div className="ag-field" role="group" aria-label="Choices">Choices
          <div className="ask-choices" ref={choices}>
            {options.map((c, i) => (
              <span key={i} className="ask-choice">
                <input className="ag-in" disabled={fixed || voted} autoComplete="off" maxLength={80} aria-label={`Choice ${i + 1}`} placeholder={`Choice ${i + 1}`} value={c} onChange={e => set({ choices: f.choices.map((o, j) => (j === i ? e.target.value : o)) })} />
                {f.choices.length > 2 && !fixed && !voted && <button type="button" aria-label={`Remove choice ${i + 1}`} onClick={() => { set({ choices: f.choices.filter((_, j) => j !== i) }); focusChoice(Math.max(0, i - 1)) }}><Cross /></button>}
              </span>
            ))}
            {f.choices.length < 6 && !fixed && !voted && <button type="button" className="ask-more" onClick={() => { set({ choices: [...f.choices, ''] }); focusChoice(f.choices.length) }}><Plus />Add a choice</button>}
          </div>
          {canFindTime && !item && <button type="button" className="hd-else ask-swap" onClick={() => set({ times: true })}>Finding a time to meet? Let people tick every time they can do</button>}
        </div>}
        <div className="ag-field" role="group" aria-label="Answer by, optional"><span>Answer by <span className="ask-opt">(optional)</span></span><DayPicker optional disabled={fixed} value={f.closes_on} onChange={d => set({ closes_on: d })} /></div>
      </>}
      {kind === 'idea' && <>
        <label className="ag-field">What’s your idea?<input className="ag-in" data-autofocus={!fixed || undefined} disabled={fixed} autoComplete="off" maxLength={200} value={f.title} onChange={text('title')} placeholder="Record one section at a time" /></label>
        <label className="ag-field"><span>Why would it help? <span className="ask-opt">(optional)</span></span><textarea className="ag-in ask-area" disabled={fixed} maxLength={WHY_MAX} value={f.why} onChange={text('why')} placeholder="Then retakes only take a minute" /></label>
        {sections.length > 0 && <label className="ag-field">Which part is it for?<select className="ag-in" disabled={fixed} value={f.section_id} onChange={text('section_id')}><option value="">The whole project</option>{sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      </>}
      {kind === 'help' && <>
        <label className="ag-field">What are you stuck on?<input className="ag-in" data-autofocus={!fixed || undefined} disabled={fixed} autoComplete="off" maxLength={200} value={f.title} onChange={text('title')} placeholder="How do we lay out the references?" /></label>
        <label className="ag-field">Which task is it?<select className="ag-in" disabled={fixed} value={f.task_id} onChange={text('task_id')}><option value="">No particular task</option>{open.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
        <div className="ag-field" role="group" aria-label="Who do you want to ask?">Who do you want to ask?
          <div className="ask-who">
            {[{ user_id: null, bg: '#fff' }, ...others].map(p => (
              <button key={p.user_id || 'all'} type="button" disabled={fixed} title={p.full_name} aria-pressed={f.to_user === p.user_id} onClick={() => set({ to_user: p.user_id })}>
                <span className="ag-face" aria-hidden="true" style={{ background: p.bg }}>{p.user_id ? initialOf(p.full_name) : 'All'}</span><span className="n">{p.user_id ? firstName(p.full_name) || 'A teammate' : 'Everyone'}</span>
              </button>
            ))}
          </div>
        </div>
      </>}
    </PictureForm>
  )
}
