// A role's unique key ("ref"): the tidied apply link plus the title. The same role always gets the same
// key, however it arrives (sheet, crawler, email), so nothing is added twice.
// public.make_role_ref() in migration 014 does the same job in the database; keep the two in step.
const TRACKING = /^(utm_|fbclid|gclid|mc_|_hs|source=|src=|ref=|referrer|trk|campaign|sid=)/

export function normalizeUrl(url) {
  const raw = String(url || '').trim()
  if (!raw) return null
  const m = raw.match(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?/)
  if (!m) return raw.toLowerCase()
  const host = m[1].toLowerCase().replace(/^www\./, '')
  const path = m[2].toLowerCase().replace(/\/+$/, '')
  const q = (m[3] || '').toLowerCase().split('&').filter(p => p !== '' && !TRACKING.test(p)).sort().join('&')
  return host + path + (q ? '?' + q : '')
}

export const slugTitle = t => String(t || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

export const makeRef = (url, title) => (normalizeUrl(url) || 'no-link') + '#' + slugTitle(title)
