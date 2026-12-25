// The Assignment brief once its sections are in: a block for each, bigger if it's worth more, filling up as its tasks get done.
import { useEffect, useState } from 'react'
import { Close, PictureForm } from '../meeting/parts.jsx'
import { Check, OpenArrow, Pencil, Plus } from '../icons.jsx'
import { COL_LABEL } from '../board.js'
import { firstName, initialOf } from '../../lib/people.js'
import { daysLate, lateText } from '../../lib/dates.js'
import { covered, marksMap, marksText, nextUp, progress } from '../../lib/handin.js'
import brief from './brief.svg'
import './shelf.css'
import './board-buttons.css'

const phone = window.matchMedia('(max-width: 600px)')
function usePhone() {
  const [is, setIs] = useState(phone.matches)
  useEffect(() => { const on = () => setIs(phone.matches); phone.addEventListener('change', on); return () => phone.removeEventListener('change', on) }, [])
  return is
}
const Face = ({ who }) => <span className="ag-face" style={{ background: who?.bg || '#eaeef2', color: who?.fg || '#4b5763' }} aria-hidden="true">{who ? initialOf(who.full_name) : '?'}</span>

// start: the section to open first, if they came from the checklist. people: everyone, you last.
export default function MarksMap({ sections, tasks, people, namer, file, start, onOpenFile, onAddFile, onMarks, onTask, onAddTask, onEveryone, onPerson, onClose }) {
  const [picked, setPicked] = useState(start || null)
  const [text, setText] = useState('')
  const [choosing, setChoosing] = useState(false) // picking who is on this section
  const small = usePhone()
  const next = nextUp(sections, tasks)
  const sel = sections.find(s => s.id === picked) || sections.find(s => s.id === next.id) || sections[0]
  const who = id => people.find(p => p.user_id === id)
  const choose = id => { setPicked(id); setText(''); setChoosing(false) }

  async function add(e) {
    e.preventDefault()
    const title = text.trim()
    if (!title) return
    setPicked(sel.id); setText('') // stay on this block, even if the card now points somewhere else
    if (!await onAddTask(title, sel.id)) setText(title)
  }

  const mine = tasks.filter(t => t.section_id === sel.id)
  const { all, owners } = progress(sel, tasks)
  const name = p => (p === people.at(-1) ? 'You' : firstName(p.full_name) || 'A teammate')
  const about = [sel.marks != null && marksText(sel.marks), all ? 'The whole group shares this one' : !mine.length && 'Add the first task to get it going'].filter(Boolean).join('. ')
  const detail = (
    <section className="mm-sel" aria-label={sel.name}>
      <div className="mm-selh">
        <div><h3>{sel.name}</h3>{about && <p>{about}{about.includes('. ') || sel.marks == null ? '.' : ''}</p>}</div>
        <button type="button" className="ag-act ag-btn" aria-pressed={all} onClick={() => { setPicked(sel.id); onEveryone(sel, !all) }}>Everyone’s on this</button>
      </div>
      {!all && <div className="mm-people" role="group" aria-label={`People on ${sel.name}`}>
        {choosing ? <>
          {people.map((p, i) => {
            const has = mine.some(t => t.owner_id === p.user_id), on = has || !!sel.people?.includes(p.user_id)
            return <button key={p.user_id} type="button" className="mm-person" autoFocus={i === 0} aria-pressed={on} aria-disabled={has || undefined} title={has ? 'Has a task here' : undefined} onClick={() => { if (!has) { setPicked(sel.id); onPerson(sel, p.user_id, !on) } }}><Face who={p} />{name(p)}{on && <Check size={13} width={3.4} />}</button>
          })}
          <button type="button" className="ag-act ag-btn mm-done" onClick={() => setChoosing(false)}>Done</button>
        </> : <>
          {owners.map(who).filter(Boolean).map(p => <span key={p.user_id} className="mm-person"><Face who={p} />{name(p)}</span>)}
          <button type="button" className="mm-person add" onClick={() => { setPicked(sel.id); setChoosing(true) }}><Plus />Add person</button>
        </>}
      </div>}
      {mine.length > 0 && <div className="mm-tasks">{mine.map(t => {
        const late = daysLate(t)
        return <button key={t.id} type="button" className="mm-task" onClick={() => { setPicked(sel.id); onTask(t.id) }}><Face who={who(t.owner_id)} /><span className="t"><b>{t.title}</b><span className={late ? 'late' : ''}>{t.owner_id ? namer.short(t.owner_id) : 'Nobody'}, {late ? lateText(late) : COL_LABEL[t.col].toLowerCase()}</span></span></button>
      })}</div>}
      <form className="mm-add" onSubmit={add}>
        <input className="ag-in" autoComplete="off" maxLength={200} aria-label={`New task for ${sel.name}`} value={text} onChange={e => setText(e.target.value)} placeholder={mine.length ? 'Add another task' : all ? 'Add a task if there’s something extra to do' : 'What needs doing?'} />
        <button type="submit" className="ag-act ag-btn">Add task</button>
      </form>
    </section>
  )

  const top = (
    <div className="mm-top"><h2>Assignment brief</h2>
      <button type="button" className="ag-act ag-btn" onClick={file ? onOpenFile : onAddFile}>{file ? 'Open the brief' : 'Add the brief'}<OpenArrow /></button>
      <button type="button" className="ag-act ag-btn" onClick={onMarks}>Change marks<Pencil /></button>
      <Close onClick={onClose} />
    </div>
  )
  const card = <><span className="ag-item-t">{next.title}</span><span className="ag-item-p mm-next">{next.text}</span></>
  return (
    <PictureForm as="div" kind="shelf-brief mm" picture={brief} label="Assignment brief" card={card} top={top} foot={null} onClose={onClose}>
      <p className="sr-only">{next.title}. {next.text}</p>
      <div className="mm-map" role="group" aria-label="Sections, sized by marks">
        {marksMap(sections).map(({ s, x, y, w, h, share }) => {
          const p = progress(s, tasks), on = s.id === sel.id, nobody = !covered(s, tasks)
          const state = p.all ? 'Everyone' : nobody ? 'Nobody yet' : !p.count ? 'No tasks yet' : `${p.done} of ${p.count} done`
          const faces = p.all ? people : p.owners.map(who).filter(Boolean), most = p.all ? 6 : 3
          const shown = faces.length > most ? faces.slice(0, most - 1) : faces
          return [
            <div key={s.id} className="mm-cell" style={{ left: x, top: y, width: w, height: h, '--share': share }}>
              <button type="button" className={'mm-b' + (nobody ? ' none' : '')} aria-pressed={on} title={s.name} onClick={() => choose(s.id)}>
                {!p.all && <span className="mm-fill" style={{ height: p.share * 100 + '%' }} />}
                <span className="mm-in">
                  <span className="mm-n">{s.name}</span>
                  {s.marks != null && <span className="mm-m">{s.marks}<small>{Number(s.marks) === 1 ? 'mark' : 'marks'}</small></span>}
                  <span className="mm-f"><span>{state}</span>
                    <span className="mm-faces" aria-hidden="true">{shown.map(m => <Face key={m.user_id} who={m} />)}{shown.length < faces.length && <span className="ag-face mm-more">+{faces.length - shown.length}</span>}</span></span>
                </span>
              </button>
            </div>,
            small && on && <div key="detail" className="mm-under">{detail}</div>,
          ]
        })}
      </div>
      {!small && detail}
    </PictureForm>
  )
}
