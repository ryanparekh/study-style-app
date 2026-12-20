// Labels, dates and small helpers shared by the InternCrawl screens.

export const TYPE_LABEL = {
  spring_week: 'Spring week',
  summer_internship: 'Summer internship',
  placement: 'Placement',
  insight: 'Insight',
  off_cycle: 'Off-cycle',
  graduate: 'Graduate',
  other: 'Other',
}
export const TYPES = Object.keys(TYPE_LABEL)

export const STAGES = [
  { id: 'saved', label: 'Saved' },
  { id: 'applied', label: 'Applied' },
  { id: 'online_test', label: 'Online test' },
  { id: 'video_interview', label: 'Video interview' },
  { id: 'assessment_centre', label: 'Assessment centre' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
]

const DAY = 86400000

export function parseDate(s) {
  if (!s) return null
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function startOfToday() {
  const n = new Date()
  return new Date(n.getFullYear(), n.getMonth(), n.getDate())
}
export function isoToday() {
  const n = new Date()
  const p = v => String(v).padStart(2, '0')
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`
}
export function daysUntil(s) {
  const d = parseDate(s)
  return d ? Math.round((d - startOfToday()) / DAY) : null
}
export function fmtDate(s, withYear) {
  const d = parseDate(s)
  if (!d) return ''
  const sameYear = d.getFullYear() === startOfToday().getFullYear()
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(withYear || !sameYear ? { year: 'numeric' } : {}) })
}

// Only ever link to web addresses (never javascript: and friends).
export function safeUrl(u) {
  if (!u) return null
  try {
    const url = new URL(u)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

// One short line about timing, e.g. "Closes in 2 days" or "Opens 12 Jan".
// `urgent` is true when something is closing within two weeks.
export function dateInfo(role) {
  const { status, deadline, deadline_type, opens_on, date_certainty } = role
  const expected = date_certainty === 'expected' ? ' (expected)' : ''
  if (status === 'closed') return { text: 'Closed', urgent: false }
  if (status === 'opening_soon') {
    const n = daysUntil(opens_on)
    if (n === null) return { text: 'Opening date not listed', urgent: false }
    if (n <= 0) return { text: 'Opens today' + expected, urgent: true }
    if (n === 1) return { text: 'Opens tomorrow' + expected, urgent: true }
    if (n <= 14) return { text: `Opens in ${n} days` + expected, urgent: false }
    return { text: `Opens ${fmtDate(opens_on)}` + expected, urgent: false }
  }
  if (deadline_type === 'rolling') return { text: 'Rolling deadline', urgent: false }
  const n = daysUntil(deadline)
  if (deadline_type === 'unknown' || n === null) return { text: 'Deadline not listed', urgent: false }
  if (n < 0) return { text: `Closed ${fmtDate(deadline)}`, urgent: false }
  if (n === 0) return { text: 'Closes today', urgent: true }
  if (n === 1) return { text: 'Closes tomorrow', urgent: true }
  if (n <= 14) return { text: `Closes in ${n} days`, urgent: true }
  return { text: `Closes ${fmtDate(deadline)}` + expected, urgent: false }
}

export function sortRoles(list, how) {
  const far = '9999-12-31'
  const by = (get) => (a, b) => (get(a) < get(b) ? -1 : get(a) > get(b) ? 1 : 0)
  const rank = r => (r.status === 'live' ? 0 : r.status === 'opening_soon' ? 1 : 2)
  const copy = [...list]
  if (how === 'closing') return copy.sort(by(r => r.deadline || far))
  if (how === 'opening') return copy.sort(by(r => r.opens_on || far))
  if (how === 'firm') return copy.sort(by(r => (r.firms?.name || '').toLowerCase()))
  // Recommended: live first (soonest deadline), then opening soon (soonest opening), then closed.
  return copy.sort((a, b) => rank(a) - rank(b) || (a.status === 'opening_soon'
    ? (a.opens_on || far).localeCompare(b.opens_on || far)
    : (a.deadline || far).localeCompare(b.deadline || far)))
}
