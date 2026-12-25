import { useCallback, useEffect, useState } from 'react'
import Screen from './Screen.jsx'
import { dayLabel } from '../lib/dates.js'

const PROBLEM = {
  expired: ['This invite has run out', 'Invite links last 14 days. Ask whoever sent it for a new one.'],
  cancelled: ['This invite was turned off', 'Ask someone in the group for a new link.'],
  full: ['This group is full', 'A group can have up to 10 people. If you should be in it, ask the project’s owner.'],
  unknown: ['We can’t find that invite', 'Check you copied the whole link, or ask for a new one.'],
}

// Opening an invite link: who invited you and to what, then Join.
export default function JoinInvite({ api, code, onOpen, onLeave }) {
  const [info, setInfo] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const look = useCallback(async () => {
    setErr('')
    try {
      const found = await api.inviteInfo(code)
      if (found.status === 'member') onOpen(found.group_id); else setInfo(found)
    } catch { setErr('We couldn’t check your invite. Check your connection and try again.') }
  }, [api, code, onOpen])
  useEffect(() => { look() }, [look])

  async function join() {
    setBusy(true); setErr('')
    try {
      const r = await api.join(code)
      if (r.group_id) onOpen(r.group_id, r.status === 'joined'); else setInfo(r)
    } catch { setErr('That didn’t work. Check your connection and try again.') }
    setBusy(false)
  }

  if (!info) return <Screen title={err ? 'Something went wrong' : 'Opening your invite…'}>{err && <><p role="alert">{err}</p><div className="ag-form-foot"><button type="button" className="ag-textlink" onClick={onLeave}>Not now</button><button type="button" className="ag-cta" onClick={look}>Try again</button></div></>}</Screen>

  if (info.status !== 'ok') {
    const [title, text] = PROBLEM[info.status] || PROBLEM.unknown
    return <Screen title={title}><p>{text}</p><div className="ag-form-foot end"><button type="button" className="ag-cta" onClick={onLeave}>Go to my projects</button></div></Screen>
  }
  return (
    <Screen title={`Join ${info.group_name}?`}>
      <p>{info.invited_by || 'Someone'} invited you to this group project.</p>
      <div className="ag-facts">
        {info.module && <div className="ag-row"><span>Module</span><b>{info.module}</b></div>}
        {info.due_on && <div className="ag-row"><span>Due</span><b>{dayLabel(info.due_on)}</b></div>}
        <div className="ag-row"><span>In the group</span><b>{info.people === 1 ? '1 person' : `${info.people} people`}</b></div>
      </div>
      <p className="ag-small">People in the group will see your name, but not your email.</p>
      {err && <p className="ag-err" role="alert">{err}</p>}
      <div className="ag-form-foot">
        <button type="button" className="ag-textlink" onClick={onLeave}>Not now</button>
        <button type="button" className="ag-cta" disabled={busy} onClick={join}>{busy ? 'Joining…' : 'Join'}</button>
      </div>
    </Screen>
  )
}
