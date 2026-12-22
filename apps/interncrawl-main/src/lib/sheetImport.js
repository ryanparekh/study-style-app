// Reads the Application List sheet (exported as CSV), turns each row into a proposed role, and works out
// what each one is compared with the roles we already have. Nothing here talks to the database.
import { makeRef, normalizeUrl, slugTitle } from './roleRef.js'
import { resolveFirm, similarity } from './firmMatch.js'

const NA = 'data not present'
const TYPES = { 'spring week': 'spring_week', 'summer internship': 'summer_internship', placement: 'placement', insight: 'insight', 'off-cycle internship': 'off_cycle', 'off-cycle': 'off_cycle', graduate: 'graduate' }
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
// Employers whose "offers out" tag is deliberately left off (opened 17 Dec, still early). Same rule as the old import script.
const NO_OFFERS_TAG = new Set(['william blair'])
// Changing any of these on a role you have already verified goes to the review queue. Status, how sure a date is,
// "date checked", the admin notes and the verified tick are never part of the comparison.
export const MATERIAL = ['title', 'type', 'locations', 'opens_on', 'deadline', 'deadline_type', 'apply_url', 'cv_requirement', 'cover_letter_requirement', 'eligibility', 'stages', 'offers_out', 'other_requirements']

export const TYPE_NAME = { spring_week: 'Spring week', summer_internship: 'Summer internship', placement: 'Placement', insight: 'Insight', off_cycle: 'Off-cycle internship', graduate: 'Graduate', other: 'Other' }

export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false
  const s = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x !== '')) rows.push(row); row = [] }
    else f += c
  }
  if (f !== '' || row.length) { row.push(f); if (row.some(x => x !== '')) rows.push(row) }
  const [head, ...body] = rows
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])))
}

const blank = s => { const t = String(s ?? '').trim(); return !t || t.toLowerCase() === NA ? null : t }
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
function toDate(s) {
  const t = blank(s); if (!t) return null
  const m = t.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})$/); if (!m) return null
  const mi = MON.indexOf(m[2].toLowerCase()); return mi < 0 ? null : iso(m[3], mi + 1, +m[1])
}
const req = s => { const t = (blank(s) || '').toLowerCase(); return t === 'yes' ? 'required' : t === 'no' ? 'not_required' : 'unknown' }
export function siteType(url) {
  const u = (url || '').toLowerCase(); let host = ''
  try { host = new URL(u).host } catch { /* not a link */ }
  if (host.includes('myworkdayjobs')) return 'workday'
  if (host.includes('oraclecloud')) return 'oracle'
  if (host.includes('greenhouse') || u.includes('gh_jid')) return 'greenhouse'
  if (host.includes('lever.co')) return 'lever'
  if (host.includes('smartrecruiters')) return 'smartrecruiters'
  return host ? 'custom' : 'unknown'
}

// One sheet row -> a proposed role (column names match the roles table), or null with a problem note.
export function rowToCandidate(r, n, today) {
  const firmName = blank(r['Company']), title = blank(r['Job title'])
  const warnings = []
  if (!firmName || !title) return { problem: `row ${n}: missing company or title` }
  const typeRaw = (blank(r['Role type']) || '').toLowerCase()
  const type = TYPES[typeRaw] || 'other'
  if (!TYPES[typeRaw]) warnings.push(`role type "${blank(r['Role type']) || 'blank'}" is not recognised, set to Other`)
  const dRaw = (blank(r['Deadline type']) || '').toLowerCase()
  let deadline_type = { rolling: 'rolling', 'specific date': 'fixed' }[dRaw] || 'unknown'
  let deadline = deadline_type === 'fixed' ? toDate(r['Deadline date']) : null
  if (deadline_type === 'fixed' && !deadline) { warnings.push('fixed deadline but no valid date, set to Not listed'); deadline_type = 'unknown' }
  const link = blank(r["Link to the company's job post"])
  if (!link) warnings.push('no link')
  const locations = (blank(r['Location (UK)']) || '').split(';').map(x => x.trim()).filter(Boolean)
  const stages = (blank(r['Application stages']) || '').split('>').map(x => x.trim()).filter(Boolean)
  const extra = r['Additional information'] || ''
  const eligibility = (extra.split(' | ').find(s => s.startsWith('Eligibility:')) || '').split(':').slice(1).join(':').trim() || null
  const opens_on = toDate(r['Opening date'])
  return {
    n, firmName, siteType: siteType(link), warnings, notes: extra.trim() || null,
    role: {
      title, type, status: opens_on && opens_on > today ? 'opening_soon' : 'live', locations, opens_on, deadline, deadline_type,
      date_certainty: 'expected', apply_url: link, last_checked_on: toDate(r['Date checked']),
      cv_requirement: req(r['CV required?']), cover_letter_requirement: req(r['Cover letter required?']),
      eligibility, stages, offers_out: (r['Latest stage'] || '').trim().toLowerCase().startsWith('offers out') && !NO_OFFERS_TAG.has(firmName.toLowerCase()), other_requirements: null,
    },
  }
}

