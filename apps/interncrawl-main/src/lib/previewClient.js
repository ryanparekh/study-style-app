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
  ],
  watchlist: [], applications: [],
  role_history: [{ firm_id: 'f4', title: 'Audit Summer Internship', type: 'summer_internship', opened_on: day(-365), closed_on: day(-340), year: new Date().getFullYear() - 1 }],
  profiles: [{ id: 'preview', full_name: 'Preview', is_admin: false }],
}
// Open the page with ?mock to see the real roles from the cleaned sheet (nothing is saved).
if (import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('mock')) {
  const m = await import('./previewData.js')
  const byId = Object.fromEntries(m.mockFirms.map(f => [f.id, f]))
  tables.firms = m.mockFirms
  tables.roles = m.mockRoles.map(r => ({ ...r, firms: byId[r.firm_id] }))
  tables.role_history = []
}
let n = 0

function builder(table) {
  const q = { op: 'select', filters: [], row: null, single: false }
  const done = () => {
    const rows = tables[table]
    const hit = r => q.filters.every(([k, v]) => r[k] === v)
    if (q.op === 'insert') { rows.unshift({ id: `p${++n}`, created_at: new Date().toISOString(), ...q.row }); return { data: null, error: null } }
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
    delete: () => { q.op = 'delete'; return b },
    eq: (k, v) => { q.filters.push([k, v]); return b },
    then: (res, rej) => Promise.resolve(done()).then(res, rej),
  }
  return b
}

export const previewDb = { from: builder, auth: { signOut: async () => {} } }
