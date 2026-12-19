import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase as realDb } from './supabase.js'
import { previewDb } from './lib/previewClient.js'
import { isoToday, safeUrl, parseDate, startOfToday, TYPE_LABEL } from './lib/format.js'
import { CRAB } from './artifact/crab.js'
import AddRole from './components/AddRole.jsx'
import './artifact/artifact.css'
import './artifact/overrides.css'

const SIGNIN_URL = import.meta.env.VITE_STUDYSTYLE_SIGNIN_URL || '/signin/'
const ROLE_COLUMNS =
  'id, firm_id, title, type, status, locations, opens_on, deadline, deadline_type, date_certainty, apply_url, source_note, last_checked_on, firms(id, name, sector, careers_url)'

// Board stages (the design's names) <-> database stages.
const COLS = [
  { id: 'applied', db: 'applied', label: 'Applied' },
  { id: 'test', db: 'online_test', label: 'Online test', prep: ['Online test practice', '/apps/test-prep'] },
  { id: 'hirevue', db: 'video_interview', label: 'Interview', prep: ['Interview practice', '/apps/interview-prep'] },
  { id: 'assessment', db: 'assessment_centre', label: 'Assessment', prep: ['Assessment centre prep', '/apps/assessment-prep'] },
  { id: 'offer', db: 'offer', label: 'Offer' },
  { id: 'rejected', db: 'rejected', label: 'Rejected' },
]
const colOf = dbStage => (COLS.find(c => c.db === dbStage) || COLS[0]).id // "saved" shows under Applied
const dbOf = id => COLS.find(c => c.id === id).db
const KINDS = [['summer_internship', 'Internship'], ['placement', 'Placement'], ['spring_week', 'Spring week'], ['graduate', 'Graduate'], ['other', 'Other']]
const KIND_LABEL = Object.fromEntries(KINDS)
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY = 86400000

const fmt = s => {
  const d = typeof s === 'string' ? parseDate(s) : s
  if (!d) return ''
  const y = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''
  return `${d.getDate()} ${MON[d.getMonth()]}${y}`
}
const pad = n => String(n).padStart(2, '0')
const letter = name => (name || '?').trim().charAt(0).toUpperCase()
const host = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }

function countdown(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(t / 86400), h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60)
  return d >= 1 ? [[pad(d), 'days'], [pad(h), 'hrs'], [pad(m), 'mins']] : [[pad(h), 'hrs'], [pad(m), 'mins'], [pad(t % 60), 'secs']]
}

// One shape for the screens, built from a roles row.
function viewRole(r, history, now) {
  const opensAt = r.opens_on ? parseDate(r.opens_on).getTime() : null
  const state = r.status === 'closed' ? 'closed' : r.status === 'live' ? 'live' : 'opening'
  const past = history
    .filter(h => h.firm_id === r.firm_id && h.opened_on)
    .sort((a, b) => (a.title === r.title ? -1 : 0) - (b.title === r.title ? -1 : 0) || b.opened_on.localeCompare(a.opened_on))[0]
  return {
    id: r.id, firmId: r.firm_id, firm: r.firms?.name || 'Employer', position: r.title,
    location: (r.locations || []).join(', '), kind: KIND_LABEL[r.type] || TYPE_LABEL[r.type] || 'Other',
    state, opensAt, deadline: r.deadline_type === 'fixed' ? r.deadline : null, deadlineType: r.deadline_type,
    expected: r.date_certainty === 'expected', link: safeUrl(r.apply_url), source: r.source_note,
    checked: r.last_checked_on, lastYear: past ? fmt(past.opened_on) : null, raw: r,
  }
}

function closesText(v) {
  if (v.deadlineType === 'rolling') return 'Rolling deadline'
  if (v.deadlineType === 'unknown' || !v.deadline) return 'Deadline not listed'
  return `Closes ${fmt(v.deadline)}`
}
function dateCell(v, now) {
  if (v.state === 'opening') {
    if (!v.opensAt) return { text: 'Opening date not listed' }
    const ms = v.opensAt - now
    if (ms <= 0) return { text: 'Opens today' }
    if (ms < DAY) { const [[h], [m], [s]] = countdown(ms); return { text: `Opens in ${h}:${m}:${s}` } }
    if (ms < 14 * DAY) return { text: `Opens in ${Math.floor(ms / DAY)}d ${Math.floor(ms % DAY / 3600000)}h` }
    return { text: `Opens ${fmt(new Date(v.opensAt))}` }
  }
  if (v.state === 'closed') return { text: 'Closed' }
  if (v.deadline) {
    const n = Math.round((parseDate(v.deadline) - startOfToday()) / DAY)
    if (n === 0) return { text: 'Closes today', hot: true }
    if (n === 1) return { text: 'Closes tomorrow', hot: true }
    if (n > 1 && n <= 3) return { text: `Closes in ${n} days`, hot: true }
  }
  return { text: closesText(v) }
}
function nextLine(v, app) {
  if (app) return app.stage === 'applied' ? 'Next: online test' : app.stage === 'offer' ? 'Congratulations on the offer' : 'Next: your next stage'
  if (v.state === 'live') return v.deadline ? `Next: apply before ${fmt(v.deadline)}` : 'Next: apply now'
  if (v.state === 'opening') return v.opensAt ? `Next: it opens ${fmt(new Date(v.opensAt))}. We'll alert you` : "Next: we'll alert you when it opens"
  return 'Closed'
}

