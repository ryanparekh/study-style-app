// A tiny in-memory stand-in for the database, used only while sign-in is switched
// off (see REQUIRE_SIGNIN in App.jsx). It holds sample data in the page, so nothing
// is saved anywhere and a refresh resets it.
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); const p = v => String(v).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
const firm = (id, name, sector) => ({ id, name, sector, careers_url: `https://example.com/${id}/careers` })
const F = [firm('f1', 'Sample Capital', 'Investment banking'), firm('f2', 'Sample Consulting', 'Consulting'), firm('f3', 'Sample & Partners', 'Law'), firm('f4', 'Sample Audit', 'Accounting')]
const role = (id, f, title, type, status, o = {}) => ({
  id, firm_id: f.id, title, type, status, locations: ['London'], opens_on: null, deadline: null, deadline_type: 'fixed',
  date_certainty: 'confirmed', apply_url: `https://example.com/${f.id}/${id}`, source_note: 'Sample data, not a real role', last_checked_on: day(0), firms: f, ...o,
})
const tables = {
  firms: F,
  roles: [
    role('r1', F[3], 'Audit Summer Internship', 'summer_internship', 'live', { deadline: day(12), eligibility: 'Penultimate years', cv_requirement: 'required', cover_letter_requirement: 'not_required', other_requirements: 'Online test within 5 days of applying' }),
    role('r2', F[0], 'Spring Week', 'spring_week', 'live', { deadline: day(2), locations: ['London', 'Edinburgh'] }),
    role('r3', F[3], 'Tax Placement Year', 'placement', 'live', { deadline_type: 'rolling' }),
    role('r4', F[1], 'Insight Week', 'spring_week', 'live', { deadline: day(30) }),
    role('r5', F[0], 'Summer Analyst Programme', 'summer_internship', 'opening_soon', { opens_on: day(3), date_certainty: 'expected', eligibility: 'Penultimate years' }),
    role('r6', F[2], 'Vacation Scheme', 'summer_internship', 'opening_soon', { opens_on: day(9), date_certainty: 'expected' }),
    role('r7', F[1], 'Graduate Analyst', 'graduate', 'opening_soon', { opens_on: day(40), date_certainty: 'expected' }),
    // Closed roles, to try the Closed tab: c1 closed 3 days ago, c2 closed 31 days ago (hidden unless you watch Sample Consulting).
    role('c1', F[0], 'Closed Spring Week', 'spring_week', 'closed', { deadline: day(-3), closed_at: new Date(Date.now() - 3 * 864e5).toISOString(), closed_reason: 'deadline_passed' }),
    role('c2', F[1], 'Old Closed Internship', 'summer_internship', 'closed', { deadline: day(-31), closed_at: new Date(Date.now() - 31 * 864e5).toISOString(), closed_reason: 'deadline_passed' }),
  ],
  watchlist: [], applications: [], role_admin_notes: [], role_candidates: [], firm_aliases: [],
  role_history: [{ firm_id: 'f4', title: 'Audit Summer Internship', type: 'summer_internship', opened_on: day(-365), closed_on: day(-340), year: new Date().getFullYear() - 1 }],
  // Add ?admin to the address to see the admin buttons (Close role / Reopen role) in the preview.
  profiles: [{ id: 'preview', full_name: 'Preview', is_admin: typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('admin') }],
}
// Open the page with ?mock to see the real roles from the cleaned sheet (nothing is saved).
if (import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('mock')) {
  const m = await import('./previewData.js')
  const byId = Object.fromEntries(m.mockFirms.map(f => [f.id, f]))
  const logos = (await import('./logoMap.json')).default
  tables.firms = m.mockFirms.map(f => ({ ...f, logo_url: logos[f.name] || null }))
  Object.assign(byId, Object.fromEntries(tables.firms.map(f => [f.id, f])))
  tables.roles = m.mockRoles.map(r => ({ ...r, firms: byId[r.firm_id] }))
  // sampleUnverified: one role is left unverified, so the sample sheet can show "updated directly".
  const jpm = tables.roles.find(r => r.firms?.name === 'J.P. Morgan'); if (jpm) jpm.verified = false
  // Two closed roles to try the Closed tab: c1 closed 3 days ago, c2 closed 31 days ago (hidden unless you watch its employer or apply).
  const live = tables.roles.filter(r => r.status !== 'closed')
  const f1 = live[0].firms, f2 = live.find(r => r.firm_id !== f1.id).firms
  const stamp = n => new Date(Date.now() - n * 864e5).toISOString()
  tables.roles.push(
    { ...live[0], id: 'c1', firm_id: f1.id, firms: f1, title: 'Closed Spring Week', type: 'spring_week', status: 'closed', deadline_type: 'fixed', deadline: day(-3), closed_at: stamp(3), closed_reason: 'deadline_passed' },
    { ...live[0], id: 'c2', firm_id: f2.id, firms: f2, title: 'Old Closed Internship', type: 'summer_internship', status: 'closed', deadline_type: 'fixed', deadline: day(-31), closed_at: stamp(31), closed_reason: 'deadline_passed' },
  )
  tables.role_history = [
    { id: 'h1', role_id: 'c1', firm_id: tables.roles.find(r => r.id === 'c1').firm_id, title: 'Closed Spring Week', event: 'closed', reason: 'deadline_passed', closed_on: day(-3), opened_on: null },
  ]
  tables.role_admin_notes = [{ role_id: tables.roles[0].id, notes: 'Sample admin note: checked the careers page.', updated_at: new Date().toISOString() }]
}
let n = 0

