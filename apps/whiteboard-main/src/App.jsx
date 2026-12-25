import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { supabase, configured } from './lib/supabase.js'
import { HOME, signInUrl } from './lib/signin.js'
import { useAddress } from './lib/address.js'
import * as db from './lib/db.js'
import { SMALL, tell } from './lib/small.js'
import Screen from './components/Screen.jsx'
import MyBoards from './components/MyBoards.jsx'

// ?mock shows sample boards without signing in. Dev server only: in the production build
// import.meta.env.DEV is false, so this code is left out.
const MOCK = import.meta.env.DEV && new URLSearchParams(window.location.search).has('mock')
const MockRoot = import.meta.env.DEV ? lazy(() => import('./lib/mock/MockRoot.jsx')) : null
// The drawing library is large, so it loads only when a board is opened.
const Editor = lazy(() => import('./components/Editor.jsx'))

export default function App() {
  if (MOCK) return <Suspense fallback={<Screen title="Loading…" />}><MockRoot Boards={Boards} /></Suspense>
  return <Live />
}

export function Boards({ api, me, onSignOut }) {
  const [address, go] = useAddress()
  const [notice, setNotice] = useState('')
  const onMoved = useCallback((id, name) => {
    if (SMALL) { tell('moved', { board: id, name }); return } // the note shows the copy
    setNotice(`Someone else changed this board, so your drawing is kept as “${name}”`)
    go(id, { replace: true })
  }, [go])
  if (!address.board) return <MyBoards api={api} me={me} onOpen={go} onSignOut={onSignOut} />
  return (
    <Suspense fallback={<Screen title="Opening your board…" />}>
      <Editor key={address.board} id={address.board} api={api} me={me} back={address.back} tab={address.tab} notice={notice} onNoticed={() => setNotice('')} onMoved={onMoved} onHome={() => go(null)} />
    </Suspense>
  )
}

function Live() {
  const [session, setSession] = useState(undefined) // undefined = still checking
  const leaving = useRef(false)
  useEffect(() => {
    if (!configured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])
  const signedOut = configured && session === null
  useEffect(() => { if (signedOut && !leaving.current && !SMALL) window.location.replace(signInUrl()) }, [signedOut])
  async function signOut() { leaving.current = true; await supabase.auth.signOut(); window.location.replace(HOME) }

  if (!configured) return <Screen title="Setup needed"><p>Add SUPABASE_URL and SUPABASE_ANON_KEY to <code>apps/whiteboard-main/.env.local</code>, then restart the dev server.</p></Screen>
  if (!session) return <Screen title={SMALL && signedOut ? 'Sign in again to draw' : 'Loading…'} />
  return <Boards key={session.user.id} api={db} me={session.user.id} onSignOut={signOut} />
}
