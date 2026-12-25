// A meeting, opened to look at: when, where, and who's coming. Edit is only for whoever set it up and the project's owner.
import { KINDS, read } from './MeetingForm.jsx'
import { Close, PictureForm } from './parts.jsx'
import { Act } from '../acts.jsx'
import { OpenArrow } from '../icons.jsx'
import { initialOf } from '../../lib/people.js'
import { clockLabel, dayLabel, todayISO } from '../../lib/dates.js'
import { siteOf, webLink } from '../../lib/links.js'
import '../ask/ask.css'

export const hasGone = m => m.date < todayISO()
// The address to join at, if the place is a link.
export const joinLink = m => (m.place && read(m.place)[0] === 'online' && /[./]/.test(m.place) ? webLink(m.place.replace(/^online: /i, '')) : null)
export const placeText = m => { const url = joinLink(m); return url ? siteOf(url) : m.place }
export const whenText = m => [dayLabel(m.date), clockLabel(m.time)].filter(Boolean).join(', ')

export default function MeetingView({ meeting: m, people, me, namer, onReply, onEdit, onClose }) {
  const kind = read(m.place || '')[0], K = KINDS[kind], url = joinLink(m), gone = hasGone(m), mine = m.replies?.[me]
  const who = answer => people.filter(p => (m.replies?.[p.user_id] || null) === answer)
  const groups = [[gone ? 'Said yes' : 'Going', who('yes')], [gone ? 'Said no' : 'Can’t make it', who('no')], [gone ? 'Didn’t answer' : 'No answer yet', who(null)]]
  return (
    <PictureForm as="div" kind={kind} name={K.name} picture={K.picture} label={m.title} onClose={onClose}
      card={<><span className="ag-item-t">{m.title}</span><span className="ag-item-p">{[whenText(m), placeText(m)].filter(Boolean).join(', ')}</span></>}
      top={<div className="ag-dlg-top mv-top"><h2>{m.title}</h2>{onEdit && <button type="button" className="ask-edit" onClick={onEdit}>Edit</button>}<Close onClick={onClose} /></div>}
      foot={gone ? <p className="mv-by">This meeting has already happened.</p> : <div className="mv-acts"><Act on={mine === 'yes'} onClick={() => onReply(m, mine === 'yes' ? null : 'yes')}>I’m in</Act><Act on={mine === 'no'} onClick={() => onReply(m, mine === 'no' ? null : 'no')}>I can’t make it</Act></div>}>
      <div className="mv-when"><b>{whenText(m)}</b>{!url && <span>{m.place || 'No place yet'}</span>}
        {m.moved_from && !gone && <span>Moved from {whenText(m.moved_from)}</span>}
        <span>Set up by {m.created_by === me ? 'you' : namer.first(m.created_by)}</span></div>
      {url && !gone && <a className="ag-act ag-btn mv-join" href={url} target="_blank" rel="noopener noreferrer">Join on {siteOf(url)}<OpenArrow /></a>}
      {groups.filter(([, l]) => l.length).map(([name, l]) => (
        <div key={name} className="mv-g" role="group" aria-label={name}><h3>{name}<span>{l.length}</span></h3>
          <div className="mm-people">{l.map(p => <span key={p.user_id} className="mm-person"><span className="ag-face" aria-hidden="true" style={{ background: p.bg, color: p.fg }}>{initialOf(p.full_name)}</span>{namer.short(p.user_id)}</span>)}</div></div>
      ))}
    </PictureForm>
  )
}
