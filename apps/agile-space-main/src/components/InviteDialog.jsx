import { useEffect, useRef, useState } from 'react'
import Dialog from './Dialog.jsx'
import { Cross } from './icons.jsx'
import { inviteLink } from '../lib/address.js'
import { dayLabel } from '../lib/dates.js'

const MAX = 10

// A link to send to the group. Any member can copy it; only the owner can turn it off.
export default function InviteDialog({ api, group, count, isOwner, onClose, say }) {
  const full = count >= MAX
  const [invite, setInvite] = useState(undefined) // undefined = loading, null = none
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const field = useRef(null)
  const started = useRef(false)

  async function attempt(fn) {
    setBusy(true); setErr('')
    try { await fn() } catch { setErr('That didn’t work. Check your connection and try again.') }
    setBusy(false)
  }
  const make = () => attempt(async () => setInvite(await api.createInvite(group.id)))
  useEffect(() => {
    if (full || started.current) return
    started.current = true
    attempt(async () => setInvite(await api.currentInvite(group.id) || await api.createInvite(group.id)))
  })

  async function copy() {
    try { await navigator.clipboard.writeText(inviteLink(invite.code)); say('Link copied. Send it to your group') }
    catch { field.current.focus(); field.current.select(); setErr('Press copy on your keyboard to copy the link.') }
  }
  const turnOff = () => attempt(async () => { await api.cancelInvites(group.id); setInvite(null) })

  return (
    <Dialog label="Invite someone" onClose={onClose}>
      <div className="ag-dlg-top"><h2>Invite someone</h2><button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button></div>
      {full ? <p className="ag-dlg-text">Your group is full. A group can have up to {MAX} people.</p>
        : invite ? <>
          <p className="ag-dlg-text">Send this link to your group. Anyone who has it can join {group.name} until {dayLabel(invite.expires_at.slice(0, 10))}.</p>
          <div className="ag-copy">
            <input ref={field} className="ag-in" readOnly value={inviteLink(invite.code)} aria-label="Invite link" onFocus={e => e.target.select()} />
            <button type="button" className="ag-cta" onClick={copy}>Copy link</button>
          </div>
        </> : <p className="ag-dlg-text">{invite === undefined ? (err ? '' : 'Making your link…') : 'The link is turned off. Anyone who tries it will be told to ask for a new one.'}</p>}
      <div className="ag-dlg-foot">
        <span className="ag-err" role="alert">{err}</span>
        {!full && invite && isOwner && <button type="button" className="ag-textlink" disabled={busy} onClick={turnOff}>Turn off this link</button>}
        {!full && !invite && (invite === null || err) && <button type="button" className="ag-cta" disabled={busy} onClick={make}>Make a new link</button>}
      </div>
    </Dialog>
  )
}
