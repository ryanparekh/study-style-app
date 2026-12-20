import { lazy, Suspense, useEffect, useState } from 'react'
import { supabase, configured } from './supabase.js'
import logo from './assets/logo.svg'
// The dashboard (and its stylesheet) loads only once someone is signed in.
const Dashboard = lazy(() => import('./Dashboard.jsx'))

// Sign-in lives in the shared StudyStyle sign-in page, not in this app.
// Signed-out visitors are sent there and come straight back after signing in.
// Override with VITE_STUDYSTYLE_SIGNIN_URL (e.g. a full address in dev).
const SIGNIN_URL = import.meta.env.VITE_STUDYSTYLE_SIGNIN_URL || '/signin/'

// While this is false, nobody needs to sign in: the dashboard opens straight away
// with sample data (nothing is saved). Set it back to true to bring sign-in back.
const REQUIRE_SIGNIN = false

function signInAddress() {
  const back = window.location.pathname + window.location.search + window.location.hash
  return `${SIGNIN_URL}?next=${encodeURIComponent(back)}`
}

export default function App() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!configured) { setReady(true); return }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
      if (!data.session && REQUIRE_SIGNIN) window.location.replace(signInAddress())
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      // Signed out here or in another StudyStyle tab: go back to the sign-in page.
      if (event === 'SIGNED_OUT' && REQUIRE_SIGNIN) window.location.replace(SIGNIN_URL)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!configured && REQUIRE_SIGNIN) {
    return (
      <Shell>
        <h1>Setup needed</h1>
        <p className="muted">
          Add SUPABASE_URL and SUPABASE_ANON_KEY to <code>apps/interncrawl-main/.env.local</code>, then restart the dev server.
        </p>
      </Shell>
    )
  }
  if (REQUIRE_SIGNIN && (!ready || !session)) return <Shell><p className="muted">Loading…</p></Shell>
  return <Suspense fallback={<Shell><p className="muted">Loading…</p></Shell>}><Dashboard session={REQUIRE_SIGNIN ? session : null} /></Suspense>
}

function Shell({ children }) {
  return (
    <main className="shell">
      <div className="brand"><img src={logo} alt="" width="32" height="32" />InternCrawl</div>
      <div className="card">{children}</div>
    </main>
  )
}
