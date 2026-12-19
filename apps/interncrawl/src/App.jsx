import { useEffect, useRef, useState } from 'react'
import { supabase, configured } from './supabase.js'
import logo from './assets/logo.svg'

const MIN_PASSWORD = 8

export default function App() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [recovering, setRecovering] = useState(false)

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
  if (!ready) return <Shell><p className="muted">Loading…</p></Shell>
  if (session && recovering) return <NewPassword onDone={() => setRecovering(false)} />
  if (session) return <SignedIn session={session} />
  return <AuthScreen />
}

function Shell({ children }) {
  return (
    <main className="shell">
      <div className="brand"><img src={logo} alt="" width="32" height="32" />InternCrawl</div>
      <div className="card">{children}</div>
    </main>
  )
}

function AuthScreen() {
  const [mode, setMode] = useState('signin') // signin | signup | reset
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('') // '' | 'signup' | 'reset': shows the "check your email" view
  const [pwInvalid, setPwInvalid] = useState(false)
  const [shakeKey, setShakeKey] = useState(0)
  const pwRef = useRef(null)

  // Replay the shake each time a wrong password is entered.
  useEffect(() => {
    const el = pwRef.current
    if (!shakeKey || !el) return
    el.classList.remove('shake')
    void el.offsetWidth
    el.classList.add('shake')
  }, [shakeKey])

  function clearForm() { setFullName(''); setEmail(''); setPassword('') }
  function switchMode(m) { setMode(m); setError(''); setPwInvalid(false); setSent(''); clearForm() }

  async function submit(e) {
    e.preventDefault()
    setError(''); setPwInvalid(false)
    if (mode !== 'reset' && password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`)
      return
    }
    if (mode === 'signup' && !fullName.trim()) {
      setError('Please enter your full name.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) {
          setError(friendly(error))
          if ((error.message || '').toLowerCase().includes('invalid login')) {
            setPwInvalid(true)
            setShakeKey(k => k + 1)
          }
        }
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: fullName.trim() } },
        })
        if (error) setError(friendly(error))
        else if (!data.session) { clearForm(); setSent('signup') }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
        if (error) setError(friendly(error))
        else { clearForm(); setSent('reset') }
      }
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <Shell>
        <h1>Check your email</h1>
        <p className="notice" role="status">
          {sent === 'signup'
            ? "We've sent you a confirmation link. Click it, then come back and sign in."
            : 'If that email has an account, a reset link is on its way.'}
        </p>
        <div className="links">
          <button type="button" className="link" onClick={() => switchMode('signin')}>Back to sign in</button>
        </div>
      </Shell>
    )
  }

  const title = { signin: 'Sign in', signup: 'Create your account', reset: 'Reset your password' }[mode]

  return (
    <Shell>
      <h1>{title}</h1>
      <form onSubmit={submit}>
        {mode === 'signup' && (
          <label>
            Full name
            <input type="text" required maxLength={100} autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} />
          </label>
        )}
        <label>
          Email
          <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        {mode !== 'reset' && (
          <label>
            Password
            <input
              type="password" required
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              ref={pwRef} className={pwInvalid ? 'invalid' : ''} aria-invalid={pwInvalid}
              value={password} onChange={e => { setPassword(e.target.value); setPwInvalid(false) }}
            />
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {busy ? 'Please wait…' : { signin: 'Sign in', signup: 'Sign up', reset: 'Send reset link' }[mode]}
        </button>
      </form>
      <div className="links">
        {mode === 'signin' && <>
          <button type="button" className="link" onClick={() => switchMode('signup')}>Create an account</button>
          <button type="button" className="link" onClick={() => switchMode('reset')}>Forgot password?</button>
        </>}
        {mode !== 'signin' && <button type="button" className="link" onClick={() => switchMode('signin')}>Back to sign in</button>}
      </div>
    </Shell>
  )
}

function NewPassword({ onDone }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (password.length < MIN_PASSWORD) { setError(`Password must be at least ${MIN_PASSWORD} characters.`); return }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(friendly(error)); else onDone()
  }

  return (
    <Shell>
      <h1>Choose a new password</h1>
      <form onSubmit={submit}>
        <label>
          New password
          <input type="password" required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Save password'}</button>
      </form>
    </Shell>
  )
}

// Placeholder: the real tracker comes later.
function SignedIn({ session }) {
  const [profile, setProfile] = useState(null)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    supabase.from('profiles').select('is_admin, year_of_study, full_name').eq('id', session.user.id).single()
      .then(({ data, error }) => { if (error) setLoadError(error.message); else setProfile(data) })
  }, [session.user.id])

  return (
    <Shell>
      <h1>You're signed in</h1>
      <p>Signed in as <strong>{profile?.full_name || session.user.email}</strong>{profile?.is_admin && <span className="badge">admin</span>}</p>
      {loadError && <p className="error">Could not load your profile: {loadError}</p>}
      <p className="muted">The tracker and watchlist screens are coming next.</p>
      <button type="button" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </Shell>
  )
}

function friendly(error) {
  const m = (error.message || '').toLowerCase()
  if (m.includes('invalid login')) return 'Wrong email or password.'
  if (m.includes('already registered')) return 'That email already has an account. Try signing in.'
  if (m.includes('email not confirmed')) return 'Please confirm your email first (check your inbox).'
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a few minutes and try again.'
  return error.message || 'Something went wrong. Please try again.'
}
