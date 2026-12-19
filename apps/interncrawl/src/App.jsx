import { useEffect, useState } from 'react'
import { supabase, configured } from './supabase.js'
import logo from './assets/logo.svg'

// Sign-in lives in the shared StudyStyle sign-in page, not in this app.
// Signed-out visitors are sent there and come straight back after signing in.
// Override with VITE_STUDYSTYLE_SIGNIN_URL (e.g. a full address in dev).
const SIGNIN_URL = import.meta.env.VITE_STUDYSTYLE_SIGNIN_URL || '/signin/'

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
      if (!data.session) window.location.replace(signInAddress())
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      // Signed out here or in another StudyStyle tab: go back to the sign-in page.
      if (event === 'SIGNED_OUT') window.location.replace(SIGNIN_URL)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!configured) {
    return (
      <Shell>
        <h1>Setup needed</h1>
        <p className="muted">
          Add SUPABASE_URL and SUPABASE_ANON_KEY to <code>apps/interncrawl/.env.local</code>, then restart the dev server.
        </p>
      </Shell>
    )
  }
  if (!ready || !session) return <Shell><p className="muted">Loading…</p></Shell>
  return <SignedIn session={session} />
}

function Shell({ children }) {
  return (
    <main className="shell">
      <div className="brand"><img src={logo} alt="" width="32" height="32" />InternCrawl</div>
      <div className="card">{children}</div>
    </main>
  )
}

// Placeholder: the real tracker comes later.
function SignedIn({ session }) {
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    supabase.from('profiles').select('is_admin, full_name').eq('id', session.user.id).single()
      .then(({ data, error }) => { if (error) setLoadError(error.message); else setProfile(data) })
  }, [session.user.id])

  return (
    <Shell>
      <h1>You're signed in</h1>
      <p>Signed in as <strong>{profile?.full_name || session.user.email}</strong>{profile?.is_admin && <span className="badge">admin</span>}</p>
      {loadError && <p className="error">Could not load your profile: {loadError}</p>}
      <p className="muted">The tracker and watchlist screens are coming next.</p>
      <div className="links">
        <a className="link" href={SIGNIN_URL}>All StudyStyle apps</a>
        <button type="button" className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    </Shell>
  )
}
