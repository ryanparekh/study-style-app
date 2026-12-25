import { Fragment } from 'react'
import { COLS, COL_LABEL, COL_LINK, byPosition, matches } from './board.js'
import { useCardDrag } from './useCardDrag.js'
import { OpenArrow, Pencil } from './icons.jsx'
import { dayLabel, daysLate, lateText } from '../lib/dates.js'

function Face({ task: t, namer, section }) {
  const late = daysLate(t)
  const checked = t.col === 'review' || t.col === 'done'
  return <>
    <span><span className="ag-card-t">{t.title}</span>{section && <span className="ag-card-tag">{section}</span>}</span>
    <span className="ag-card-meta">
      <span>Who</span><b>{namer.short(t.owner_id)}</b>
      <span>{t.col === 'done' ? 'Checked by' : t.col === 'review' ? 'Checking' : 'Due'}</span>
      {checked
        ? <b>{t.checker_id ? namer.short(t.checker_id) : 'Anyone'}</b>
        : <b className={late ? 'late' : ''}>{late ? lateText(late) : t.due_on ? dayLabel(t.due_on) : 'Not set'}</b>}
    </span>
  </>
}

// Four columns. Cards drag between columns and into an order (see useCardDrag). Every move between columns also
// works from the task panel, and Alt with an arrow key moves the focused card.
export default function Board({ tasks, sections, links, namer, q, litId, landId, openId, onOpen, onPlace, onLink, onEditLink }) {
  const { root, ghost, drag, onPointerDown, wasDrag } = useCardDrag(onPlace)
  const sectionName = id => sections.find(s => s.id === id)?.name || ''
  const held = drag && tasks.find(t => t.id === drag.id)

  function onKey(e, t, cards) {
    if (!e.altKey || !e.key.startsWith('Arrow')) return
    e.preventDefault()
    const i = cards.findIndex(c => c.id === t.id)
    if (e.key === 'ArrowUp' && i > 0) onPlace(t.id, t.col, cards[i - 1].id)
    if (e.key === 'ArrowDown' && i < cards.length - 1) onPlace(t.id, t.col, cards[i + 2]?.id || null)
    const side = COLS[COLS.indexOf(t.col) + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0)]
    if (side && side !== t.col) onPlace(t.id, side, null)
  }

  return (
    <div className="ag-cols ag-l" ref={root}>
      <p id="ag-keys" className="sr-only">To move a card with the keyboard, hold Alt and press an arrow key, or open it.</p>
      {COLS.map(col => {
        const all = tasks.filter(t => t.col === col).sort(byPosition)
        const cards = all.filter(t => matches(q, t.title, namer.first(t.owner_id), sectionName(t.section_id)))
        const link = COL_LINK[col]
        const gap = drag?.col === col && <div className="ag-gap" style={{ height: drag.h }} aria-hidden="true" />
        const showing = cards.filter(t => t.id !== drag?.id)
        return (
          <section key={col} data-col={col} aria-label={COL_LABEL[col]} className={'ag-col' + (drag?.col === col ? ' over' : '')}>
            <h2 className="ag-col-h">{COL_LABEL[col]}<span className="n">{all.length}</span></h2>
            <div className={`ag-linkrow tint-${link.tint}`}>
              <button type="button" className="ag-link" onClick={() => onLink(link.slot)}>{link.label}{!links[link.slot] && <span className="sr-only">, not added yet</span>}<OpenArrow /></button>
              {links[link.slot] && <button type="button" className="ag-link-edit" aria-label={`Change ${link.label.toLowerCase()}`} title="Change" onClick={() => onEditLink(link.slot)}><Pencil /></button>}
            </div>
            <div className="ag-scroll">
              {cards.map(t => {
                const lit = openId === t.id || litId === t.id
                return (
                  <Fragment key={t.id}>
                    {gap && drag.before === t.id && gap}
                    <article data-card={t.id} className={'ag-card ag-drag' + (lit ? ' lit' : '') + (landId === t.id ? ' ag-land' : '') + (drag?.id === t.id ? ' away' : '')} onPointerDown={e => onPointerDown(e, t.id)}>
                      <button type="button" className="ag-card-btn" aria-describedby="ag-keys" onKeyDown={e => onKey(e, t, cards)} onClick={() => { if (!wasDrag()) onOpen(t.id) }}>
                        <Face task={t} namer={namer} section={sectionName(t.section_id)} />
                      </button>
                    </article>
                  </Fragment>
                )
              })}
              {gap && !drag.before && gap}
              {showing.length === 0 && !gap && <p className="ag-empty">{q.trim() ? 'No matches' : tasks.length === 0 && col === 'todo' ? 'Add your first task with + Add' : 'Drop a card here'}</p>}
            </div>
          </section>
        )
      })}
      {held && <div ref={ghost} className="ag-card lit ag-ghost" style={{ width: drag.w }} aria-hidden="true"><div className="ag-card-btn"><Face task={held} namer={namer} section={sectionName(held.section_id)} /></div></div>}
    </div>
  )
}
