import FirmLogo from './FirmLogo.jsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase as realDb } from './supabase.js'
import { previewDb } from './lib/previewClient.js'
import { isoToday, safeUrl, parseDate, startOfToday, TYPE_LABEL } from './lib/format.js'
import { CRAB } from './artifact/crab.js'
import AddRole from './components/AddRole.jsx'
import './artifact/artifact.css'
import './artifact/overrides.css'

const SIGNIN_URL = import.meta.env.VITE_STUDYSTYLE_SIGNIN_URL || '/signin/'
// "*" so newer columns (cv_requirement, eligibility, ...) come through once their
// migration has run, without breaking the page before it has.
const ROLE_COLUMNS = '*, firms(id, name, sector, careers_url, logo_url)'

// Board stages (the design's names) <-> database stages.
const COLS = [
  { id: 'applied', db: 'applied', label: 'Applied' },
  { id: 'test', db: 'online_test', label: 'Online test', prep: ['Online test practice', '/apps/test-prep'] },
  { id: 'hirevue', db: 'video_interview', label: 'Interview', prep: ['Interview practice', '/apps/interview-prep'] },
  { id: 'assessment', db: 'assessment_centre', label: 'Assessment', prep: ['Assessment centre prep', '/apps/assessment-prep'] },
  { id: 'outcome', db: 'outcome', label: 'Outcome' },
]
// Offer and rejected live in the Outcome column, picked from its Result drop-down.
const OUTCOME = ['outcome', 'offer', 'rejected']
const colOf = dbStage => (OUTCOME.includes(dbStage) ? 'outcome' : (COLS.find(c => c.db === dbStage) || COLS[0]).id)
const dbOf = id => COLS.find(c => c.id === id).db
const KINDS = [['summer_internship', 'Summer internship'], ['off_cycle', 'Off-cycle internship'], ['placement', 'Placement'], ['spring_week', 'Spring week'], ['insight', 'Insight'], ['graduate', 'Graduate'], ['other', 'Other']]
// "Internships" is a group in the filter: Summer internship and Off-cycle internship sit under it.
const INTERN_SUB = ['summer_internship', 'off_cycle']
// Short names for the small type pill (the filter uses the full names).
const KIND_LABEL = { ...Object.fromEntries(KINDS), summer_internship: 'Internship', off_cycle: 'Off-cycle' }
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY = 86400000

const fmt = s => {
  const d = typeof s === 'string' ? parseDate(s) : s
  if (!d) return ''
  const y = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''
  return `${d.getDate()} ${MON[d.getMonth()]}${y}`
}
const pad = n => String(n).padStart(2, '0')
const isApplied = app => !!app && app.stage !== 'saved'
const letter = name => (name || '?').trim().charAt(0).toUpperCase()

// "Page 1 of 7" with numbered buttons (and … when there are many pages).
function Pager({ page, pages, total, size, onGo }) {
  const nums = []
  for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i)
  const items = []
  nums.forEach((n, i) => { if (i && n - nums[i - 1] > 1) items.push('gap' + n); items.push(n) })
  const from = (page - 1) * size + 1, to = Math.min(total, page * size)
  return (
    <nav className="pg" aria-label="Pages of roles">
      <p className="pg-of" role="status">Page <b>{page}</b> of {pages} <span>· showing {from}–{to} of {total}</span></p>
      <div className="pg-btns">
        <button type="button" className="pg-b pg-step" disabled={page <= 1} onClick={() => onGo(page - 1)}>Previous</button>
        {items.map(n => typeof n === 'string'
          ? <span key={n} className="pg-gap" aria-hidden="true">…</span>
          : <button key={n} type="button" className={'pg-b' + (n === page ? ' is-on' : '')} aria-label={`Page ${n}`} aria-current={n === page ? 'page' : undefined} onClick={() => onGo(n)}>{n}</button>)}
        <button type="button" className="pg-b pg-step" disabled={page >= pages} onClick={() => onGo(page + 1)}>Next</button>
      </div>
    </nav>
  )
}

