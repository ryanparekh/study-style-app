// Matches an employer name from a sheet (or crawler, or email) to an employer we already have, so a
// typo or a slightly different spelling never creates a duplicate employer.
// Order: saved alias -> same name once tidied -> same core name (once "UK", "Group", "Ltd" and so on are
// ignored) -> otherwise suggestions that you confirm by hand. Confirmed matches are saved as aliases.
const STOP = new Set(['the', 'and', 'ltd', 'limited', 'plc', 'llp', 'llc', 'lp', 'inc', 'corp', 'corporation', 'co', 'company', 'group', 'holdings', 'holding', 'uk', 'gb', 'international', 'intl', 'global', 'europe', 'emea'])

export const normName = n => String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ')
const tokens = n => normName(n).split(' ').filter(Boolean)
export const coreName = n => { const t = tokens(n).filter(w => !STOP.has(w)); return (t.length ? t : tokens(n)).join('') }
const compact = n => normName(n).replace(/ /g, '')

function bigrams(s) { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1) } return m }
function dice(a, b) {
  if (a === b) return 1
  if (a.length < 2 || b.length < 2) return 0
  const A = bigrams(a), B = bigrams(b); let hit = 0
  for (const [g, n] of A) hit += Math.min(n, B.get(g) || 0)
  return (2 * hit) / (a.length - 1 + b.length - 1)
}
function lev(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) { let prev = dp[0]; dp[0] = i; for (let j = 1; j <= b.length; j++) { const t = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t } }
  return dp[b.length]
}
export function similarity(a, b) {
  const x = coreName(a), y = coreName(b)
  if (!x || !y) return 0
  const l = 1 - lev(x, y) / Math.max(x.length, y.length)
  const prefix = Math.min(x.length, y.length) >= 5 && (x.startsWith(y) || y.startsWith(x)) ? 0.8 : 0
  return Math.max(dice(x, y), l, prefix)
}

// firms: [{id, name}], aliases: [{alias_norm, firm_id}]
export function resolveFirm(name, firms, aliases = []) {
  const n = normName(name)
  const byId = new Map(firms.map(f => [f.id, f]))
  const al = aliases.find(a => a.alias_norm === n)
  if (al && byId.has(al.firm_id)) return { firm: byId.get(al.firm_id), how: 'alias' }
  const exact = firms.filter(f => normName(f.name) === n || compact(f.name) === compact(name))
  if (exact.length === 1) return { firm: exact[0], how: 'exact' }
  const core = coreName(name)
  const sameCore = firms.filter(f => coreName(f.name) === core)
  if (sameCore.length === 1) return { firm: sameCore[0], how: 'core' }
  const suggestions = firms.map(f => ({ firm: f, score: similarity(name, f.name) })).filter(s => s.score >= 0.6).sort((a, b) => b.score - a.score).slice(0, 4)
  return { firm: null, suggestions }
}
