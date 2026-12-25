import { lazy, Suspense, useEffect, useState } from 'react'
import { supabase, configured } from './lib/supabase.js'
import { signInUrl } from './lib/signin.js'

// ?mock shows the design's sample project without signing in. It exists only on the dev
// server: in the production build import.meta.env.DEV is false, so this code and the sample
// data are left out entirely.
const MOCK = import.meta.env.DEV && new URLSearchParams(window.location.search).has('mock')
const MockRoot = import.meta.env.DEV ? lazy(() => import('./lib/mock/MockRoot.jsx')) : null

export default function App() {
  if (MOCK) return <Suspense fallback={<Message title="Loading…" />}><MockRoot /></Suspense>
  return <Live />
}

function Live() {
  const [session, setSession] = useState(undefined) // undefined = still checking

  useEffect(() => {
    if (!configured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const signedOut = configured && session === null
  useEffect(() => { if (signedOut) window.location.replace(signInUrl()) }, [signedOut])

  if (!configured) {
    return <Message title="Setup needed">Add SUPABASE_URL and SUPABASE_ANON_KEY to <code>apps/agile-space-main/.env.local</code>, then restart the dev server.</Message>
  }
  if (session === undefined || signedOut) return <Message title="Loading…" />
  // Stage 3 replaces this with "Start a group project" and the project list.
  return <Message title="You’re signed in">Agile Space isn’t connected to its database yet.</Message>
}

export function Message({ title, children }) {
  return (
    <main className="ag-msg">
      <div className="ag-msg-card"><h1>{title}</h1>{children && <p>{children}</p>}</div>
    </main>
  )
}
