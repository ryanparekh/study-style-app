import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { supabase, configured } from './lib/supabase.js'
import { HOME, signInUrl } from './lib/signin.js'
import { rememberInvite } from './lib/address.js'
import * as db from './lib/db.js'
import { useProject } from './lib/useProject.js'
import Home from './components/Home.jsx'
import Screen from './components/Screen.jsx'

// ?mock shows the design's sample project without signing in. It exists only on the dev
// server: in the production build import.meta.env.DEV is false, so this code and the sample
// data are left out entirely.
const MOCK = import.meta.env.DEV && new URLSearchParams(window.location.search).has('mock')
const MockRoot = import.meta.env.DEV ? lazy(() => import('./lib/mock/MockRoot.jsx')) : null
const api = { ...db, useProject }

export default function App() {
  if (MOCK) return <Suspense fallback={<Screen title="Loading…" />}><MockRoot /></Suspense>
  return <Live />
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
  useEffect(() => {
    if (!signedOut || leaving.current) return
    rememberInvite(new URLSearchParams(window.location.search).get('invite'))
    window.location.replace(signInUrl())
  }, [signedOut])

  async function signOut() {
    leaving.current = true
    await supabase.auth.signOut()
    window.location.replace(HOME)
  }

  if (!configured) return <Screen title="Setup needed"><p>Add SUPABASE_URL and SUPABASE_ANON_KEY to <code>apps/agile-space-main/.env.local</code>, then restart the dev server.</p></Screen>
  if (!session) return <Screen title="Loading…" />
  return <Home key={session.user.id} api={api} me={session.user.id} onSignOut={signOut} />
}
