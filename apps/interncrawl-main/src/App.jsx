import { lazy, Suspense, useEffect, useState } from 'react'
import { supabase, configured } from './supabase.js'
import logo from './assets/logo.svg'
// The dashboard (and its stylesheet) loads only once someone is signed in.
const Dashboard = lazy(() => import('./Dashboard.jsx'))

// Sign-in lives in the shared StudyStyle sign-in page, not in this app.
// Signed-out visitors are sent there and come straight back after signing in.
// Override with VITE_STUDYSTYLE_SIGNIN_URL (e.g. a full address in dev).

// Real data is only readable by signed-in students, so sign-in is required. For design
// work on this computer only, adding ?mock to the address skips sign-in and shows the
// cleaned sheet as sample data (nothing is read from or saved to Supabase). The
// ?mock shortcut does not exist in the production build.
const MOCK = import.meta.env.DEV && new URLSearchParams(window.location.search).has('mock')
const REQUIRE_SIGNIN = !MOCK

export default function App() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [recovering, setRecovering] = useState(false) // arrived from a password-reset email
  // 'checking' | 'needed' | 'done': has this student told us their year and what they want?
  const [about, setAbout] = useState('checking')
  const userId = session?.user?.id

  useEffect(() => {
    if (!configured) { setReady(true); return }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  // Students who signed in with Google skip the create-account form, so on first sign-in
  // we ask the same questions once. "Skip for now" is remembered on this browser only.
  useEffect(() => {
    if (!REQUIRE_SIGNIN || !userId) return
    if (localStorage.getItem('ic-skip-about-' + userId)) { setAbout('done'); return }
    let live = true
    setAbout('checking')
    supabase.from('profiles').select('year_of_study').eq('id', userId).maybeSingle()
      .then(({ data }) => { if (live) setAbout(data && !data.year_of_study ? 'needed' : 'done') })
    return () => { live = false }
  }, [userId])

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
  if (REQUIRE_SIGNIN && recovering && session) return <Shell><NewPassword onDone={() => setRecovering(false)} /></Shell>
  if (REQUIRE_SIGNIN && !session) return <Shell><AuthForms /></Shell>
  if (REQUIRE_SIGNIN && about === 'checking') return <Shell><p className="muted">Loading…</p></Shell>
  if (REQUIRE_SIGNIN && about === 'needed') return <Shell><AboutYou session={session} onDone={() => setAbout('done')} /></Shell>
  return <Suspense fallback={<Shell><p className="muted">Loading…</p></Shell>}><Dashboard session={REQUIRE_SIGNIN ? session : null} /></Suspense>
}

// Sign-in, create-account and forgotten-password forms, all on the dashboard itself.
// Passwords are only ever sent to Supabase's own sign-in calls, never stored or logged.
const YEARS = ['First year', 'Second year', 'Penultimate year', 'Final year', 'Postgraduate', 'Other']
const WANTS = [
  ['spring_week', 'Spring weeks'], ['summer_internship', 'Summer internships'], ['off_cycle', 'Off-cycle internships'],
  ['placement', 'Placement years'], ['insight', 'Insight days'], ['graduate', 'Graduate schemes'],
]
const here = () => window.location.origin + window.location.pathname

function AuthForms() {
  const [view, setView] = useState('signin') // signin | signup | forgot
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [year, setYear] = useState('')
  const [wants, setWants] = useState(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const go = v => { setView(v); setError(''); setNotice('') }
  const flip = k => setWants(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n })

  async function signIn(e) {
    e.preventDefault(); setBusy(true); setError('')
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (err) { setError(err.status === 400 ? 'That email and password do not match.' : 'Could not sign in. Please try again.'); setBusy(false) }
    // On success the session listener swaps this form for the dashboard.
  }
  async function signUp(e) {
    e.preventDefault(); setError('')
    if (password.length < 8) { setError('Choose a password with at least 8 characters.'); return }
    setBusy(true)
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(), password,
      options: { emailRedirectTo: here(), data: { full_name: name.trim(), year_of_study: year, target_roles: [...wants] } },
    })
    setBusy(false)
    if (err) { setError(err.message?.toLowerCase().includes('registered') ? 'There is already an account with that email. Try signing in.' : 'Could not create the account. Please try again.'); return }
    // With email confirmation on there is no session yet: ask them to check their inbox.
    if (!data.session) setNotice('Account created. Check your email and click the link to confirm, then sign in.')
  }
  async function forgot(e) {
    e.preventDefault(); setBusy(true); setError('')
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: here() })
    setBusy(false)
    // Same message whether or not the email has an account, so nobody can probe for accounts.
    setNotice('If there is an account for that email, we have sent a link to reset the password.')
  }
  async function google() {
    setBusy(true); setError('')
    // Sends the student to Google, then back to this page. Needs Google switched on in Supabase.
    const { error: err } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: here() } })
    if (err) { setError('Google sign-in is not switched on yet.'); setBusy(false) }
  }
  const bad = error ? 'invalid' : ''

  if (view === 'signup') return (
    <>
      <h1>Create your account</h1>
      <form onSubmit={signUp}>
        <label>Full name<input type="text" autoComplete="name" required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Year of study
          <select required value={year} onChange={e => setYear(e.target.value)}>
            <option value="" disabled>Choose one</option>
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <fieldset className="wants">
          <legend>What are you looking for? <span className="muted">(pick any)</span></legend>
          {WANTS.map(([k, label]) => (
            <label key={k} className="want"><input type="checkbox" checked={wants.has(k)} onChange={() => flip(k)} />{label}</label>
          ))}
        </fieldset>
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className={bad} /></label>
        <label>Password<input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} className={bad} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <button type="submit" disabled={busy || !name.trim() || !year || !email || !password}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
      <div className="links"><button type="button" className="link" onClick={() => go('signin')}>Already have an account? Sign in</button></div>
    </>
  )

  if (view === 'forgot') return (
    <>
      <h1>Forgotten password</h1>
      <form onSubmit={forgot}>
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        {notice && <p className="notice" role="status">{notice}</p>}
        <button type="submit" disabled={busy || !email}>{busy ? 'Sending…' : 'Send reset link'}</button>
      </form>
      <div className="links"><button type="button" className="link" onClick={() => go('signin')}>Back to sign in</button></div>
    </>
  )

  return (
    <>
      <h1>Sign in</h1>
      <button type="button" className="alt" disabled={busy} onClick={google}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.4 0 20.1 0 24s.9 7.6 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>
        Continue with Google
      </button>
      <p className="or muted">or</p>
      <form onSubmit={signIn}>
        <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className={bad} /></label>
        <div className="pw">
          <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} className={bad} /></label>
          <button type="button" className="link forgot" onClick={() => go('forgot')}>Forgotten password?</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <button type="submit" disabled={busy || !email || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <div className="links"><button type="button" className="link" onClick={() => go('signup')}>Create an account</button></div>
    </>
  )
}