const same = (a, b) => {
  const norm = v => (Array.isArray(v) ? v.join('\u0001') : v == null || v === '' ? '' : String(v))
  return norm(a) === norm(b)
}
// Differences between a proposed role and a live one: { field: {old, new} }. Only the material fields count.
export function diffRole(live, proposed) {
  const out = {}
  for (const k of MATERIAL) if (!same(live[k], proposed[k])) out[k] = { old: live[k] ?? null, new: proposed[k] ?? null }
  return out
}

// Works out what each sheet row is. `firmChoice` maps a typed employer name to a firm id you chose by hand.
// kinds: new | changed (queue) | update_direct (unverified role, applied straight away) | unchanged | needs_employer | duplicate
export function classify(candidates, { firms, aliases, liveRoles, firmChoice = {} }) {
  const liveByRef = new Map(); const byFirm = new Map()
  for (const r of liveRoles) {
    liveByRef.set(r.ref || makeRef(r.apply_url, r.title), r); liveByRef.set(makeRef(r.apply_url, r.title), r)
    if (!byFirm.has(r.firm_id)) byFirm.set(r.firm_id, []); byFirm.get(r.firm_id).push(r)
  }
  const seen = new Set(); const out = []
  for (const c of candidates) {
    const res = resolveFirm(c.firmName, firms, aliases)
    const chosen = firmChoice[c.firmName]
    const firm = chosen && chosen !== 'new' && chosen !== 'skip' ? firms.find(f => f.id === chosen) : res.firm
    const item = { ...c, firm, how: chosen && chosen !== 'new' && chosen !== 'skip' ? 'chosen' : res.how, suggestions: res.suggestions || [], ref: makeRef(c.role.apply_url, c.role.title) }
    if (seen.has(item.ref)) { out.push({ ...item, kind: 'duplicate' }); continue }
    seen.add(item.ref)
    if (chosen === 'skip') { out.push({ ...item, kind: 'skipped' }); continue }
    if (!firm && chosen !== 'new') { out.push({ ...item, kind: 'needs_employer' }); continue }
    let live = liveByRef.get(item.ref)
    if (live && firm && live.firm_id !== firm.id) live = null
    if (!live && firm) {
      // Same employer and same link, title edited a little: still the same role.
      const url = normalizeUrl(c.role.apply_url)
      const near = (byFirm.get(firm.id) || []).filter(r => url && normalizeUrl(r.apply_url) === url && similarity(r.title, c.role.title) >= 0.8)
      if (near.length === 1) live = near[0]
    }
    if (!live) { out.push({ ...item, kind: 'new' }); continue }
    const changes = diffRole(live, c.role)
    out.push({ ...item, live, changes, kind: !Object.keys(changes).length ? 'unchanged' : live.verified ? 'changed' : 'update_direct' })
  }
  return out
}
export { slugTitle }
