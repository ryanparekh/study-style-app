import { useCallback, useEffect, useState } from 'react'
import Screen from './Screen.jsx'
import StartProject from './StartProject.jsx'
import JoinInvite from './JoinInvite.jsx'
import Workspace from './Workspace.jsx'
import { forgetInvite, lastProject, rememberProject, rememberedInvite, useAddress } from '../lib/address.js'

// Decides what a signed-in student sees: an invite, "Start a group project", or one of their projects.
// `api` is the database (lib/db.js) or the ?mock stand-in; api.useProject loads one project.
export default function Home({ api, me, onSignOut, start }) {
  const [address, go] = useAddress()
  const [groups, setGroups] = useState(null)
  const [failed, setFailed] = useState(false)
  const [welcome, setWelcome] = useState(null) // what to do once the next project opens: 'invite' or 'joined'

  const refresh = useCallback(async () => {
    try { const list = await api.listGroups(); setGroups(list); setFailed(false); return list } catch { setFailed(true); return null }
  }, [api])
  useEffect(() => { refresh() }, [refresh])

  // Picks up an invite opened before signing up (see lib/address.js).
  useEffect(() => { const code = !address.invite && rememberedInvite(); if (code) go({ invite: code }, { replace: true }) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const open = useCallback((id, opts) => { rememberProject(id); go({ project: id }, opts) }, [go])
  const joined = useCallback(async (id, isNew) => { forgetInvite(); await refresh(); if (isNew) setWelcome('joined'); open(id, { replace: true }) }, [open, refresh])
  const leaveInvite = useCallback(() => { forgetInvite(); go({}, { replace: true }) }, [go])
  async function create(fields) {
    const id = await api.createGroup(fields)
    await refresh()
    setWelcome('invite'); open(id)
  }
  // The open project was left, deleted, or its name changed.
  const changed = useCallback(async gone => { await refresh(); if (gone) go({}, { replace: true }) }, [go, refresh])

  if (address.invite) return <JoinInvite key={address.invite} api={api} code={address.invite} onOpen={joined} onLeave={leaveInvite} />
  if (!groups) {
    return failed
      ? <Screen title="We can’t reach your projects"><p>Check your connection and try again.</p><div className="ag-form-foot end"><button type="button" className="ag-cta" onClick={refresh}>Try again</button></div></Screen>
      : <Screen title="Loading…" />
  }
  if (address.project && !groups.some(g => g.id === address.project)) {
    return <Screen title="You can’t open this project"><p>It may have been deleted, or you may not be in the group. If you should be, ask for an invite link.</p>
      <div className="ag-form-foot end"><button type="button" className="ag-cta" onClick={() => go({}, { replace: true })}>Go to my projects</button></div></Screen>
  }
  if (!groups.length) {
    return <Screen title="Start a group project"><p className="ag-lede">One place for your group’s tasks, meetings, notes and files.</p>
      <StartProject onCreate={create} onInvite={code => go({ invite: code })} />
      <button type="button" className="ag-textlink ag-signout" onClick={onSignOut}>Sign out</button></Screen>
  }
  const last = lastProject()
  const id = address.project || (groups.some(g => g.id === last) ? last : groups[groups.length - 1].id)
  return <Project key={id} id={id} address={address} go={go} api={api} me={me} groups={groups} welcome={welcome} onWelcomed={() => setWelcome(null)} start={start}
    onOpen={open} onCreate={create} onInvite={code => go({ invite: code })} onChanged={changed} onSignOut={onSignOut} />
}

function Project({ id, api, me, onChanged, ...rest }) {
  const { data, status, actions, sync, reload } = api.useProject(id, me)
  useEffect(() => { if (status === 'gone') onChanged(true) }, [status, onChanged]) // removed while it was open
  if (status === 'failed') return <Screen title="We can’t open your project"><p>Check your connection and try again.</p><div className="ag-form-foot end"><button type="button" className="ag-cta" onClick={reload}>Try again</button></div></Screen>
  if (!data) return <Screen title="Loading…" />
  return <Workspace data={data} actions={actions} sync={sync} api={api} onChanged={onChanged} {...rest} />
}