function builder(table) {
  const q = { op: 'select', filters: [], row: null, single: false }
  const done = () => {
    const rows = tables[table]
    const hit = r => q.filters.every(([k, v, how]) => (how === 'in' ? v.includes(r[k]) : r[k] === v))
    if (q.op === 'insert') { for (const row of [].concat(q.row)) rows.unshift({ id: `p${++n}`, created_at: new Date().toISOString(), ...(table === 'role_candidates' ? { status: 'pending' } : {}), ...row }); return { data: null, error: null } }
    if (q.op === 'upsert') {
      for (const row of [].concat(q.row)) { const at = rows.findIndex(r => r[q.key] === row[q.key]); if (at >= 0) Object.assign(rows[at], row); else rows.unshift({ id: `p${++n}`, ...row }) }
      return { data: null, error: null }
    }
    if (q.op === 'update') { rows.filter(hit).forEach(r => Object.assign(r, q.row)); return { data: null, error: null } }
    if (q.op === 'delete') { tables[table] = rows.filter(r => !hit(r)); return { data: null, error: null } }
    const data = rows.filter(hit)
    return q.single ? { data: data[0] ?? null, error: null } : { data: [...data], error: null }
  }
  const b = {
    select: () => b,
    order: () => b,
    single: () => { q.single = true; return b },
    insert: row => { q.op = 'insert'; q.row = row; return b },
    update: row => { q.op = 'update'; q.row = row; return b },
    upsert: (row, o = {}) => { q.op = 'upsert'; q.row = row; q.key = o.onConflict; return b },
    in: (k, v) => { q.filters.push([k, v, 'in']); return b },
    delete: () => { q.op = 'delete'; return b },
    eq: (k, v) => { q.filters.push([k, v]); return b },
    then: (res, rej) => Promise.resolve(done()).then(res, rej),
  }
  return b
}

const students = [
  { student_id: 's1', email: 'sample.student@example.com', full_name: 'Sample Student', year_of_study: 'Penultimate year', target_roles: ['summer_internship', 'spring_week'], joined_at: new Date(Date.now() - 20 * 864e5).toISOString(), last_sign_in_at: new Date().toISOString(), watching_n: 3, saved_n: 1, applied_n: 2 },
  { student_id: 's2', email: 'another.sample@example.com', full_name: 'Another Sample', year_of_study: 'Final year', target_roles: ['graduate'], joined_at: new Date(Date.now() - 5 * 864e5).toISOString(), last_sign_in_at: null, watching_n: 0, saved_n: 0, applied_n: 0 },
]
export const previewDb = { from: builder, rpc: async (name, args) => {
    if (name === 'admin_student_summary') return { data: students, error: null }
    if (name === 'approve_role_candidate') {
      const c = tables.role_candidates.find(x => x.id === args.p_id && x.status === 'pending')
      if (!c) return { data: null, error: { message: 'That proposal is not waiting for review' } }
      const f = tables.firms.find(x => x.id === c.firm_id)
      let id = c.role_id
      if (c.kind === 'new') { id = `p${++n}`; tables.roles.unshift({ id, created_at: new Date().toISOString(), verified: false, ref: c.ref, firm_id: c.firm_id, firms: f, date_certainty: 'expected', ...c.payload }) }
      else { const r = tables.roles.find(x => x.id === id); for (const k of Object.keys(c.changes)) r[k] = c.payload[k] }
      if (c.admin_notes) { const at = tables.role_admin_notes.find(x => x.role_id === id); if (at) at.notes = c.admin_notes; else tables.role_admin_notes.push({ role_id: id, notes: c.admin_notes }) }
      c.status = 'approved'
      return { data: id, error: null }
    }
    return { data: null, error: { message: 'Unknown function' } }
  }, auth: { signOut: async () => {} } }
