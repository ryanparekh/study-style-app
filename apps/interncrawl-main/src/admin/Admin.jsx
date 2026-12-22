import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase as realDb, configured } from '../supabase.js'
import { previewDb } from '../lib/previewClient.js'
import { TYPE_LABEL, TYPES, isoToday, parseDate, startOfToday } from '../lib/format.js'
import logo from '../assets/logo.svg'
import FirmLogo from '../FirmLogo.jsx'
import ReviewTab from './Review.jsx'

// The admin area. Only a signed-in account whose profile has is_admin = true can use it, and the
// database enforces that too (row-level security), so hiding this page is not the only protection.
// ?mock (dev only) shows it with sample data and saves nothing.
const MOCK = import.meta.env.DEV && new URLSearchParams(window.location.search).has('mock')
const db = MOCK ? previewDb : realDb

const STATUSES = [['live', 'Live'], ['opening_soon', 'Opening soon'], ['closed', 'Closed']]
const DEADLINES = [['fixed', 'Fixed'], ['rolling', 'Rolling'], ['unknown', 'Not listed']]
const REQS = [['unknown', 'Unknown'], ['required', 'Required'], ['not_required', 'Not needed']]
const SITES = ['unknown', 'greenhouse', 'lever', 'smartrecruiters', 'workday', 'oracle', 'custom']
const REASONS = { deadline_passed: 'Deadline passed', manual: 'Closed by hand', page_closed: 'Page closed' }
const DAY = 86400000
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dshow = v => { if (!v) return '—'; const d = typeof v === 'string' && v.length === 10 ? parseDate(v) : new Date(v); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` }
const typeLabel = t => TYPE_LABEL[t] || t
const list = v => (v || []).join(', ')
const unlist = v => v.split(',').map(x => x.trim()).filter(Boolean)
const blank = v => (v === '' || v == null ? null : v)

export default function Admin() {
  const [state, setState] = useState('loading') // loading | signin | denied | ok
  const [me, setMe] = useState(null)
  const [tab, setTab] = useState('roles')

  useEffect(() => {
    (async () => {
      if (MOCK) { setMe({ id: 'preview', full_name: 'Preview admin' }); setState('ok'); return }
      if (!configured) { setState('signin'); return }
      const { data } = await db.auth.getSession()
      if (!data.session) { setState('signin'); return }
      const { data: prof } = await db.from('profiles').select('full_name, is_admin').eq('id', data.session.user.id).single()
      if (!prof?.is_admin) { setState('denied'); return }
      setMe({ id: data.session.user.id, full_name: prof.full_name })
      setState('ok')
    })()
  }, [])

  if (state === 'loading') return <main className="ad-center"><p className="ad-muted">Loading…</p></main>
  if (state === 'signin') return <main className="ad-center"><p>Sign in first, then come back to this page.</p><a className="ad-btn" href="./">Go to sign in</a></main>
  // A signed-in student sees nothing that says an admin page exists.
  if (state === 'denied') return <main className="ad-center"><h1>Page not found</h1><a className="ad-link" href="./">Back to InternCrawl</a></main>
  return <AdminApp me={me} tab={tab} setTab={setTab} />
}

function AdminApp({ me, tab, setTab }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    const [roles, firms, hist, notes, students, cands, aliases] = await Promise.all([
      db.from('roles').select('*, firms(id, name, sector)'),
      db.from('firms').select('*').order('name'),
      db.from('role_history').select('*'),
      db.from('role_admin_notes').select('*'),
      db.rpc('admin_student_summary'),
      db.from('role_candidates').select('*').eq('status', 'pending').order('created_at'),
      db.from('firm_aliases').select('*'),
    ])
    const failed = [roles, firms, hist, notes].find(r => r.error)
    if (failed) { setError(`Could not load: ${failed.error.message}`); return }
    setError('')
    setData({
      roles: roles.data, firms: firms.data, history: hist.data, notes: new Map(notes.data.map(n => [n.role_id, n.notes])),
      students: students.error ? null : students.data, studentsError: students.error?.message || '',
      // null means migration 014 has not been run yet
      candidates: cands.error ? null : cands.data, aliases: aliases.error ? [] : aliases.data,
    })
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 4000); return () => clearTimeout(t) }, [note])

  // Runs a save, then reloads. Reports what happened in plain words.
  const run = async (label, fn) => {
    if (busy) return false
    setBusy(true)
    const { error: err } = await fn()
    if (err) { setError(`${label} did not save: ${err.message}`); setBusy(false); return false }
    setError(''); setNote(`${label} saved.`)
    await load()
    setBusy(false)
    return true
  }

  return (
    <div className="ad">
      <header className="ad-top">
        <a className="ad-brand" href="./"><img src={logo} alt="" width="28" height="28" />InternCrawl <span>admin</span></a>
        <nav className="ad-tabs" role="tablist" aria-label="Admin sections">
          {[['roles', 'Roles'], ['review', 'Review'], ['firms', 'Employers'], ['closed', 'Closed archive'], ['students', 'Students']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>{label}{id === 'review' && data?.candidates?.length > 0 && <em className="ad-n">{data.candidates.length}</em>}</button>
          ))}
        </nav>
        <span className="ad-who">{me.full_name || 'Admin'} · <a className="ad-link" href="./">Back to InternCrawl</a></span>
      </header>
      {error && <p className="ad-msg ad-err" role="alert">{error}</p>}
      {note && <p className="ad-msg ad-ok" role="status">{note}</p>}
      {!data ? <p className="ad-muted ad-pad">Loading…</p> : (
        <main className="ad-main">
          {tab === 'roles' && <RolesTab data={data} busy={busy} run={run} />}
          {tab === 'review' && <ReviewTab data={data} busy={busy} run={run} db={db} sample={MOCK} />}
          {tab === 'firms' && <FirmsTab data={data} busy={busy} run={run} />}
          {tab === 'closed' && <ClosedTab data={data} busy={busy} run={run} />}
          {tab === 'students' && <StudentsTab data={data} />}
        </main>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- shared bits
const Field = ({ label, children, wide }) => <label className={'ad-f' + (wide ? ' wide' : '')}><span>{label}</span>{children}</label>
const Sel = ({ value, onChange, options }) => <select value={value ?? ''} onChange={e => onChange(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
const stateOf = r => (r.status === 'closed' ? 'Closed' : r.status === 'live' ? 'Live' : 'Opening soon')

// Reopening a fixed-deadline role whose deadline has gone needs a new deadline,
// otherwise the nightly job would close it again.
const needsNewDeadline = r => r.deadline_type === 'fixed' && (!r.deadline || parseDate(r.deadline) < startOfToday())

function reopenPatch(r, newDeadline) {
  return { status: 'live', closed_at: null, closed_reason: null, ...(newDeadline ? { deadline: newDeadline, deadline_type: 'fixed' } : {}) }
}

// ---------------------------------------------------------------- Roles
const EMPTY_ROLE = {
  firm_id: '', title: '', type: 'summer_internship', status: 'live', locations: [], opens_on: null, deadline: null, deadline_type: 'fixed',
  date_certainty: 'expected', apply_url: '', source_note: '', verified: false, last_checked_on: null, eligibility: '',
  cv_requirement: 'unknown', cover_letter_requirement: 'unknown', other_requirements: '', stages: [], offers_out: false,
}

function RolesTab({ data, busy, run }) {
  const [q, setQ] = useState('')
  const [ver, setVer] = useState('all')
  const [st, setSt] = useState('all')
  const [ty, setTy] = useState('all')
  const [sel, setSel] = useState(null) // role id, or 'new'
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return data.roles.filter(r =>
      (ver === 'all' || (ver === 'yes') === !!r.verified) && (st === 'all' || r.status === st) && (ty === 'all' || r.type === ty) &&
      (!s || `${r.firms?.name} ${r.title}`.toLowerCase().includes(s)))
      .sort((a, b) => (a.firms?.name || '').localeCompare(b.firms?.name || '') || a.title.localeCompare(b.title))
  }, [data.roles, q, ver, st, ty])
  const unverified = data.roles.filter(r => !r.verified).length
  const role = sel && sel !== 'new' ? data.roles.find(r => r.id === sel) : null

  return (
    <div className={'ad-split' + (sel ? ' has-sel' : '')}>
      <section className="ad-card" aria-label="Roles">
        <div className="ad-bar">
          <input className="ad-search" type="search" placeholder="Search employer or role…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search roles" />
          <Sel value={ver} onChange={setVer} options={[['all', 'Verified: any'], ['no', 'Not verified'], ['yes', 'Verified']]} />
          <Sel value={st} onChange={setSt} options={[['all', 'Status: any'], ...STATUSES]} />
          <Sel value={ty} onChange={setTy} options={[['all', 'Type: any'], ...TYPES.map(t => [t, typeLabel(t)])]} />
          <button type="button" className="ad-btn" onClick={() => setSel('new')}>New role</button>
        </div>
        <p className="ad-count"><b>{rows.length}</b> of {data.roles.length} roles{unverified ? ` · ${unverified} not verified yet` : ''}</p>
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead><tr><th>Employer</th><th>Role</th><th>Type</th><th>Status</th><th>Deadline</th><th>Verified</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className={sel === r.id ? 'is-sel' : ''} onClick={() => setSel(r.id)} tabIndex={0}
                  onKeyDown={e => { if (e.key === 'Enter') setSel(r.id) }}>
                  <td><b>{r.firms?.name || '—'}</b></td><td>{r.title}</td><td>{typeLabel(r.type)}</td>
                  <td className={'ad-st is-' + r.status}>{stateOf(r)}</td>
                  <td>{r.deadline_type === 'fixed' ? dshow(r.deadline) : r.deadline_type === 'rolling' ? 'Rolling' : 'Not listed'}</td>
                  <td>{r.verified ? 'Yes' : <span className="ad-warn">No</span>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan="6" className="ad-muted">No roles match.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {sel && (
        <RoleEditor key={sel} role={role} isNew={sel === 'new'} data={data} busy={busy} run={run} onDone={() => setSel(null)} onCreated={() => setSel(null)} />
      )}
    </div>
  )
}

function RoleEditor({ role, isNew, data, busy, run, onDone }) {
  const [f, setF] = useState(() => (isNew ? { ...EMPTY_ROLE } : { ...role }))
  const [locs, setLocs] = useState(list(isNew ? [] : role.locations))
  const [stages, setStages] = useState(list(isNew ? [] : role.stages))
  const [adminNote, setAdminNote] = useState(isNew ? '' : data.notes.get(role.id) || '')
  const [newDeadline, setNewDeadline] = useState('')
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const events = isNew ? [] : data.history.filter(h => h.role_id === role.id && h.event).sort((a, b) => (b.closed_on || '').localeCompare(a.closed_on || ''))

  const valid = f.firm_id && f.title.trim()
  const payload = () => ({
    firm_id: f.firm_id, title: f.title.trim(), type: f.type, locations: unlist(locs), opens_on: blank(f.opens_on), deadline: blank(f.deadline),
    deadline_type: f.deadline_type, date_certainty: f.date_certainty, apply_url: blank(f.apply_url), source_note: blank(f.source_note),
    verified: !!f.verified, last_checked_on: blank(f.last_checked_on), eligibility: blank(f.eligibility), cv_requirement: f.cv_requirement,
    cover_letter_requirement: f.cover_letter_requirement, other_requirements: blank(f.other_requirements), stages: unlist(stages), offers_out: !!f.offers_out,
  })

  async function save() {
    const patch = payload()
    // Status is handled with the close/reopen rules so closed_at and closed_reason stay right.
    const was = isNew ? null : role.status
    patch.status = f.status
    if (f.status === 'closed' && was !== 'closed') { patch.closed_at = new Date().toISOString(); patch.closed_reason = 'manual' }
    if (was === 'closed' && f.status !== 'closed') { patch.closed_at = null; patch.closed_reason = null }
    const ok = await run(isNew ? 'New role' : 'Role', async () => {
      let id = role?.id
      if (isNew) {
        const ins = await db.from('roles').insert(patch).select('id').single()
        if (ins.error) return ins
        id = ins.data?.id
      } else {
        const up = await db.from('roles').update(patch).eq('id', id)
        if (up.error) return up
      }
      if (id && (adminNote || data.notes.has(id))) {
        if (data.notes.has(id)) return db.from('role_admin_notes').update({ notes: blank(adminNote), updated_at: new Date().toISOString() }).eq('role_id', id)
        return db.from('role_admin_notes').insert({ role_id: id, notes: adminNote })
      }
      return { error: null }
    })
    if (ok) onDone()
  }
  const close = () => { if (window.confirm(`Close ${role.firms?.name}, ${role.title}? Students will see it under Closed.`)) run('Close', () => db.from('roles').update({ status: 'closed', closed_at: new Date().toISOString(), closed_reason: 'manual' }).eq('id', role.id)).then(ok => ok && onDone()) }
  const reopen = () => run('Reopen', () => db.from('roles').update(reopenPatch(role, needsNewDeadline(role) ? newDeadline : null)).eq('id', role.id)).then(ok => ok && onDone())

  return (
    <aside className="ad-card ad-edit" aria-label={isNew ? 'New role' : 'Edit role'}>
      <div className="ad-edit-h"><h2>{isNew ? 'New role' : `${role.firms?.name || ''}`}</h2><button type="button" className="ad-x" aria-label="Close editor" onClick={onDone}>×</button></div>
      {!isNew && <p className="ad-sub">{role.title}</p>}
      <div className="ad-grid">
        <Field label="Employer" wide><select value={f.firm_id} onChange={e => set('firm_id', e.target.value)}><option value="">Choose…</option>{data.firms.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Role title" wide><input value={f.title} onChange={e => set('title', e.target.value)} /></Field>
        <Field label="Type"><Sel value={f.type} onChange={v => set('type', v)} options={TYPES.map(t => [t, typeLabel(t)])} /></Field>
        <Field label="Status"><Sel value={f.status} onChange={v => set('status', v)} options={STATUSES} /></Field>
        <Field label="Opens on"><input type="date" value={f.opens_on || ''} onChange={e => set('opens_on', e.target.value)} /></Field>
        <Field label="Date is"><Sel value={f.date_certainty} onChange={v => set('date_certainty', v)} options={[['confirmed', 'Confirmed'], ['expected', 'Expected']]} /></Field>
        <Field label="Deadline type"><Sel value={f.deadline_type} onChange={v => set('deadline_type', v)} options={DEADLINES} /></Field>
        <Field label="Deadline"><input type="date" value={f.deadline || ''} onChange={e => set('deadline', e.target.value)} /></Field>
        <Field label="Locations (comma separated)" wide><input value={locs} onChange={e => setLocs(e.target.value)} placeholder="London, Edinburgh" /></Field>
        <Field label="Application link" wide><input value={f.apply_url || ''} onChange={e => set('apply_url', e.target.value)} placeholder="https://…" /></Field>
        <Field label="Eligibility" wide><input value={f.eligibility || ''} onChange={e => set('eligibility', e.target.value)} /></Field>
        <Field label="CV"><Sel value={f.cv_requirement} onChange={v => set('cv_requirement', v)} options={REQS} /></Field>
        <Field label="Cover letter"><Sel value={f.cover_letter_requirement} onChange={v => set('cover_letter_requirement', v)} options={REQS} /></Field>
        <Field label="Also needed" wide><input value={f.other_requirements || ''} onChange={e => set('other_requirements', e.target.value)} /></Field>
        <Field label="Steps (comma separated, blank = standard four)" wide><input value={stages} onChange={e => setStages(e.target.value)} placeholder="Online assessment, HireVue video interview" /></Field>
        <Field label="Source note" wide><input value={f.source_note || ''} onChange={e => set('source_note', e.target.value)} /></Field>
        <Field label="Last checked"><input type="date" value={f.last_checked_on || ''} onChange={e => set('last_checked_on', e.target.value)} /></Field>
        <div className="ad-checks">
          <label><input type="checkbox" checked={!!f.verified} onChange={e => set('verified', e.target.checked)} /> Verified (students can see it)</label>
          <label><input type="checkbox" checked={!!f.offers_out} onChange={e => set('offers_out', e.target.checked)} /> Offers out</label>
        </div>
        <Field label="Admin notes (students never see these)" wide><textarea rows="3" value={adminNote} onChange={e => setAdminNote(e.target.value)} /></Field>
      </div>
      <div className="ad-actions">
        <button type="button" className="ad-btn" disabled={busy || !valid} onClick={save}>{isNew ? 'Add role' : 'Save changes'}</button>
        <button type="button" className="ad-btn ghost" onClick={onDone}>Cancel</button>
        {!isNew && role.status !== 'closed' && <button type="button" className="ad-btn ghost" disabled={busy} onClick={close}>Close role</button>}
        {!isNew && role.status === 'closed' && (
          <span className="ad-reopen">
            {needsNewDeadline(role) && <label className="ad-f inline"><span>New deadline</span><input type="date" min={isoToday()} value={newDeadline} onChange={e => setNewDeadline(e.target.value)} /></label>}
            <button type="button" className="ad-btn ghost" disabled={busy || (needsNewDeadline(role) && !newDeadline)} onClick={reopen}>Reopen role</button>
          </span>
        )}
      </div>
      {!isNew && role.status === 'closed' && <p className="ad-sub">Closed {dshow(role.closed_at)}{role.closed_reason ? ` · ${REASONS[role.closed_reason] || role.closed_reason}` : ''}</p>}
      {events.length > 0 && (
        <div className="ad-hist"><h3>History</h3>
          <ul>{events.map(h => <li key={h.id}><b>{h.event === 'closed' ? 'Closed' : 'Reopened'}</b> {dshow(h.closed_on || h.opened_on) !== '—' ? dshow(h.closed_on) : ''}{h.reason ? ` · ${REASONS[h.reason] || h.reason}` : ''}</li>)}</ul>
        </div>
      )}
    </aside>
  )
}

// ---------------------------------------------------------------- Employers
function FirmsTab({ data, busy, run }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(null)
  const counts = useMemo(() => { const m = new Map(); data.roles.forEach(r => m.set(r.firm_id, (m.get(r.firm_id) || 0) + 1)); return m }, [data.roles])
  const rows = data.firms.filter(f => !q.trim() || f.name.toLowerCase().includes(q.trim().toLowerCase()))
  const firm = sel && sel !== 'new' ? data.firms.find(f => f.id === sel) : null
  return (
    <div className={'ad-split' + (sel ? ' has-sel' : '')}>
      <section className="ad-card" aria-label="Employers">
        <div className="ad-bar">
          <input className="ad-search" type="search" placeholder="Search employers…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search employers" />
          <button type="button" className="ad-btn" onClick={() => setSel('new')}>New employer</button>
        </div>
        <p className="ad-count"><b>{rows.length}</b> of {data.firms.length} employers</p>
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead><tr><th>Employer</th><th>Logo</th><th>Sector</th><th>Careers site</th><th>Roles</th></tr></thead>
            <tbody>
              {rows.map(f => (
                <tr key={f.id} className={sel === f.id ? 'is-sel' : ''} onClick={() => setSel(f.id)} tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') setSel(f.id) }}>
                  <td><b>{f.name}</b></td><td><FirmLogo name={f.name} url={f.logo_url} className="ad-fl" /></td><td>{f.sector || '—'}</td><td className="ad-clip">{f.careers_url || '—'}</td><td>{counts.get(f.id) || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {sel && <FirmEditor key={sel} firm={firm} isNew={sel === 'new'} busy={busy} run={run} onDone={() => setSel(null)} />}
    </div>
  )
}

function FirmEditor({ firm, isNew, busy, run, onDone }) {
  const [f, setF] = useState(() => (isNew ? { name: '', careers_url: '', sector: '', site_type: 'unknown', logo_url: '' } : { ...firm }))
  const set = (k, v) => setF(p => ({ ...p, [k]: v }))
  const [up, setUp] = useState(false)
  const [upErr, setUpErr] = useState('')
  // Logos go to the public firm-logos bucket (admins only). The saved link is stored when you press Save.
  async function upload(file) {
    setUpErr('')
    if (!file) return
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) { setUpErr('Use a PNG, JPG, WebP or SVG file.'); return }
    if (file.size > 1024 * 1024) { setUpErr('That file is over 1 MB. Use a smaller one.'); return }
    if (!db.storage) { setUpErr('Uploads are not available in preview.'); return }
    setUp(true)
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[file.type]
    const path = `${firm?.id || 'new'}-${Date.now()}.${ext}`
    const { error } = await db.storage.from('firm-logos').upload(path, file, { contentType: file.type, upsert: false })
    setUp(false)
    if (error) { setUpErr(`Upload failed: ${error.message}`); return }
    set('logo_url', db.storage.from('firm-logos').getPublicUrl(path).data.publicUrl)
  }
  const save = async () => {
    const row = { name: f.name.trim(), careers_url: blank(f.careers_url), sector: blank(f.sector), site_type: f.site_type, logo_url: blank(f.logo_url) }
    const ok = await run(isNew ? 'New employer' : 'Employer', () => (isNew ? db.from('firms').insert(row) : db.from('firms').update(row).eq('id', firm.id)))
    if (ok) onDone()
  }
  return (
    <aside className="ad-card ad-edit" aria-label={isNew ? 'New employer' : 'Edit employer'}>
      <div className="ad-edit-h"><h2>{isNew ? 'New employer' : firm.name}</h2><button type="button" className="ad-x" aria-label="Close editor" onClick={onDone}>×</button></div>
      <div className="ad-grid">
        <Field label="Name" wide><input value={f.name} onChange={e => set('name', e.target.value)} /></Field>
        <Field label="Sector" wide><input value={f.sector || ''} onChange={e => set('sector', e.target.value)} /></Field>
        <Field label="Careers site link" wide><input value={f.careers_url || ''} onChange={e => set('careers_url', e.target.value)} placeholder="https://…" /></Field>
        <Field label="Careers site type"><Sel value={f.site_type} onChange={v => set('site_type', v)} options={SITES.map(s => [s, s])} /></Field>
        <div className="ad-logo ad-wide">
          <FirmLogo name={f.name} url={f.logo_url} className="ad-fl-big" />
          <div className="ad-logo-r">
            <span className="ad-logo-l">Logo</span>
            <div className="ad-logo-b">
              <label className="ad-btn ghost ad-file">{up ? 'Uploading…' : f.logo_url ? 'Replace logo' : 'Upload logo'}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" disabled={up || busy} onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} /></label>
              {f.logo_url && <button type="button" className="ad-btn ghost" disabled={up} onClick={() => set('logo_url', '')}>Remove</button>}
            </div>
            <small>Square or wide works. PNG, JPG, WebP or SVG, up to 1 MB. Without one, students see the first letter of the name.</small>
            {upErr && <small className="ad-uperr" role="alert">{upErr}</small>}
          </div>
        </div>
      </div>
      <div className="ad-actions">
        <button type="button" className="ad-btn" disabled={busy || !f.name.trim()} onClick={save}>{isNew ? 'Add employer' : 'Save changes'}</button>
        <button type="button" className="ad-btn ghost" onClick={onDone}>Cancel</button>
      </div>
      <p className="ad-sub">Employers can't be deleted here, because deleting one would delete all of its roles.</p>
    </aside>
  )
}

// ---------------------------------------------------------------- Closed archive
function ClosedTab({ data, busy, run }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [dl, setDl] = useState('')
  const now = Date.now()
  const rows = useMemo(() => data.roles.filter(r => r.status === 'closed' && (!q.trim() || `${r.firms?.name} ${r.title}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => (b.closed_at ? new Date(b.closed_at).getTime() : -1) - (a.closed_at ? new Date(a.closed_at).getTime() : -1)), [data.roles, q])
  const visible = r => r.closed_at && now - new Date(r.closed_at).getTime() <= 30 * DAY
  return (
    <section className="ad-card" aria-label="Closed roles">
      <div className="ad-bar">
        <input className="ad-search" type="search" placeholder="Search closed roles…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search closed roles" />
      </div>
      <p className="ad-count"><b>{rows.length}</b> closed roles. Students see a closed role for 30 days (longer if they watch the employer or applied). Nothing here is ever deleted.</p>
      <div className="ad-tablewrap">
        <table className="ad-table">
          <thead><tr><th>Employer</th><th>Role</th><th>Closed</th><th>Reason</th><th>Shown to students</th><th /></tr></thead>
          <tbody>
            {rows.map(r => {
              const ev = data.history.filter(h => h.role_id === r.id && h.event).sort((a, b) => (b.closed_on || '').localeCompare(a.closed_on || ''))
              const isOpen = open === r.id
              return [
                <tr key={r.id} className={isOpen ? 'is-sel' : ''} onClick={() => { setOpen(isOpen ? null : r.id); setDl('') }}>
                  <td><b>{r.firms?.name}</b></td><td>{r.title}</td><td>{r.closed_at ? dshow(r.closed_at) : 'Date not recorded'}</td>
                  <td>{REASONS[r.closed_reason] || '—'}</td><td>{visible(r) ? 'Yes' : 'No (older than 30 days)'}</td><td className="ad-chev">{isOpen ? '▲' : '▼'}</td>
                </tr>,
                isOpen && (
                  <tr key={r.id + 'x'} className="ad-more"><td colSpan="6">
                    <div className="ad-hist">
                      <h3>History</h3>
                      {ev.length ? <ul>{ev.map(h => <li key={h.id}><b>{h.event === 'closed' ? 'Closed' : 'Reopened'}</b> {h.closed_on ? dshow(h.closed_on) : ''}{h.reason ? ` · ${REASONS[h.reason] || h.reason}` : ''}</li>)}</ul> : <p className="ad-muted">No history recorded for this role.</p>}
                    </div>
                    <div className="ad-actions">
                      {needsNewDeadline(r) && <label className="ad-f inline"><span>New deadline</span><input type="date" min={isoToday()} value={dl} onChange={e => setDl(e.target.value)} /></label>}
                      <button type="button" className="ad-btn" disabled={busy || (needsNewDeadline(r) && !dl)}
                        onClick={() => run('Reopen', () => db.from('roles').update(reopenPatch(r, needsNewDeadline(r) ? dl : null)).eq('id', r.id))}>Reopen role</button>
                    </div>
                  </td></tr>
                ),
              ]
            })}
            {!rows.length && <tr><td colSpan="6" className="ad-muted">No closed roles.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Students (read only)
function StudentsTab({ data }) {
  const [q, setQ] = useState('')
  if (!data.students) return <section className="ad-card"><p className="ad-pad ad-err">Could not load sign-ups: {data.studentsError || 'unknown error'}. Run migration 011 in Supabase if you haven't yet.</p></section>
  const s = q.trim().toLowerCase()
  const rows = data.students.filter(x => !s || `${x.full_name || ''} ${x.email || ''}`.toLowerCase().includes(s))
  const sum = k => data.students.reduce((n, x) => n + (x[k] || 0), 0)
  return (
    <section className="ad-card" aria-label="Students">
      <div className="ad-bar"><input className="ad-search" type="search" placeholder="Search name or email…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search students" /></div>
      <p className="ad-count"><b>{data.students.length}</b> sign-ups · {sum('watching_n')} employers watched · {sum('applied_n')} applications · read only</p>
      <div className="ad-tablewrap">
        <table className="ad-table">
          <thead><tr><th>Name</th><th>Email</th><th>Year</th><th>Wants</th><th>Joined</th><th>Last seen</th><th>Watching</th><th>Applied</th></tr></thead>
          <tbody>
            {rows.map(x => (
              <tr key={x.student_id}>
                <td><b>{x.full_name || '—'}</b></td><td>{x.email}</td><td>{x.year_of_study || '—'}</td>
                <td className="ad-clip">{(x.target_roles || []).map(typeLabel).join(', ') || '—'}</td>
                <td>{dshow(x.joined_at)}</td><td>{x.last_sign_in_at ? dshow(x.last_sign_in_at) : '—'}</td><td>{x.watching_n}</td><td>{x.applied_n}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan="8" className="ad-muted">No sign-ups match.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
