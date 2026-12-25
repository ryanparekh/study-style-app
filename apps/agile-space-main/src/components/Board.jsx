import { useState } from 'react'
import { COLS, COL_LABEL, COL_LINK, byPosition, matches } from './board.js'
import { OpenArrow } from './icons.jsx'
import { dayLabel, daysLate, lateText } from '../lib/dates.js'

// Four columns. Cards can be dragged between columns; every move also works from the task panel.
// (Stage 4 adds touch dragging and ordering within a column.)
export default function Board({ tasks, sections, namer, q, litId, landId, openId, onOpen, onMove, onLink }) {
  const [drag, setDrag] = useState(null)
  const [over, setOver] = useState(null)
  const sectionName = id => sections.find(s => s.id === id)?.name || ''

  return (
    <div className="ag-cols ag-l">
      {COLS.map(col => {
        const all = tasks.filter(t => t.col === col).sort(byPosition)
        const cards = all.filter(t => matches(q, t.title, namer.first(t.owner_id), sectionName(t.section_id)))
        const link = COL_LINK[col]
        return (
          <section key={col} aria-label={COL_LABEL[col]} className={'ag-col' + (over === col ? ' over' : '')}
            onDragOver={e => { if (!drag) return; e.preventDefault(); if (over !== col) setOver(col) }}
            onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null) }}
            onDrop={e => { e.preventDefault(); const id = drag; setDrag(null); setOver(null); if (id) onMove(id, col) }}>
            <h2 className="ag-col-h">{COL_LABEL[col]}<span className="n">{all.length}</span></h2>
            <button type="button" className={`ag-link ag-btn tint-${link.tint}`} onClick={() => onLink(link.slot)}>{link.label}<OpenArrow /></button>
            <div className="ag-scroll">
              {cards.map(t => {
                const late = daysLate(t)
                const checked = col === 'review' || col === 'done'
                const lit = drag === t.id || openId === t.id || litId === t.id
                return (
                  <article key={t.id} className={'ag-card' + (lit ? ' lit' : '') + (landId === t.id ? ' ag-land' : '')} draggable="true"
                    onDragStart={e => { e.dataTransfer.setData('text/plain', t.id); e.dataTransfer.effectAllowed = 'move'; setDrag(t.id) }}
                    onDragEnd={() => { setDrag(null); setOver(null) }}>
                    <button type="button" className="ag-card-btn" onClick={() => onOpen(t.id)}>
                      <span><span className="ag-card-t">{t.title}</span>{sectionName(t.section_id) && <span className="ag-card-tag">{sectionName(t.section_id)}</span>}</span>
                      <span className="ag-card-meta">
                        <span>Who</span><b>{namer.short(t.owner_id)}</b>
                        <span>{col === 'done' ? 'Checked by' : col === 'review' ? 'Checking' : 'Due'}</span>
                        {checked
                          ? <b>{t.checker_id ? namer.short(t.checker_id) : 'Anyone'}</b>
                          : <b className={late ? 'late' : ''}>{late ? lateText(late) : t.due_on ? dayLabel(t.due_on) : 'Not set'}</b>}
                      </span>
                    </button>
                  </article>
                )
              })}
              {cards.length === 0 && <p className="ag-empty">{q.trim() ? 'No matches' : 'Drop a card here'}</p>}
            </div>
          </section>
        )
      })}
    </div>
  )
}