export default function Dashboard({ session }) {
  const preview = !session
  const supabase = preview ? previewDb : realDb
  const userId = session ? session.user.id : 'preview'
  const [tab, setTab] = useState(() => (window.location.hash.slice(1) || 'tracker'))
  const [data, setData] = useState(null)
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [menu, setMenu] = useState(false)
  const [help, setHelp] = useState(false)
  const [toast, setToast] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [sel, setSel] = useState(null) // the role whose details are open
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState('recommended')
  const [kinds, setKinds] = useState(new Set())
  const [sectors, setSectors] = useState(new Set())
  const [firmsSel, setFirmsSel] = useState(new Set())
  const [locs, setLocs] = useState(new Set())
  const [open, setOpen] = useState({ status: true, sector: true, firm: false, loc: true, type: true })
  const [view, setView] = useState('all')
  const [asked, setAsked] = useState(null) // role the student just went to apply for
  const [showRej, setShowRej] = useState(false)
  const [over, setOver] = useState(null)
  const searchRef = useRef(null)

  const load = useCallback(async () => {
    const [roles, firms, watch, apps, hist, prof] = await Promise.all([
      supabase.from('roles').select(ROLE_COLUMNS),
      supabase.from('firms').select('id, name, sector, careers_url').order('name'),
      supabase.from('watchlist').select('firm_id'),
      supabase.from('applications').select('*').order('created_at', { ascending: false }),
      supabase.from('role_history').select('firm_id, title, type, opened_on, closed_on, year'),
      supabase.from('profiles').select('full_name, is_admin').eq('id', userId).single(),
    ])
    const failed = [roles, firms, watch, apps, hist].find(r => r.error)
    if (failed) { setError(`Could not load your data: ${failed.error.message}`); return }
    setError('')
    setProfile(prof.data)
    setData({ roles: roles.data, firms: firms.data, watched: new Set(watch.data.map(w => w.firm_id)), applications: apps.data, history: hist.data })
  }, [userId])
  useEffect(() => { load() }, [load])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { if (window.location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab) }, [tab])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t) }, [toast])

  // "/" jumps to search; arrows move through the tracker list.
  useEffect(() => {
    const onKey = e => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)
      if (e.key === '/' && !typing) { e.preventDefault(); searchRef.current?.focus() }
      if (e.key === 'Escape') { setMenu(false); setHelp(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  async function run(fn) {
    if (busy) return
    setBusy(true)
    const { error: err } = await fn()
    if (err) setError(`That didn't save: ${err.message}`)
    await load()
    setBusy(false)
  }

  const toggleWatch = (firmId, firmName) => {
    const on = data.watched.has(firmId)
    run(() => on
      ? supabase.from('watchlist').delete().eq('user_id', userId).eq('firm_id', firmId)
      : supabase.from('watchlist').insert({ user_id: userId, firm_id: firmId }))
    if (!on) setToast(`${firmName} is on your watchlist. We'll tell you about new openings.`)
  }

  const appByRole = useMemo(() => new Map((data?.applications || []).filter(a => a.role_id).map(a => [a.role_id, a])), [data])
  const rolesById = useMemo(() => new Map((data?.roles || []).map(r => [r.id, r])), [data])

  const markApplied = roleId => run(() => {
    const existing = appByRole.get(roleId)
    if (existing) return supabase.from('applications').update({ stage: 'applied', applied_on: existing.applied_on || isoToday() }).eq('id', existing.id)
    return supabase.from('applications').insert({ user_id: userId, role_id: roleId, stage: 'applied', applied_on: isoToday() })
  })
  const setStage = (id, dbStage) => run(() => {
    const cur = data.applications.find(a => a.id === id)
    const patch = { stage: dbStage }
    if (!cur?.applied_on) patch.applied_on = isoToday()
    return supabase.from('applications').update(patch).eq('id', id)
  })
    const removeApp = id => {
    if (!window.confirm('Remove this from your applications? This can\'t be undone.')) return
    run(() => supabase.from('applications').delete().eq('id', id))
  }

  // Clicking a card opens that application: the role's page in the Tracker, or the
  // student's own link for a role they added themselves.
  const openApp = a => {
    if (a.role_id && rolesById.has(a.role_id)) { setSel(a.role_id); clearFilters(); setTab('tracker') }
    else if (safeUrl(a.apply_url)) window.open(safeUrl(a.apply_url), '_blank', 'noopener,noreferrer')
  }
  async function addOwn(values) {
    const { error: err } = await supabase.from('applications').insert({ user_id: userId, applied_on: isoToday(), ...values })
    if (err) return err.message
    await load()
    setTab('applications')
    return null
  }

  // ---- Tracker data
  const views = useMemo(() => (data?.roles || []).map(r => viewRole(r, data.history, now)).filter(v => v.state !== 'closed'), [data, now])
  const counts = { all: views.length, live: views.filter(v => v.state === 'live').length, opening: views.filter(v => v.state === 'opening').length }
  const sectorOf = v => v.raw.firms?.sector || 'Other'
  const locsOf = v => (v.raw.locations || [])
  const q = filter.trim().toLowerCase()
  // Does a role pass every filter except the one named in `skip`? (used for the counts beside each option)
  const passes = (v, skip) =>
    (skip === 'view' || view === 'all' || v.state === view) &&
    (skip === 'type' || !kinds.size || kinds.has(v.raw.type)) &&
    (skip === 'sector' || !sectors.size || sectors.has(sectorOf(v))) &&
    (skip === 'firm' || !firmsSel.size || firmsSel.has(v.firm)) &&
    (skip === 'loc' || !locs.size || locsOf(v).some(l => locs.has(l))) &&
    (!q || `${v.firm} ${v.position} ${v.kind} ${v.location}`.toLowerCase().includes(q))
  const facet = (skip, keysOf) => {
    const m = new Map()
    for (const v of views) if (passes(v, skip)) for (const k of new Set(keysOf(v))) m.set(k, (m.get(k) || 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }
  const facets = useMemo(() => ({
    sector: facet('sector', v => [sectorOf(v)]).sort((a, b) => a[0].localeCompare(b[0])),
    firm: facet('firm', v => [v.firm]).sort((a, b) => a[0].localeCompare(b[0])),
    loc: facet('loc', locsOf).sort((a, b) => a[0].localeCompare(b[0])),
    type: KINDS.map(([k, label]) => [k, label, views.filter(v => passes(v, 'type') && v.raw.type === k).length]).filter(t => t[2] > 0 || kinds.has(t[0])),
    view: Object.fromEntries(['all', 'live', 'opening'].map(id => [id, views.filter(v => passes(v, 'view') && (id === 'all' || v.state === id)).length])),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [views, view, kinds, sectors, firmsSel, locs, filter])
  const activeFilters = kinds.size + sectors.size + firmsSel.size + locs.size + (view !== 'all' ? 1 : 0)
  const clearFilters = () => { setKinds(new Set()); setSectors(new Set()); setFirmsSel(new Set()); setLocs(new Set()); setView('all'); setFilter('') }
  const flip = (set, setter) => k => setter(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n })
  const rows = useMemo(() => {
    const far = 8.64e15
    let list = views.filter(v => passes(v))
    const by = f => (a, b) => { const x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0 }
    const dl = v => (v.deadline ? parseDate(v.deadline).getTime() : far)
    const op = v => v.opensAt ?? far
    if (sort === 'closing') list = [...list].sort(by(dl))
    else if (sort === 'opening') list = [...list].sort(by(op))
    else if (sort === 'firm') list = [...list].sort(by(v => v.firm.toLowerCase()))
    else list = [...list].sort((a, b) => (a.state === 'live' ? 0 : 1) - (b.state === 'live' ? 0 : 1) || (a.state === 'live' ? dl(a) - dl(b) : op(a) - op(b)))
    return list
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [views, view, kinds, sectors, firmsSel, locs, filter, sort])
  const selected = rows.find(v => v.id === sel) || null

  useEffect(() => {
    if (tab === 'tracker' && sel) requestAnimationFrame(() => document.getElementById('opt-' + sel)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }, [sel, tab])
  const onListKey = e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const cur = document.activeElement?.id?.replace('opt-', '')
    const i = Math.max(0, rows.findIndex(v => v.id === cur))
    const n = rows[Math.min(rows.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]
    if (n) document.getElementById('opt-' + n.id)?.focus()
  }

  const first = (profile?.full_name || '').trim().split(/\s+/)[0]
  const initial = letter(profile?.full_name || session?.user.email || 'Preview')
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  const nApps = data?.applications.length ?? 0
  const nWatch = data?.watched.size ?? 0
  const tabs = [['tracker', 'Tracker', counts.all], ['applications', 'Applications', nApps], ['firms', 'Watchlist', nWatch]]
  const tabIndex = Math.max(0, tabs.findIndex(t => t[0] === tab))

  return (
    <div className="icd ia" data-icd-theme="graphite">
      <div className="icd-foil" aria-hidden="true"><div className="ss-foil-static" style={{ position: 'absolute', inset: 0 }} /></div>
      <main className="icd-wrap">
        <div className="ic-snap ia-frame icd-frame">
          <div className="ic-top icd-top">
            <a className="ic-brand icd-brand" href={SIGNIN_URL} aria-label="StudyStyle: all your apps">
              <svg viewBox="0 0 120 120" width="20" height="20" aria-hidden="true" className="sm"><rect className="sm-t sm-tr" x="64" y="10" width="46" height="46" rx="13" /><rect className="sm-t sm-br" x="64" y="64" width="46" height="46" rx="13" /><rect className="sm-t sm-l" x="10" y="10" width="46" height="100" rx="13" /></svg>
              <b>StudyStyle</b>
            </a>
            <form className="ic-search icd-search" role="search" onSubmit={e => { e.preventDefault(); setTab('tracker') }}>
              <span aria-hidden="true" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: CRAB }} />
              <input ref={searchRef} placeholder="Search a firm or role…  ( / )" autoComplete="off" spellCheck="false" aria-label="Search firms and roles"
                value={filter} onChange={e => { setFilter(e.target.value); setTab('tracker') }} />
            </form>
            <span className="ic-date">{today}</span>
            <button type="button" className="icd-help-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => { setHelp(h => !h); setMenu(false) }}>?</button>
            <div className="icd-profile">
              <button type="button" className="ic-avatar icd-profile-btn" aria-label="Your account" aria-haspopup="dialog" aria-expanded={menu} title="Your account" onClick={() => { setMenu(m => !m); setHelp(false) }}><span aria-hidden="true">{initial}</span></button>
              {menu && (
                <div className="icd-theme-pop" role="dialog" aria-label="Your account">
                  <h3>{profile?.full_name || (preview ? 'Preview' : 'Your account')}{profile?.is_admin ? ' · admin' : ''}</h3>
                  <p>{session ? session.user.email : 'Preview mode: sample data, nothing is saved'}</p>
                  <div role="group">
                    <a className="icd-theme-opt" href={SIGNIN_URL}><span><b>All StudyStyle apps</b><small>Back to your apps</small></span></a>
                    {session
                      ? <button type="button" className="icd-theme-opt" onClick={() => supabase.auth.signOut()}><span><b>Sign out</b><small>Sign out of StudyStyle</small></span></button>
                      : <a className="icd-theme-opt" href={SIGNIN_URL}><span><b>Sign in</b><small>Use your real account</small></span></a>}
                  </div>
                </div>
              )}
              {help && (
                <div className="icd-theme-pop" role="dialog" aria-label="Keyboard shortcuts">
                  <h3>Keyboard shortcuts</h3>
                  <p>/ search · ↑ ↓ move through roles · Esc close this</p>
                </div>
              )}
            </div>
          </div>

          <div className="icd-body">
            <div className="ic-app icd-app icd-content">
              <div className="icd-main">
                <header className="ic-head icd-head">
                  <div className="ic-titles">
                    <h1>InternCrawl</h1>
                    <span>Openings straight from employers' own careers sites, checked every day</span>
                  </div>
                  <span className="ic-pill icd-sync" role="status">{preview ? 'Preview: sample data' : busy ? 'Saving…' : error ? 'Needs attention' : data ? 'Everything synced' : 'Loading…'}</span>
                  <button type="button" className="icd-add-btn icd-btn-mid" aria-label="Add a role you found yourself" onClick={() => setAdding(true)}><span>+</span>Add</button>
                </header>

                {error && <p className="icd-srcline" role="alert" style={{ color: '#b3261e' }}>{error}</p>}

                <div className="icd-tabs" role="tablist" aria-label="InternCrawl views" style={{ '--n': tabs.length, '--i': tabIndex }}>
                  <span className="icd-tabs-pill" aria-hidden="true" />
                  {tabs.map(([id, label, n]) => (
                    <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
                      {label}<em>{n}</em>
                    </button>
                  ))}
                </div>

                {tab === 'tracker' && (
                  <div id="panel-tracker" role="tabpanel" aria-labelledby="tab-tracker" className="icd-panel">
                    <div className="ft-layout">
                      <aside className="ft-side" aria-label="Filters">
                        <button type="button" className="ft-clear" disabled={!activeFilters} onClick={clearFilters}>Clear all filters{activeFilters ? ` (${activeFilters})` : ''}</button>
                        <FacetGroup title="Status" open={open.status} onToggle={() => setOpen(o => ({ ...o, status: !o.status }))}>
                          {[['all', 'All'], ['live', 'Live'], ['opening', 'Opening soon']].map(([id, label]) => (
                            <FacetOpt key={id} on={view === id} count={facets.view[id]} onClick={() => setView(id)}>{label}</FacetOpt>
                          ))}
                        </FacetGroup>
                        <FacetGroup title="Job types" open={open.type} onToggle={() => setOpen(o => ({ ...o, type: !o.type }))}>
                          <FacetOpt on={!kinds.size} onClick={() => setKinds(new Set())}>All</FacetOpt>
                          {facets.type.map(([k, label, n]) => <FacetOpt key={k} on={kinds.has(k)} count={n} onClick={() => flip(kinds, setKinds)(k)}>{label}</FacetOpt>)}
                        </FacetGroup>
                        <FacetGroup title="Sectors" open={open.sector} onToggle={() => setOpen(o => ({ ...o, sector: !o.sector }))}>
                          <FacetOpt on={!sectors.size} onClick={() => setSectors(new Set())}>All</FacetOpt>
                          {facets.sector.map(([k, n]) => <FacetOpt key={k} on={sectors.has(k)} count={n} onClick={() => flip(sectors, setSectors)(k)}>{k}</FacetOpt>)}
                        </FacetGroup>
                        <FacetGroup title="Employers" open={open.firm} onToggle={() => setOpen(o => ({ ...o, firm: !o.firm }))}>
                          <FacetOpt on={!firmsSel.size} onClick={() => setFirmsSel(new Set())}>All</FacetOpt>
                          {facets.firm.map(([k, n]) => <FacetOpt key={k} on={firmsSel.has(k)} count={n} onClick={() => flip(firmsSel, setFirmsSel)(k)}>{k}</FacetOpt>)}
                        </FacetGroup>
                        <FacetGroup title="Locations" open={open.loc} onToggle={() => setOpen(o => ({ ...o, loc: !o.loc }))}>
                          <FacetOpt on={!locs.size} onClick={() => setLocs(new Set())}>All</FacetOpt>
                          {facets.loc.map(([k, n]) => <FacetOpt key={k} on={locs.has(k)} count={n} onClick={() => flip(locs, setLocs)(k)}>{k}</FacetOpt>)}
                        </FacetGroup>
                      </aside>

                      <section className="ft-results" aria-label="Roles">
                        <div className="ft-bar">
                          <p className="ft-count" role="status"><b>{rows.length}</b> {rows.length === 1 ? 'role' : 'roles'}</p>
                          <label className="icd-sort"><span className="sr-only">Sort roles</span>
                            <select value={sort} onChange={e => setSort(e.target.value)}>
                              <option value="recommended">Recommended</option><option value="closing">Closing soonest</option>
                              <option value="opening">Opening soonest</option><option value="firm">Firm A–Z</option>
                            </select>
                          </label>
                        </div>
                        {data && rows.length === 0 && <p className="icd-bcol-empty" style={{ padding: 18 }}>{views.length ? 'No roles match those filters.' : 'No roles have been added yet.'}</p>}
                        <ul className="ft-list" onKeyDown={onListKey}>
                          {rows.map(v => {
                            const d = dateCell(v, now)
                            const watched = data.watched.has(v.firmId)
                            const isOpen = selected?.id === v.id
                            return (
                              <li key={v.id} className={'ft-item' + (isOpen ? ' is-open' : '')}>
                                <div id={'opt-' + v.id} role="button" tabIndex={0} aria-expanded={isOpen} aria-controls={'det-' + v.id} className={'icd-row ft-row' + (isOpen ? ' is-sel' : '')}
                                  onClick={() => setSel(isOpen ? null : v.id)}
                                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(isOpen ? null : v.id) } }}>
                                  <span className="icd-row-t"><b>{v.firm}</b><span>{v.position}</span></span>
                                  <span className="icd-c-kind">{v.kind}</span>
                                  <span className="icd-c-st"><strong className={v.state === 'live' ? 'is-livet' : 'is-opent'}>{v.state === 'live' ? 'Live' : 'Opening soon'}</strong></span>
                                  <span className="icd-c-date">{d.hot ? <strong className="is-soon">{d.text}</strong> : <span>{d.text}</span>}</span>
                                  <span className="icd-c-star">
                                    <button type="button" className="icd-star" aria-pressed={watched} tabIndex={-1} disabled={busy} aria-label={watched ? `Stop watching ${v.firm}` : `Save ${v.firm} to your watchlist`} title={watched ? 'On your watchlist' : 'Save to your watchlist'}
                                      onClick={e => { e.stopPropagation(); toggleWatch(v.firmId, v.firm) }}>
                                      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.5l6.1-.7z" fill={watched ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
                                    </button>
                                  </span>
                                  <span className="ft-chev" aria-hidden="true"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 8l5 5 5-5" /></svg></span>
                                </div>
                                {isOpen && (
                                  <div id={'det-' + v.id} className="ft-drop">
                                    <Detail v={v} now={now} app={appByRole.get(v.id)} watched={watched} busy={busy}
                                      asked={asked === v.id} onAsk={() => setAsked(v.id)} onNo={() => setAsked(null)}
                                      onApplied={() => { setAsked(null); markApplied(v.id) }} onRemove={() => removeApp(appByRole.get(v.id).id)} onWatch={() => toggleWatch(v.firmId, v.firm)} />
                                  </div>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    </div>
                  </div>
                )}

                {tab === 'applications' && (
                  <div id="panel-applications" role="tabpanel" aria-labelledby="tab-applications" className="icd-panel">
                    {nApps === 0 ? (
                      <div className="icd-board-empty">
                        <h2>No applications yet</h2>
                        <p>When you apply for a role, mark it applied from the Tracker and it will show up here. You can also add one you found yourself.</p>
                        <button type="button" className="icd-btn-mid" onClick={() => setTab('tracker')}>Go to Tracker</button>
                      </div>
                    ) : (
                      <div className="icd-board" role="group" aria-label="Applications by stage">
                        {COLS.map(c => {
                          const cards = data.applications.filter(a => colOf(a.stage) === c.id)
                          const rej = c.id === 'rejected'
                          return (
                            <section key={c.id} className={'icd-bcol' + (rej ? ' is-rej' : '') + (over === c.id ? ' is-over' : '')} aria-label={`${c.label}, ${cards.length}`} data-stage={c.id}
                              onDragOver={e => { e.preventDefault(); setOver(c.id) }} onDragLeave={() => setOver(null)}
                              onDrop={e => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); const a = data.applications.find(x => x.id === id); if (a && colOf(a.stage) !== c.id) setStage(id, c.db) }}>
                              {rej ? (
                                <h3><button type="button" aria-expanded={showRej} onClick={() => setShowRej(s => !s)}>{c.label} <em>{cards.length}</em><span aria-hidden="true">›</span></button></h3>
                              ) : (
                                <h3>{c.label} <em>{cards.length}</em></h3>
                              )}
                              {c.prep && (
                                <a className="icd-prep-link" data-stage={c.id} href={c.prep[1]} target="_blank" rel="noopener noreferrer"><span><b>{c.prep[0]}</b></span>
                                  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 14L14 6M7 6h7v7" /></svg></a>
                              )}
                              {(!rej || showRej) && (
                                <div className="icd-bcol-in">
                                  {cards.length === 0 && <p className="icd-bcol-empty">Drop a card here</p>}
                                  {cards.map(a => {
                                    const r = a.role_id ? rolesById.get(a.role_id) : null
                                    const v = r ? viewRole(r, data.history, now) : null
                                    const firm = v?.firm || a.firm_name || 'Employer'
                                    const pos = v?.position || a.title || 'Role'
                                    const dl = v ? closesText(v).replace(/^Closes /, '') : a.deadline_type === 'rolling' ? 'Rolling' : a.deadline ? fmt(a.deadline) : 'Not listed'
                                    const since = a.applied_on ? Math.round((startOfToday() - parseDate(a.applied_on)) / DAY) : null
                                    return (
                                      <article key={a.id} className={'icd-bcard bc-click' + (sel === a.role_id && a.role_id ? ' is-sel' : '')} draggable tabIndex={0} role="link" aria-label={`${firm}, ${pos}. Open this application`}
                                        onDragStart={e => e.dataTransfer.setData('text/plain', a.id)}
                                        onClick={() => openApp(a)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) openApp(a) }}>
                                        <div className="bc-title"><b>{firm}</b><span>{pos}</span></div>
                                        <button type="button" className="bc-del" aria-label={`Remove ${firm} ${pos} from your applications`} title="Remove" disabled={busy}
                                          onClick={e => { e.stopPropagation(); removeApp(a.id) }} onKeyDown={e => e.stopPropagation()}>
                                          <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6M8.5 9v4M11.5 9v4" /></svg>
                                        </button>
                                        <dl>
                                          <div><dt>Next deadline</dt><dd>{dl}</dd></div>
                                          <div><dt>Applied</dt><dd>{since === null ? '—' : since === 0 ? 'Today' : `${since}d ago`}</dd></div>
                                        </dl>
                                        <label className="icd-bmove" onClick={e => e.stopPropagation()}><span className="sr-only">Move {firm} {pos} to stage</span>
                                          <select value={colOf(a.stage)} disabled={busy} onChange={e => setStage(a.id, dbOf(e.target.value))}>
                                            {COLS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                                          </select>
                                        </label>
                                      </article>
                                    )
                                  })}
                                </div>
                              )}
                            </section>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'firms' && data && (
                  <div id="panel-firms" role="tabpanel" aria-labelledby="tab-firms" className="icd-panel">
                    <FirmsTable data={data} now={now} busy={busy} onWatch={toggleWatch} goTracker={() => setTab('tracker')} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      {toast && (
        <div className="icd-toast" role="status"><span>{toast}</span>
          <button type="button" onClick={() => { setTab('firms'); setToast(null) }}>View watchlist</button>
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>×</button>
        </div>
      )}
      <AddRole open={adding} onClose={() => setAdding(false)} onSave={addOwn} />
    </div>
  )
}

function FacetGroup({ title, open, onToggle, children }) {
  return (
    <section className="ft-group">
      <button type="button" className="ft-gh" aria-expanded={open} onClick={onToggle}>
        <span>{title}</span>
        <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: open ? 'none' : 'rotate(-90deg)' }}><path d="M4 7l6 6 6-6" /></svg>
      </button>
      {open && <div className="ft-opts">{children}</div>}
    </section>
  )
}
function FacetOpt({ on, count, onClick, children }) {
  return (
    <button type="button" className={'ft-opt' + (on ? ' is-on' : '')} aria-pressed={on} onClick={onClick}>
      <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>
      <span>{children}{count != null ? <em> ({count})</em> : null}</span>
    </button>
  )
}

function Detail({ v, now, app, watched, busy, asked, onAsk, onNo, onApplied, onWatch, onRemove }) {
  const kf = ['applied', 'test', 'hirevue', 'assessment', 'offer']
  const labels = { test: 'Online test', hirevue: 'Interview', assessment: 'Assessment' }
  const cur = app ? kf.indexOf(colOf(app.stage)) : -1
  const applied = !!app && app.stage !== 'saved'
  const info = [
    ...(v.lastYear ? [['Last year opened', v.lastYear]] : []),
    ['Deadline', v.state === 'opening' && !v.deadline && v.deadlineType === 'fixed' ? 'Not listed' : closesText(v).replace(/^Closes /, '')],
    ['Role type', v.kind],
  ]
  return (
    <div className="ic-detail icd-detail">
      <div className="ia icd-ia">
        <div className="ic-who">
          <span className="ic-logo" aria-hidden="true">{letter(v.firm)}</span>
          <div><b>{v.firm}</b><p className="icd-next">{nextLine(v, applied ? app : null)}</p><span>{v.position}{v.location ? ` · ${v.location}` : ''}</span></div>
          {applied ? <span className="icd-pill is-done">Applied ✓</span> : v.state === 'live' ? <span className="icd-pill is-live">Live now</span> : <span className="icd-pill">Opening soon</span>}
        </div>

        {v.state === 'opening' && !applied && (
          <div className="ia-opens">
            <div className="ia-opens-text">
              {v.opensAt ? (
                <div className="ia-count" role="timer">{countdown(v.opensAt - now).map(([n, u]) => <div key={u}><b>{n}</b><span>{u}</span></div>)}</div>
              ) : <h5 aria-level="3">Opening date not listed</h5>}
            </div>
            <div className="icd-go-btns">
              {v.link && <button type="button" className="icd-btn-or" onClick={() => window.open(v.link, '_blank', 'noopener,noreferrer')}>View application</button>}
              {watched
                ? <span className="icd-onlist" role="status"><svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>On your watchlist</span>
                : <button type="button" className="icd-btn-mid" disabled={busy} onClick={onWatch}>Add to watchlist</button>}
            </div>
          </div>
        )}

        {v.state === 'live' && !applied && (
          <div className="ic-go">
            <div className="ic-go-text"><h5 aria-level="3">It's live. Go now.</h5><span>{asked ? 'Back from their site?' : closesText(v)}</span></div>
            <div className="icd-go-btns">
              {asked ? (
                <>
                  <b>Did you apply?</b>
                  <div><button type="button" className="icd-btn-mid" disabled={busy} onClick={onApplied}>Yes, I applied</button><button type="button" className="icd-btn-soft" onClick={onNo}>Not yet</button></div>
                </>
              ) : v.link ? (
                <button type="button" className="icd-btn-or icd-lg" onClick={() => { window.open(v.link, '_blank', 'noopener,noreferrer'); onAsk() }}>Apply now</button>
              ) : <span className="ic-note">No application link yet</span>}
            </div>
          </div>
        )}

        {applied && (
          <div className="ia-opens ia-applied-block" role="status"><div className="ia-opens-text"><h5 aria-level="3">Applied ✓</h5>
            <span>{app.stage === 'applied' ? "Next up: online test. We'll keep you posted." : `Current stage: ${COLS.find(c => c.db === app.stage)?.label}`}</span></div></div>
        )}

        {app && <button type="button" className="ic-remove" disabled={busy} onClick={onRemove}>Remove from my applications</button>}

        {(v.source || v.checked) && (
          <p className="icd-srcline">{v.checked ? `Checked ${fmt(v.checked)}` : ''}{v.checked && v.source ? ' · ' : ''}{v.source}</p>
        )}
        {v.state === 'opening' && v.expected && <p className="icd-srcline">This date is expected, not confirmed by the firm.</p>}

        <div className="ic-facts">{info.map(([k, val]) => <div key={k}><span>{k}</span><b>{val}</b></div>)}</div>

        <div className="ic-prep">
          <div>
            <h6 aria-level="3">After you apply</h6>
            <p className={'ic-stages' + (applied ? ' is-applied' : '')}>
              {['test', 'hirevue', 'assessment'].map((s, i) => (
                <span key={s}>{i > 0 && <em aria-hidden="true">→</em>}<b className={cur === kf.indexOf(s) ? 'is-cur' : cur === 0 && i === 0 ? 'is-next' : ''}>{labels[s]}</b></span>
              ))}
            </p>
            <span className="ic-note">We track each stage once you tell us you've applied.</span>
            <div className="icd-prep-area" aria-label="Preparation">
              {COLS.filter(c => c.prep).map(c => (
                <a key={c.id} className="icd-prep-link ft-prep" data-stage={c.id === 'test' ? 'test' : c.id} href={c.prep[1]} target="_blank" rel="noopener noreferrer"><span><b>{c.prep[0]}</b></span>
                  <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 14L14 6M7 6h7v7" /></svg></a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function FirmsTable({ data, now, busy, onWatch, goTracker }) {
  const rowsFor = firms => firms.map(f => {
    const rs = data.roles.filter(r => r.firm_id === f.id && r.status !== 'closed')
    const live = rs.filter(r => r.status === 'live').length
    const soon = rs.filter(r => r.status === 'opening_soon').length
    const last = rs.map(r => r.last_checked_on).filter(Boolean).sort().pop()
    return { f, live, soon, last }
  })
  const mine = rowsFor(data.firms.filter(f => data.watched.has(f.id)))
  const others = rowsFor(data.firms.filter(f => !data.watched.has(f.id)))
  const table = (list, watching) => (
    <div className="icd-firms-wrap">
      <table className="icd-ftable">
        <caption className="sr-only">{watching ? 'Firms you watch' : 'Firms you can watch'}</caption>
        <thead><tr><th scope="col">Firm</th><th scope="col">Careers page</th><th scope="col">Last checked</th><th scope="col">Matching roles</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {list.map(({ f, live, soon, last }) => (
            <tr key={f.id}>
              <th scope="row"><span className="ic-logo" aria-hidden="true">{letter(f.name)}</span><b>{f.name}</b></th>
              <td>{safeUrl(f.careers_url) ? <a className="icd-link" href={safeUrl(f.careers_url)} target="_blank" rel="noopener noreferrer">{host(f.careers_url)} ↗</a> : '—'}</td>
              <td>{last ? fmt(last) : 'Not yet'}</td>
              <td>{live + soon === 0 ? '—' : <>{live > 0 && <span className="icd-cnt is-live">{live} Live</span>} {soon > 0 && <span className="icd-cnt">{soon} Opening soon</span>}</>}</td>
              <td><span className="icd-st is-ok">{watching ? 'OK' : 'Not watching'}</span></td>
              <td className="icd-fact">
                {watching
                  ? <button type="button" className="icd-btn-ghost icd-sm" disabled={busy} onClick={() => onWatch(f.id, f.name)}>Stop watching</button>
                  : <button type="button" className="icd-btn-soft icd-sm" disabled={busy} onClick={() => onWatch(f.id, f.name)}>Watch</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  return (
    <>
      {mine.length === 0 ? (
        <div className="icd-board-empty">
          <h2>You aren't watching any firms yet</h2>
          <p>Star a role in the Tracker, or watch a firm below, and we'll tell you when it opens.</p>
          <button type="button" className="icd-btn-mid" onClick={goTracker}>Go to Tracker</button>
        </div>
      ) : table(mine, true)}
      {others.length > 0 && <><h2 className="ic-more-h">More firms</h2>{table(others, false)}</>}
    </>
  )
}
