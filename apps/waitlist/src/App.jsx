import { useEffect, useRef, useState } from 'react'
import { supabase, configured } from './supabase.js'
import { APPS, YEARS } from './apps.js'
import logo from './assets/logo.svg'

export default function App() {
  const [done, setDone] = useState(false)

  return (
    <main className="shell">
      <div className="brand"><img src={logo} alt="" width="32" height="32" />StudyStyle</div>
      <div className="card wide">
        {!configured
          ? <><h1>Setup needed</h1><p className="muted">Add SUPABASE_URL and SUPABASE_ANON_KEY to <code>apps/waitlist/.env.local</code>, then restart the dev server.</p></>
          : done
            ? <Thanks />
            : <Form onDone={() => setDone(true)} />}
      </div>
    </main>
  )
}

function Thanks() {
  return (
    <>
      <h1>You're on the list</h1>
      <p className="notice" role="status">
        Thanks! We'll email you when the apps you picked go live, with a link to set up your account.
      </p>
      <div className="links"><a className="link" href="/">Back to StudyStyle</a></div>
    </>
  )
}

function Form({ onDone }) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [year, setYear] = useState('')
  const [picked, setPicked] = useState([])
  const [consent, setConsent] = useState(false)
  const [trap, setTrap] = useState('') // hidden field: real people leave it empty, bots fill it
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function toggle(id) {
    setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
    setError('')
  }

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!fullName.trim()) return setError('Please enter your full name.')
    if (!year) return setError('Please choose your year of study.')
    if (picked.length === 0) return setError('Pick at least one app you are interested in.')
    if (!consent) return setError('Please tick the box so we can email you when your apps go live.')

    if (trap) { onDone(); return } // looks like a bot: pretend it worked, store nothing

    setBusy(true)
    const { error } = await supabase.from('waitlist').insert({
      full_name: fullName.trim(),
      email: email.trim(),
      year_of_study: year,
      interested_apps: picked,
      consented: true,
    })
    setBusy(false)
    // 23505 = this email is already on the list. Treat it as success so the form
    // doesn't reveal who is signed up.
    if (error && error.code !== '23505') {
      setError('Something went wrong. Please try again in a moment.')
      return
    }
    onDone()
  }

  return (
    <>
      <h1>Join the waitlist</h1>
      <p className="muted lede">Tell us what you're interested in and we'll email you the moment it's live.</p>
      <form onSubmit={submit} noValidate>
        <label>
          Full name
          <input type="text" required maxLength={100} autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} />
        </label>
        <label>
          Email
          <input type="email" required maxLength={254} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        </label>
        <label>
          Year of study
          <select required value={year} onChange={e => setYear(e.target.value)}>
            <option value="">Choose…</option>
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>

        <AppPicker picked={picked} onToggle={toggle} />

        <label className="check">
          <input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setError('') }} />
          <span>Email me when the apps I picked go live. I can unsubscribe at any time.</span>
        </label>

        {/* Honeypot: hidden from people, tempting to bots */}
        <div className="trap" aria-hidden="true">
          <label>Company<input type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={e => setTrap(e.target.value)} /></label>
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Join the waitlist'}</button>
      </form>
    </>
  )
}

// Drop-down panel with a tick box per app.
function AppPicker({ picked, onToggle }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = e => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    const onKey = e => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const names = APPS.filter(a => picked.includes(a.id)).map(a => a.name)
  const summary = names.length === 0 ? 'Choose apps…' : names.length <= 2 ? names.join(', ') : `${names.length} apps selected`

  return (
    <div className="picker" ref={box}>
      <span className="picker-label" id="apps-label">Which apps interest you?</span>
      <button type="button" className="select-like" aria-haspopup="listbox" aria-expanded={open} aria-labelledby="apps-label" onClick={() => setOpen(o => !o)}>
        <span>{summary}</span><span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="panel" role="group" aria-labelledby="apps-label">
          {APPS.map(a => (
            <label key={a.id} className="check">
              <input type="checkbox" checked={picked.includes(a.id)} onChange={() => onToggle(a.id)} />
              <span>{a.name}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
