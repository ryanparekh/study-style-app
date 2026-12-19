import { useEffect, useRef, useState } from 'react'
import { supabase, configured } from './supabase.js'
import { APPS } from './apps.js'
import { getNext } from './redirect.js'
import logo from './assets/logo.svg'

const MIN_PASSWORD = 8
// Where confirmation and reset links bring people back to: this page, without extras.
const HOME_URL = () => window.location.origin + window.location.pathname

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

  // Signed in and sent here from an app: go straight back to that app.
  const next = getNext()
  const goingBack = Boolean(session && next && !recovering)
  useEffect(() => {
    if (goingBack) window.location.replace(next)
  }, [goingBack, next])

  if (!configured) {
    return (
      <Shell>
        <h1>Setup needed</h1>
        <p className="muted">
          Add SUPABASE_URL and SUPABASE_ANON_KEY to <code>apps/studystyle/.env.local</code>, then restart the dev server.
        </p>
      </Shell>
    )
  }
  if (!ready || goingBack) return <Shell><p className="muted">Loading…</p></Shell>
  if (session && recovering) return <NewPassword onDone={() => setRecovering(false)} />
  if (session) return <Home session={session} />
  return <AuthScreen />
}

function Shell({ children, wide }) {
  return (
    <main className="shell">
      <div className="brand"><img src={logo} alt="" width="32" height="32" />StudyStyle</div>
      <div className={wide ? 'card wide' : 'card'}>{children}</div>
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
          options: { emailRedirectTo: HOME_URL(), data: { full_name: fullName.trim() } },
        })
        if (error) setError(friendly(error))
        else if (!data.session) { clearForm(); setSent('signup') }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: HOME_URL() })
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
      {mode === 'signin' && <p className="muted lede">One account for every StudyStyle app.</p>}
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

// Home screen once signed in: pick an app.
function Home({ session }) {
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    supabase.from('profiles').select('full_name, is_admin').eq('id', session.user.id).single()
      .then(({ data }) => setProfile(data))
  }, [session.user.id])

  const first = (profile?.full_name || '').trim().split(/\s+/)[0]

  return (
    <Shell wide>
      <h1>{first ? `Welcome back, ${first}` : 'Welcome back'}{profile?.is_admin && <span className="badge">admin</span>}</h1>
      <p className="muted lede">Pick an app. You're already signed in to all of them.</p>
      <ul className="apps">
        {APPS.map(a => (
          <li key={a.id}>
            {a.path
              ? <a className="app" href={a.path}><b>{a.name}</b><span>{a.blurb}</span></a>
              : <div className="app soon"><b>{a.name}<em>Coming soon</em></b><span>{a.blurb}</span></div>}
          </li>
        ))}
      </ul>
      <div className="links">
        <span className="muted small">{session.user.email}</span>
        <button type="button" className="link" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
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