// One-off "tell us about yourself" step, shown to students who have no year of study saved
// (mainly first-time Google sign-ins). Saved to their own profile row only.
function AboutYou({ session, onDone }) {
  const meta = session.user.user_metadata || {}
  const [name, setName] = useState(meta.full_name || meta.name || '')
  const [year, setYear] = useState('')
  const [wants, setWants] = useState(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const flip = k => setWants(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n })
  async function save(e) {
    e.preventDefault(); setBusy(true); setError('')
    const { error: err } = await supabase.from('profiles')
      .update({ full_name: name.trim().slice(0, 100) || null, year_of_study: year, target_roles: [...wants] })
      .eq('id', session.user.id)
    if (err) { setError('Could not save that. Please try again.'); setBusy(false) } else onDone()
  }
  function skip() { localStorage.setItem('ic-skip-about-' + session.user.id, '1'); onDone() }
  return (
    <>
      <h1>A little about you</h1>
      <p className="muted">This helps us tailor the dashboard to you.</p>
      <form onSubmit={save}>
        <label>Full name<input type="text" autoComplete="name" required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Year of study
          <select required value={year} onChange={e => setYear(e.target.value)}>
            <option value="" disabled>Choose one</option>
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <fieldset className="wants">
          <legend>What are you looking for? <span className="muted">(pick any)</span></legend>
          {WANTS.map(([k, label]) => (
            <label key={k} className="want"><input type="checkbox" checked={wants.has(k)} onChange={() => flip(k)} />{label}</label>
          ))}
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy || !name.trim() || !year}>{busy ? 'Saving…' : 'Continue'}</button>
      </form>
      <div className="links"><button type="button" className="link" onClick={skip}>Skip for now</button></div>
    </>
  )
}

// Shown after someone clicks the link in a password-reset email.
function NewPassword({ onDone }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    if (password.length < 8) { setError('Choose a password with at least 8 characters.'); return }
    setBusy(true); setError('')
    const { error: err } = await supabase.auth.updateUser({ password })
    if (err) { setError('Could not save the new password. Ask for a new reset link.'); setBusy(false) } else onDone()
  }
  return (
    <>
      <h1>Choose a new password</h1>
      <form onSubmit={submit}>
        <label>New password<input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} className={error ? 'invalid' : ''} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy || !password}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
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
