import { lazy, Suspense, useEffect, useState } from 'react'
import { supabase, configured } from './supabase.js'
import logo from './assets/logo.svg'
// The dashboard (and its stylesheet) loads only once someone is signed in.
const Dashboard = lazy(() => import('./Dashboard.jsx'))

// Sign-in lives in the shared StudyStyle sign-in page, not in this app.
// Signed-out visitors are sent there and come straight back after signing in.
// Override with VITE_STUDYSTYLE_SIGNIN_URL (e.g. a full address in dev).
const SIGNIN_URL = import.meta.env.VITE_STUDYSTYLE_SIGNIN_URL || '/signin/' // used for creating an account

// Real data is only readable by signed-in students, so sign-in is required. For design
// work on this computer only, adding ?mock to the address skips sign-in and shows the
// cleaned sheet as sample data (nothing is read from or saved to Supabase). The
// ?mock shortcut does not exist in the production build.
const MOCK = import.meta.env.DEV && new URLSearchParams(window.location.search).has('mock')
const REQUIRE_SIGNIN = !MOCK

export default function App() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!configured) { setReady(true); return }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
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
  if (REQUIRE_SIGNIN && !ready) return <Shell><p className="muted">Loading…</p></Shell>
  if (REQUIRE_SIGNIN && !session) return <Shell><SignIn /></Shell>
  return <Suspense fallback={<Shell><p className="muted">Loading…</p></Shell>}><Dashboard session={REQUIRE_SIGNIN ? session : null} /></Suspense>
}

// Sign-in form on the dashboard itself. Uses the same accounts as the rest of StudyStyle.
// The password is only ever sent to Supabase's sign-in call, never stored or logged.
function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (err) { setError(err.status === 400 ? 'That email and password do not match.' : 'Could not sign in. Please try again.'); setBusy(false) }
    // On success the session listener above swaps this form for the dashboard.
  }
  return (
    <>
      <h1>Sign in</h1>
      <form onSubmit={submit}>
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className={error ? 'invalid' : ''} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className={error ? 'invalid' : ''} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy || !email || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <div className="links"><a className="muted" href={SIGNIN_URL}>Create an account or reset password</a></div>
    </>
  )
}

function Shell({ children }) {
  return (
    <main className="shell">
      <div className="brand"><img src={logo} alt="" width="32" height="32" />InternCrawl</div>
      <div className="card">{children}</div>
    </main>
  )
}