// One shape for the screens, built from a roles row.
function viewRole(r, history, now) {
  const opensAt = r.opens_on ? parseDate(r.opens_on).getTime() : null
  const state = r.status === 'closed' ? 'closed' : r.status === 'live' ? 'live' : 'opening'
  const past = history
    .filter(h => h.firm_id === r.firm_id && h.opened_on && (!h.type || h.type === r.type))
    .sort((a, b) => (a.title === r.title ? -1 : 0) - (b.title === r.title ? -1 : 0) || b.opened_on.localeCompare(a.opened_on))[0]
  return {
    id: r.id, firmId: r.firm_id, firm: r.firms?.name || 'Employer', logo: r.firms?.logo_url || null, position: r.title,
    location: (r.locations || []).join(', '), kind: KIND_LABEL[r.type] || TYPE_LABEL[r.type] || 'Other', kindKey: r.type,
    state, opensAt, deadline: r.deadline_type === 'fixed' ? r.deadline : null, deadlineType: r.deadline_type,
    expected: r.date_certainty === 'expected', link: safeUrl(r.apply_url), source: r.source_note,
    checked: r.last_checked_on, lastYear: past ? fmt(past.opened_on) : null, raw: r,
    certainty: r.date_certainty || null, eligibility: r.eligibility || null,
    cv: r.cv_requirement, coverLetter: r.cover_letter_requirement, otherReq: r.other_requirements || null,
    offersOut: !!r.offers_out,
    closedAt: r.closed_at ? new Date(r.closed_at).getTime() : null, closedReason: r.closed_reason || null,
    openedAgo: r.opens_on && r.status === 'live' ? Math.max(0, Math.round((startOfToday() - parseDate(r.opens_on)) / DAY)) : null,
    isNew: !!r.opens_on && r.status === 'live' && (startOfToday() - parseDate(r.opens_on)) / DAY <= 3,
  }
}
// The same shape for a role the student added themselves (it lives only in applications).
function viewApp(a) {
  const opensAt = a.opens_on ? parseDate(a.opens_on).getTime() : null
  return {
    id: a.id, firmId: null, firm: a.firm_name || 'Employer', position: a.title || 'Role',
    location: (a.locations || []).join(', '), kind: KIND_LABEL[a.type] || 'Other', kindKey: a.type,
    state: opensAt && opensAt > Date.now() ? 'opening' : 'live', opensAt,
    deadline: a.deadline_type === 'fixed' ? a.deadline : null, deadlineType: a.deadline_type || 'unknown',
    link: safeUrl(a.apply_url), lastYear: null, certainty: null, eligibility: null,
    cv: a.cv_requirement, coverLetter: a.cover_letter_requirement, otherReq: a.other_requirements || null, raw: a,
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
    if (v.opensAt - now <= 0) return { text: 'Opens today' }
    return { text: `Opens ${fmt(new Date(v.opensAt))}` }
  }
  if (v.state === 'closed') return { text: v.closedAt ? fmt(new Date(v.closedAt)) : 'Date not recorded' }
  if (v.deadline) {
    const n = Math.round((parseDate(v.deadline) - startOfToday()) / DAY)
    if (n === 0) return { text: 'Closes today', hot: true }
    if (n === 1) return { text: 'Closes tomorrow', hot: true }
    if (n > 1 && n <= 3) return { text: `Closes in ${n} days`, hot: true }
  }
  return { text: closesText(v) }
}
export default function Dashboard({ session }) {
  const preview = !session
  const supabase = preview ? previewDb : realDb
  const userId = session ? session.user.id : 'preview'
  const [tab, setTab] = useState(() => (window.location.hash.slice(1) === 'applications' ? 'applications' : 'tracker'))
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
  const [page, setPage] = useState(() => Math.max(1, parseInt(new URLSearchParams(window.location.search).get('page'), 10) || 1))
  const [layout, setLayout] = useState(() => { try { return localStorage.getItem('ic-layout') === 'compact' ? 'compact' : 'cards' } catch { return 'cards' } })
  const pickLayout = l => { setLayout(l); try { localStorage.setItem('ic-layout', l) } catch { /* private mode */ } }
  const firstFilterRun = useRef(true)
  const barRef = useRef(null)
  const [kinds, setKinds] = useState(new Set())
  const [sectors, setSectors] = useState(new Set())
  const [firmsSel, setFirmsSel] = useState(new Set())
  const [locs, setLocs] = useState(new Set())
  const [open, setOpen] = useState({ status: true, sector: true, firm: false, loc: true, type: true })
  const [view, setView] = useState('all')
  const [listTab, setListTab] = useState('open') // 'open' (live + opening soon) or 'closed'
  const [dateF, setDateF] = useState('all') // all | recent (opened in the past week) | closing (closes within two weeks)
  const [asked, setAsked] = useState(null) // role the student just went to apply for
  const [modal, setModal] = useState(null) // { roleId } or { appId }: the role panel shown full screen
  const [over, setOver] = useState(null)
  const searchRef = useRef(null)
  const seeded = useRef(false) // job-type filter is pre-set from their sign-up choices only once

  const load = useCallback(async () => {
    const [roles, firms, watch, apps, hist, prof] = await Promise.all([
      supabase.from('roles').select(ROLE_COLUMNS),
      supabase.from('firms').select('id, name, sector, careers_url, logo_url').order('name'),
      supabase.from('watchlist').select('firm_id'),
      supabase.from('applications').select('*').order('created_at', { ascending: false }),
      supabase.from('role_history').select('firm_id, title, type, opened_on, closed_on, year'),
      supabase.from('profiles').select('full_name, is_admin, target_roles').eq('id', userId).single(),
    ])
    const failed = [roles, firms, watch, apps, hist].find(r => r.error)
    if (failed) { setError(`Could not load your data: ${failed.error.message}`); return }
    setError('')
    setProfile(prof.data)
    // Start with the kinds of role they said they want. They can untick or clear it any time.
    if (!seeded.current) {
      seeded.current = true
      const want = (prof.data?.target_roles || []).filter(k => KINDS.some(([key]) => key === k))
      if (want.length) setKinds(new Set(want))
    }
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
  // A watchlist card dragged onto a stage column: record it as an application at that stage.
  const applyAt = (roleId, dbStage) => run(() => {
    const existing = appByRole.get(roleId)
    if (existing) return supabase.from('applications').update({ stage: dbStage, applied_on: existing.applied_on || isoToday() }).eq('id', existing.id)
    return supabase.from('applications').insert({ user_id: userId, role_id: roleId, stage: dbStage, applied_on: isoToday() })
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

  // Admin only (the database rules enforce it too). A trigger in the database writes the role_history row.
  const closeRole = id => run(() => supabase.from('roles').update({ status: 'closed', closed_at: new Date().toISOString(), closed_reason: 'manual' }).eq('id', id))
  const reopenRole = (id, deadline) => run(() => supabase.from('roles').update({ status: 'live', closed_at: null, closed_reason: null, ...(deadline ? { deadline, deadline_type: 'fixed' } : {}) }).eq('id', id))

  // Clicking a card on the board opens the role panel full screen.
  const openApp = a => setModal(a.role_id && rolesById.has(a.role_id) ? { roleId: a.role_id } : { appId: a.id })
  async function addOwn(values) {
    const { error: err } = await supabase.from('applications').insert({ user_id: userId, applied_on: isoToday(), ...values })
    if (err) return err.message
    await load()
    setTab('applications')
    return null
  }

  // ---- Tracker data
  const allViews = useMemo(() => (data?.roles || []).map(r => viewRole(r, data.history, now)), [data, now])
  const views = useMemo(() => allViews.filter(v => v.state !== 'closed'), [allViews])
  // Closed: roles that closed in the last 30 days, plus any closed role whose employer is on the student's
  // watchlist or that they have an application for (those stay visible with no time limit).
  // Older closed roles stay in the database but are not shown.
  const closedViews = useMemo(() => allViews.filter(v => v.state === 'closed' && (
    (v.closedAt != null && now - v.closedAt <= 30 * DAY) || data.watched.has(v.firmId) || appByRole.has(v.id))), [allViews, data, appByRole, now])
  const pool = listTab === 'closed' ? closedViews : views
  const counts = { all: views.length, live: views.filter(v => v.state === 'live').length, opening: views.filter(v => v.state === 'opening').length }
  const isRecent = v => v.state === 'live' && v.openedAgo != null && v.openedAgo <= 7
  const isClosing = v => { if (v.state !== 'live' || !v.deadline) return false; const n = Math.round((parseDate(v.deadline) - startOfToday()) / DAY); return n >= 0 && n <= 14 }
  const sectorOf = v => v.raw.firms?.sector || 'Other'
  const locsOf = v => (v.raw.locations || [])
  const q = filter.trim().toLowerCase()
  // Does a role pass every filter except the one named in `skip`? (used for the counts beside each option)
  const passes = (v, skip) =>
    (skip === 'view' || view === 'all' || v.state === view) &&
    (skip === 'date' || skip === 'view' || dateF === 'all' || (dateF === 'recent' ? isRecent(v) : isClosing(v))) &&
    (skip === 'type' || !kinds.size || kinds.has(v.raw.type)) &&
    (skip === 'sector' || !sectors.size || sectors.has(sectorOf(v))) &&
    (skip === 'firm' || !firmsSel.size || firmsSel.has(v.firm)) &&
    (skip === 'loc' || !locs.size || locsOf(v).some(l => locs.has(l))) &&
    (!q || `${v.firm} ${v.position} ${v.kind} ${v.location}`.toLowerCase().includes(q))
  const facet = (skip, keysOf) => {
    const m = new Map()
    for (const v of pool) if (passes(v, skip)) for (const k of new Set(keysOf(v))) m.set(k, (m.get(k) || 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }
  const facets = useMemo(() => ({
    sector: facet('sector', v => [sectorOf(v)]).sort((a, b) => a[0].localeCompare(b[0])),
    firm: facet('firm', v => [v.firm]).sort((a, b) => a[0].localeCompare(b[0])),
    loc: facet('loc', locsOf).sort((a, b) => a[0].localeCompare(b[0])),
    type: KINDS.map(([k, label]) => [k, label, pool.filter(v => passes(v, 'type') && v.raw.type === k).length]).filter(t => t[2] > 0 || kinds.has(t[0])),
    recent: views.filter(v => passes(v, 'date') && isRecent(v)).length,
    closed: closedViews.filter(v => passes(v, 'view')).length,
    internships: pool.filter(v => passes(v, 'type') && INTERN_SUB.includes(v.raw.type)).length,
    view: Object.fromEntries(['all', 'live', 'opening'].map(id => [id, views.filter(v => passes(v, 'view') && (id === 'all' || v.state === id)).length])),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [pool, views, closedViews, view, dateF, kinds, sectors, firmsSel, locs, filter])
  const activeFilters = kinds.size + sectors.size + firmsSel.size + locs.size + (view !== 'all' ? 1 : 0) + (dateF !== 'all' ? 1 : 0) + (listTab === 'closed' ? 1 : 0)
  const clearFilters = () => { setKinds(new Set()); setSectors(new Set()); setFirmsSel(new Set()); setLocs(new Set()); setView('all'); setDateF('all'); setFilter(''); setListTab('open'); setSel(null) }
  const switchList = id => { setListTab(id); setSel(null); setView('all'); setDateF('all') }
  const flip = (set, setter) => k => setter(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n })
  const rows = useMemo(() => {
    const far = 8.64e15
    let list = pool.filter(v => passes(v))
    const by = f => (a, b) => { const x = f(a), y = f(b); return x < y ? -1 : x > y ? 1 : 0 }
    const dl = v => (v.deadline ? parseDate(v.deadline).getTime() : far)
    const op = v => v.opensAt ?? far
    if (listTab === 'closed') list = [...list].sort((a, b) => (b.closedAt ?? -1) - (a.closedAt ?? -1))
    else if (sort === 'closing') list = [...list].sort(by(dl))
    else if (sort === 'opening') list = [...list].sort(by(op))
    else if (sort === 'newest') list = [...list].sort((a, b) => (b.opensAt && b.state === 'live' ? b.opensAt : -1) - (a.opensAt && a.state === 'live' ? a.opensAt : -1))
    else if (sort === 'firm') list = [...list].sort(by(v => v.firm.toLowerCase()))
    else list = [...list].sort((a, b) => (a.offersOut ? 1 : 0) - (b.offersOut ? 1 : 0) || (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || (a.state === 'live' ? 0 : 1) - (b.state === 'live' ? 0 : 1) || (a.state === 'live' ? dl(a) - dl(b) : op(a) - op(b)))
    return list
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, listTab, view, dateF, kinds, sectors, firmsSel, locs, filter, sort])
  const PAGE_SIZE = layout === 'compact' ? 25 : 10
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const curPage = Math.min(page, pages)
  const pageRows = rows.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE)
  const selected = rows.find(v => v.id === sel) || null
  // A new search or filter starts again at page 1; the page number lives in the address so a refresh keeps your place.
  useEffect(() => { if (firstFilterRun.current) { firstFilterRun.current = false; return } setPage(1) }, [listTab, view, dateF, kinds, sectors, firmsSel, locs, filter, sort, layout])
  useEffect(() => {
    const u = new URL(window.location.href)
    if (curPage > 1) u.searchParams.set('page', String(curPage)); else u.searchParams.delete('page')
    if (u.href !== window.location.href) history.replaceState(null, '', u)
  }, [curPage])
  // If a role is opened from somewhere else, jump to the page it is on.
  useEffect(() => { const i = rows.findIndex(v => v.id === sel); if (i >= 0) setPage(Math.floor(i / PAGE_SIZE) + 1) }, [sel]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!sel) return; const h = e => { if (e.key === 'Escape' && !document.querySelector('[role=dialog]')) setSel(null) }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [sel])
  const goPage = n => { setPage(n); setSel(null); requestAnimationFrame(() => barRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })) }

  // ---- Applications board: roles from watched firms not yet applied for (plus anything saved).
  const watchItems = useMemo(() => {
    if (!data) return []
    const seen = new Set()
    const out = []
    for (const v of views) if (data.watched.has(v.firmId) && !isApplied(appByRole.get(v.id))) { out.push(v); seen.add(v.id) }
    for (const a of data.applications) if (a.stage === 'saved' && a.role_id && !seen.has(a.role_id) && rolesById.has(a.role_id)) out.push(viewRole(rolesById.get(a.role_id), data.history, now))
    return out
  }, [data, views, appByRole, rolesById, now])
  const modalApp = modal ? (modal.roleId ? appByRole.get(modal.roleId) : data?.applications.find(a => a.id === modal.appId)) : null
  const modalView = !modal || !data ? null
    : modal.roleId ? (rolesById.has(modal.roleId) ? viewRole(rolesById.get(modal.roleId), data.history, now) : null)
      : modalApp ? viewApp(modalApp) : null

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
  const nApps = data?.applications.filter(a => a.stage !== 'saved').length ?? 0
  const tabs = [['tracker', 'Tracker', counts.all], ['applications', 'Applications', nApps]]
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
                    {profile?.is_admin && <a className="icd-theme-opt" href={preview ? 'admin.html?mock' : 'admin.html'}><span><b>Admin</b><small>Roles, employers, closed roles, sign-ups</small></span></a>}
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
                    <h1>Intern<span className="ic-crawl">Crawl</span></h1>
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
                          {[['all', 'All'], ['live', 'Live'], ['recent', 'Opened recently']].map(([id, label]) => (
                            <FacetOpt key={id} on={listTab === 'open' && (id === 'recent' ? dateF === 'recent' : view === id && dateF !== 'recent')} count={id === 'recent' ? facets.recent : facets.view[id]}
                              onClick={() => { setListTab('open'); setSel(null); if (id === 'recent') { setView('all'); setDateF(dateF === 'recent' && listTab === 'open' ? 'all' : 'recent') } else { setView(id); setDateF('all') } }}>{label}</FacetOpt>
                          ))}
                          <FacetOpt on={listTab === 'closed'} count={facets.closed} onClick={() => switchList('closed')}>Closed</FacetOpt>
                        </FacetGroup>
                        <FacetGroup title="Job types" open={open.type} onToggle={() => setOpen(o => ({ ...o, type: !o.type }))}>
                          <FacetOpt on={!kinds.size} onClick={() => setKinds(new Set())}>All</FacetOpt>
                          {facets.internships > 0 && (
                            <FacetOpt on={INTERN_SUB.every(k => kinds.has(k))} count={facets.internships}
                              onClick={() => setKinds(prev => { const n = new Set(prev); const all = INTERN_SUB.every(k => n.has(k)); INTERN_SUB.forEach(k => (all ? n.delete(k) : n.add(k))); return n })}>Internships</FacetOpt>
                          )}
                          {facets.type.filter(t => INTERN_SUB.includes(t[0])).map(([k, label, n]) => (
                            <div className="ft-sub" key={k}><FacetOpt on={kinds.has(k)} count={n} onClick={() => flip(kinds, setKinds)(k)}>{label}</FacetOpt></div>
                          ))}
                          {facets.type.filter(t => !INTERN_SUB.includes(t[0])).map(([k, label, n]) => <FacetOpt key={k} on={kinds.has(k)} count={n} onClick={() => flip(kinds, setKinds)(k)}>{label}</FacetOpt>)}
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
                        <div className="ft-bar" ref={barRef}>
                          <p className="ft-count" role="status"><b>{rows.length}</b> {rows.length === 1 ? 'role' : 'roles'}</p>
                          <div className="lay" role="group" aria-label="Layout">
                            <button type="button" className={'lay-b' + (layout === 'cards' ? ' is-on' : '')} aria-pressed={layout === 'cards'} onClick={() => pickLayout('cards')}>
                              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="15" height="6" rx="1.5" /><rect x="2.5" y="11.5" width="15" height="6" rx="1.5" /></svg>Cards</button>
                            <button type="button" className={'lay-b' + (layout === 'compact' ? ' is-on' : '')} aria-pressed={layout === 'compact'} onClick={() => pickLayout('compact')}>
                              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" /></svg>Compact</button>
                          </div>
                          {listTab === 'open' && <label className="icd-sort"><span className="sr-only">Filter by date</span>
                            <select value={dateF} onChange={e => setDateF(e.target.value)}><option value="all">Any date</option><option value="recent">Opened recently</option><option value="closing">Closing soon</option></select>
                          </label>}
                          {listTab === 'open' && <label className="icd-sort"><span className="sr-only">Sort roles</span>
                            <select value={sort} onChange={e => setSort(e.target.value)}>
                              <option value="recommended">Recommended</option><option value="newest">Recently opened</option><option value="closing">Closing soonest</option>
                              <option value="opening">Opening soonest</option><option value="firm">Firm A–Z</option>
                            </select>
                          </label>}
                        </div>
                        {data && rows.length === 0 && <p className="icd-bcol-empty" style={{ padding: 18 }}>{pool.length ? 'No roles match those filters.' : listTab === 'closed' ? 'No closed roles to show. Roles stay here for 30 days after they close, or for as long as you watch the employer or have applied.' : 'No roles have been added yet.'}</p>}
                        {layout === 'compact' && (
                          <div className="icd-lhead ft-lhead" aria-hidden="true">
                            <span>Role</span><span>Type</span><span>Status</span><span>Date</span><span>Link</span><span className="icd-lh-star">Watch</span><span />
                          </div>
                        )}
                        <ul className={'ft-list' + (layout === 'cards' ? ' pc-list' : '')} onKeyDown={onListKey}>
                          {pageRows.map(v => {
                            const d = dateCell(v, now)
                            const watched = data.watched.has(v.firmId)
                            const isOpen = selected?.id === v.id
                            const app = appByRole.get(v.id)
                            const [stClass, stText] = isApplied(app) ? ['is-appt', 'Applied'] : v.state === 'closed' ? ['is-closedt', 'Closed'] : v.state === 'live' ? ['is-livet', 'Live'] : ['is-opent', 'Opening soon']
                            if (layout === 'compact') return (
                              <li key={v.id} className={'ft-item' + (isOpen ? ' is-open' : '')}>
                                <div id={'opt-' + v.id} role="button" tabIndex={0} aria-expanded={isOpen} aria-controls={'det-' + v.id} className={'icd-row ft-row' + (isOpen ? ' is-sel' : '')}
                                  onClick={() => setSel(isOpen ? null : v.id)}
                                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(isOpen ? null : v.id) } }}>
                                  <span className="icd-row-t cp-t">
                                    <FirmLogo className="cp-logo" name={v.firm} url={v.logo} />
                                    <span className="cp-tx"><b>{v.firm}{v.isNew && <em className="new-tag">New</em>}{v.offersOut && <em className="offers-tag">Offers out</em>}</b><span>{v.position}</span></span>
                                  </span>
                                  <span className="icd-c-kind"><span className="ft-kind" data-kind={v.kindKey}>{v.kind}</span></span>
                                  <span className="icd-c-st"><strong className={stClass}>{stText}</strong></span>
                                  <span className="icd-c-date"><span>{d.text}</span>{v.openedAgo != null && <small className="opened-ago">{v.openedAgo === 0 ? 'Opened today' : v.openedAgo === 1 ? 'Opened yesterday' : `Opened ${v.openedAgo} days ago`}</small>}</span>
                                  <span className="icd-c-go">
                                    {v.link && v.state !== 'closed' && <a className="icd-link" href={v.link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${v.firm} ${v.position} on their site`}
                                      onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>View ↗</a>}
                                  </span>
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
                                    <RolePanel inline v={v} now={now} app={app} busy={busy} isAdmin={!!profile?.is_admin} onCloseRole={closeRole} onReopenRole={reopenRole}
                                      asked={asked === v.id} onAsk={() => setAsked(v.id)} onNo={() => setAsked(null)}
                                      onApplied={() => { setAsked(null); markApplied(v.id) }} />
                                  </div>
                                )}
                              </li>
                            )
                            return (
                              <li key={v.id} className={'ft-item pc-item' + (isOpen ? ' is-open' : '')}>
                                <div id={'opt-' + v.id} role="button" tabIndex={0} aria-expanded={isOpen} aria-controls={'det-' + v.id} className={'pc' + (isOpen ? ' is-sel' : '')}
                                  onClick={() => setSel(isOpen ? null : v.id)}
                                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(isOpen ? null : v.id) } }}>
                                  <h3 className="pc-title">{v.position}{v.isNew && <em className="new-tag">New</em>}{v.offersOut && <em className="offers-tag">Offers out</em>}</h3>
                                  <FirmLogo className="pc-logo" name={v.firm} url={v.logo} />
                                  <div className="pc-info">
                                    <p className="pc-firm">{v.firm}</p>
                                    {v.location && <p className="pc-meta"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" /></svg><span>{v.location}</span></p>}
                                    <p className="pc-meta"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg><span>{d.text}{v.openedAgo != null && <small className="opened-ago">{v.openedAgo === 0 ? 'Opened today' : v.openedAgo === 1 ? 'Opened yesterday' : `Opened ${v.openedAgo} days ago`}</small>}</span></p>
                                    <div className="pc-tags">
                                      <span className="ft-kind" data-kind={v.kindKey}>{v.kind}</span>
                                      <strong className={'pc-st ' + stClass}>{stText}</strong>
                                      {v.link && v.state !== 'closed' && <a className="icd-link" href={v.link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${v.firm} ${v.position} on their site`}
                                        onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>View ↗</a>}
                                    </div>
                                  </div>
                                  <div className="pc-act">
                                    {isOpen && <button type="button" className="pc-close" aria-label={`Close details for ${v.firm}, ${v.position}`}
                                      onClick={e => { e.stopPropagation(); setSel(null); document.getElementById('opt-' + v.id)?.focus() }}>Close</button>}
                                    <button type="button" className="icd-star pc-star" aria-pressed={watched} tabIndex={-1} disabled={busy} aria-label={watched ? `Stop watching ${v.firm}` : `Save ${v.firm} to your watchlist`} title={watched ? 'On your watchlist' : 'Save to your watchlist'}
                                      onClick={e => { e.stopPropagation(); toggleWatch(v.firmId, v.firm) }}>
                                      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 3.2l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.5l6.1-.7z" fill={watched ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
                                    </button>
                                  </div>
                                </div>
                                {isOpen && (
                                  <div id={'det-' + v.id} className="ft-drop">
                                    <RolePanel inline v={v} now={now} app={app} busy={busy} isAdmin={!!profile?.is_admin} onCloseRole={closeRole} onReopenRole={reopenRole}
                                      asked={asked === v.id} onAsk={() => setAsked(v.id)} onNo={() => setAsked(null)}
                                      onApplied={() => { setAsked(null); markApplied(v.id) }} />
                                  </div>
                                )}
                              </li>
                            )
                          })}
                        </ul>
                        {pages > 1 && <Pager page={curPage} pages={pages} total={rows.length} size={PAGE_SIZE} onGo={goPage} />}
                      </section>
                    </div>
                  </div>
                )}

                {tab === 'applications' && data && (
                  <div id="panel-applications" role="tabpanel" aria-labelledby="tab-applications" className="icd-panel">
                    {nApps === 0 && watchItems.length === 0 ? (
                      <div className="icd-board-empty">
                        <h2>No applications yet</h2>
                        <p>Star a role in the Tracker to watch it, or mark it applied and it will show up here. You can also add one you found yourself.</p>
                        <button type="button" className="icd-btn-mid" onClick={() => setTab('tracker')}>Go to Tracker</button>
                      </div>
                    ) : (
                      <div className="icd-board icd-board-6" role="group" aria-label="Applications by stage">
                        <section className={'icd-bcol is-watchcol'} aria-label={`Watchlist, ${watchItems.length}`} data-stage="watch">
                          <h3>Watchlist <em>{watchItems.length}</em></h3>
                          <div className="icd-bcol-in">
                            {watchItems.length === 0 && <p className="icd-bcol-empty">Star a role in the Tracker to watch it</p>}
                            {watchItems.map(v => (
                              <article key={v.id} className="icd-bcard bc-click is-watch" draggable tabIndex={0} role="button" aria-label={`${v.firm}, ${v.position}. Open this role`}
                                onDragStart={e => e.dataTransfer.setData('text/plain', 'role:' + v.id)}
                                onClick={() => setModal({ roleId: v.id })} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) setModal({ roleId: v.id }) }}>
                                <div className="bc-title"><b>{v.firm}</b><span>{v.position}</span></div>
                                <dl>
                                  <div><dt>Status</dt><dd className={v.state === 'live' ? 'is-livet' : 'is-opent'}>{v.state === 'live' ? 'Live' : 'Opening soon'}</dd></div>
                                  <div><dt>{v.state === 'live' ? 'Deadline' : 'Opens'}</dt><dd>{v.state === 'live' ? (v.deadlineType === 'rolling' ? 'Rolling' : v.deadline ? fmt(v.deadline) : 'Not listed') : v.opensAt ? fmt(new Date(v.opensAt)) : 'Not listed'}</dd></div>
                                </dl>
                              </article>
                            ))}
                          </div>
                        </section>
                        {COLS.map(c => {
                          const cards = data.applications.filter(a => a.stage !== 'saved' && colOf(a.stage) === c.id)
                          return (
                            <section key={c.id} className={'icd-bcol' + (over === c.id ? ' is-over' : '')} aria-label={`${c.label}, ${cards.length}`} data-stage={c.id}
                              onDragOver={e => { e.preventDefault(); setOver(c.id) }} onDragLeave={() => setOver(null)}
                              onDrop={e => {
                                e.preventDefault(); setOver(null)
                                const id = e.dataTransfer.getData('text/plain')
                                if (id.startsWith('role:')) { applyAt(id.slice(5), c.db); return }
                                const a = data.applications.find(x => x.id === id)
                                if (a && colOf(a.stage) !== c.id) setStage(id, c.db)
                              }}>
                              <h3>{c.label} <em>{cards.length}</em></h3>
                              {c.prep && (
                                <a className="icd-prep-link" data-stage={c.id} href={c.prep[1]} target="_blank" rel="noopener noreferrer"><span><b>{c.prep[0]}</b></span>
                                  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 14L14 6M7 6h7v7" /></svg></a>
                              )}
                              <div className="icd-bcol-in">
                                {cards.length === 0 && <p className="icd-bcol-empty">Drop a card here</p>}
                                {cards.map(a => {
                                  const r = a.role_id ? rolesById.get(a.role_id) : null
                                  const v = r ? viewRole(r, data.history, now) : null
                                  const firm = v?.firm || a.firm_name || 'Employer'
                                  const pos = v?.position || a.title || 'Role'
                                  const dl = v ? closesText(v).replace(/^Closes /, '') : a.deadline_type === 'rolling' ? 'Rolling' : a.deadline ? fmt(a.deadline) : 'Not listed'
                                  const since = a.applied_on ? Math.round((startOfToday() - parseDate(a.applied_on)) / DAY) : null
                                  const out = c.id === 'outcome'
                                  return (
                                    <article key={a.id} className={'icd-bcard bc-click' + (sel === a.role_id && a.role_id ? ' is-sel' : '')} draggable tabIndex={0} role="button" aria-label={`${firm}, ${pos}. Open this application`}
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
                                      {out ? (
                                        <label className={'icd-bresult' + (a.stage === 'offer' ? ' is-offer' : a.stage === 'rejected' ? ' is-rej' : '')} onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
                                          <span>Result</span>
                                          <select value={a.stage} disabled={busy} onChange={e => setStage(a.id, e.target.value)}>
                                            <option value="outcome">Waiting to hear</option><option value="offer">Offer</option><option value="rejected">Rejected</option>
                                          </select>
                                        </label>
                                      ) : (
                                        <label className="icd-bmove" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}><span className="sr-only">Move {firm} {pos} to stage</span>
                                          <select value={colOf(a.stage)} disabled={busy} onChange={e => setStage(a.id, dbOf(e.target.value))}>
                                            {COLS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                                          </select>
                                        </label>
                                      )}
                                    </article>
                                  )
                                })}
                              </div>
                            </section>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
      {toast && (
        <div className="icd-toast" role="status"><span>{toast}</span>
          <button type="button" onClick={() => { setTab('applications'); setToast(null) }}>View watchlist</button>
          <button type="button" aria-label="Dismiss" onClick={() => setToast(null)}>×</button>
        </div>
      )}
      <AddRole open={adding} onClose={() => setAdding(false)} onSave={addOwn} />
      {modalView && (
        <RoleModal v={modalView} onClose={() => { setModal(null); setAsked(null) }}>
          <RolePanel v={modalView} now={now} app={modalApp} busy={busy} isAdmin={!!profile?.is_admin} onCloseRole={closeRole} onReopenRole={reopenRole}
            asked={asked === modalView.id} onAsk={() => setAsked(modalView.id)} onNo={() => setAsked(null)}
            onApplied={() => { setAsked(null); markApplied(modalView.id) }} />
        </RoleModal>
      )}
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

// ---- Role panel (design B): "About this role" on the left, "Your steps" on the right.
// Takes one role view and the student's application for it (if any).
const CHECK = 'Check the application page'
const ukDate = ms => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' })
const reqText = v => (v === 'required' ? 'Required' : v === 'not_required' ? 'Not needed' : CHECK)
// Which step is current, from the application's stage. Earlier steps get a tick.
const stepOf = app => {
  const s = app?.stage
  if (!s || s === 'saved') return 0
  if (s === 'applied' || s === 'online_test') return 1
  if (s === 'video_interview') return 2
  if (s === 'assessment_centre') return 3
  if (s === 'offer' || s === 'outcome') return 4
  return -1
}
const ARROW = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" /></svg>
const SQUIGGLE = (
  <svg className="rp-sq" viewBox="0 0 16 40" preserveAspectRatio="none" width="16" height="26" aria-hidden="true">
    <path d="M8 2 C 2 9, 14 14, 8 20 S 2 31, 8 34" fill="none" stroke="#e8742f" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    <path d="M3 30 L8 37 L13 30" fill="none" stroke="#e8742f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
  </svg>
)

function RolePanel({ v, now, app, busy, asked, onAsk, onNo, onApplied, isAdmin, onCloseRole, onReopenRole, inline }) {
  const applied = isApplied(app)
  const live = v.state === 'live'
  const closed = v.state === 'closed'
  const rows = [
    ['Opens', v.opensAt ? (live ? `Opened ${ukDate(v.opensAt)}` : ukDate(v.opensAt) + (v.certainty ? ` · ${v.certainty}` : '')) : CHECK],
    ['Deadline', v.deadlineType === 'rolling' ? 'Rolling' : v.deadline ? fmt(v.deadline) : CHECK],
    ...(v.eligibility ? [['Eligible', v.eligibility]] : []),
    ['CV', reqText(v.cv)],
    ...(v.coverLetter === 'required' || v.coverLetter === 'not_required' ? [['Cover letter', reqText(v.coverLetter)]] : []),
    ...(v.otherReq ? [['Also needed', v.otherReq]] : []),
    ...(v.lastYear ? [['Last year', `Opened ${v.lastYear}`]] : []),
  ]

  let applyLine
  if (applied) applyLine = app.applied_on ? `Applied on ${fmt(app.applied_on)}` : 'Applied'
  else if (closed) applyLine = v.closedAt ? `Closed on ${ukDate(v.closedAt)}` : 'This role has closed'
  else if (live && asked) {
    applyLine = (
      <span className="rp-ask">
        <b>Back from their site? Did you apply?</b>
        <span className="rp-ask-b">
          <button type="button" className="rp-yes" disabled={busy} onClick={onApplied}>Yes, I applied</button>
          <button type="button" className="rp-no" onClick={onNo}>Not yet</button>
        </span>
      </span>
    )
  } else if (live) applyLine = v.deadlineType === 'rolling' ? 'Rolling, apply early' : v.deadline ? `Closes ${fmt(v.deadline)}` : 'Check the application page for the deadline'
  else if (!v.opensAt) applyLine = 'Opening date not listed'
  else {
    const ms = v.opensAt - now
    if (ms <= 0) applyLine = 'Opening any moment' // only the admin marks a role live
    else if (ms < 48 * 3600000) {
      const t = Math.floor(ms / 1000)
      applyLine = <span>Opens in <b className="rp-cd">{pad(Math.floor(t / 3600))} : {pad(Math.floor(t % 3600 / 60))} : {pad(t % 60)}</b></span>
    } else applyLine = `Opens ${ukDate(v.opensAt)}` + (v.certainty ? ` (${v.certainty})` : '')
  }

  const cur = stepOf(app)
  const steps = [
    { k: 'apply', name: 'Apply', line: applyLine, btn: v.link && !closed ? ['View application', v.link] : null },
    { k: 'test', name: 'Online test', line: 'Timed numerical, verbal and logical.', btn: ['Online test practice', '/apps/test-prep'] },
    { k: 'hirevue', name: 'Interview', line: 'Rehearse common questions aloud.', btn: ['Interview practice', '/apps/interview-prep'] },
    { k: 'assessment', name: 'Assessment centre', line: 'Group tasks and what to expect.', btn: ['Assessment centre prep', '/apps/assessment-prep'] },
  ]
  const [stClass, stText] = applied ? ['is-appt', 'Applied'] : closed ? ['is-closedt', 'Closed'] : live ? ['is-livet', 'Live'] : ['is-opent', 'Opening soon']

  return (
    <div className="rp">
      {inline ? (v.offersOut && <p className="offers-note">Offers out: places may be filled</p>) : (
      <div className="rp-head">
        <FirmLogo className="rp-tile" name={v.firm} url={v.logo} />
        <div className="rp-id">
          <h3 className="rp-firm">{v.firm}</h3>
          <p className="rp-sub">{v.position}{v.location ? ` · ${v.location}` : ''}</p>
          {v.offersOut && <p className="offers-note">Offers out: places may be filled</p>}
        </div>
        <span className={'rp-status ' + stClass}>{stText}</span>
      </div>
      )}
      <div className="rp-body">
        <section className="rp-about" aria-label="About this role">
          <h4 className="rp-h">About this role</h4>
          <dl className="rp-rows">
            {rows.map(([k, val]) => <div className="rp-row" key={k}><dt>{k}</dt><dd>{val}</dd></div>)}
          </dl>
        </section>
        <section className="rp-steps" aria-label="Your steps">
          <h4 className="rp-h">Your steps</h4>
          <ol className="rp-ol">
            {steps.map((s, i) => (
              <li key={s.k} className={'rp-step' + (i === cur ? ' is-cur' : '') + (i < cur ? ' is-done' : '')}>
                {i > 0 && SQUIGGLE}
                <div className="rp-line">
                  <span className="rp-num" aria-hidden="true">{i < cur ? '✓' : i + 1}</span>
                  <div className="rp-txt">
                    <b>{s.name}{i < cur ? <span className="sr-only"> (done)</span> : i === cur ? <span className="sr-only"> (current step)</span> : null}</b>
                    {s.line != null && <span className="rp-sl">{s.line}</span>}
                  </div>
                  {s.btn && (
                    <a className="rp-btn" data-k={s.k} href={s.btn[1]} target="_blank" rel="noopener noreferrer"
                      onClick={s.k === 'apply' && live && !applied ? onAsk : undefined}>{s.btn[0]}{ARROW}</a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
      {isAdmin && <AdminRoleControls v={v} busy={busy} onClose={onCloseRole} onReopen={onReopenRole} />}
    </div>
  )
}

// Admin only: close a role by hand, or reopen it. A reopened role whose deadline has passed needs a new deadline,
// otherwise the nightly job would close it again.
function AdminRoleControls({ v, busy, onClose, onReopen }) {
  const [deadline, setDeadline] = useState('')
  const pastDeadline = !v.deadline || parseDate(v.deadline) < startOfToday()
  const needsDate = v.deadlineType === 'fixed' && pastDeadline
  return (
    <div className="rp-admin" role="group" aria-label="Admin">
      <span className="rp-admin-l">Admin</span>
      {v.state === 'closed' ? (
        <>
          {needsDate && (
            <label className="rp-admin-f">New deadline
              <input type="date" value={deadline} min={isoToday()} onChange={e => setDeadline(e.target.value)} />
            </label>
          )}
          <button type="button" className="rp-admin-b" disabled={busy || (needsDate && !deadline)}
            onClick={() => onReopen(v.id, needsDate ? deadline : null)}>Reopen role</button>
        </>
      ) : (
        <button type="button" className="rp-admin-b" disabled={busy}
          onClick={() => { if (window.confirm(`Close ${v.firm}, ${v.position}? Students will see it under Closed.`)) onClose(v.id) }}>Close role</button>
      )}
    </div>
  )
}

// The role panel over the whole page (from the Applications board). Esc, × or a
// click outside closes it; focus goes back to the card that opened it.
function RoleModal({ v, onClose, children }) {
  const closeRef = useRef(null)
  useEffect(() => {
    const back = document.activeElement
    closeRef.current?.focus()
    const onKey = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; back?.focus?.() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return createPortal(
    <div className="icd rp-portal" data-icd-theme="graphite">
      <div className="rp-modal" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
        <div className="rp-modal-box" role="dialog" aria-modal="true" aria-label={`${v.firm}, ${v.position}`}>
          <button ref={closeRef} type="button" className="rp-close" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
