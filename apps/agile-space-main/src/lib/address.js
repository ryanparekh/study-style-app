// The page address says what is open: ?project=<id> or ?invite=<code>, and inside a project &note=<id> or &idea=<id>
// (with &full=1 when it fills the page). Anything else in the address is left alone.
import { useCallback, useEffect, useState } from 'react'

const KEYS = ['project', 'invite', 'note', 'idea', 'full']
const read = () => {
  const q = new URLSearchParams(window.location.search)
  return Object.fromEntries(KEYS.map(k => [k, q.get(k)]))
}

export function useAddress() {
  const [address, setAddress] = useState(read)
  useEffect(() => {
    const onPop = () => setAddress(read())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const go = useCallback((next, { replace = false } = {}) => {
    const url = new URL(window.location.href)
    for (const k of KEYS) { if (next[k]) url.searchParams.set(k, next[k]); else url.searchParams.delete(k) }
    window.history[replace ? 'replaceState' : 'pushState'](null, '', url)
    setAddress(read())
  }, [])
  return [address, go]
}

export const inviteLink = code => window.location.origin + window.location.pathname + '?invite=' + code
// Accepts the whole link or just the code. Null if there is no code in it.
export const codeFrom = text => (text.match(/[0-9a-f]{64}/i) || [null])[0]?.toLowerCase() || null

// Someone new signs up, confirms by email and lands on the StudyStyle home page, not back on their
// invite. So the code is remembered on this device and offered when they next open Agile Space.
const KEY = 'agile-pending-invite'
export function rememberInvite(code) { try { if (code) localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() })) } catch { /* private browsing */ } }
export function forgetInvite() { try { localStorage.removeItem(KEY) } catch { /* private browsing */ } }
export function rememberedInvite() {
  try {
    const { code, at } = JSON.parse(localStorage.getItem(KEY)) || {}
    return code && Date.now() - at < 14 * 864e5 ? code : null
  } catch { return null }
}

const LAST = 'agile-last-project'
export function rememberProject(id) { try { localStorage.setItem(LAST, id) } catch { /* private browsing */ } }
export function lastProject() { try { return localStorage.getItem(LAST) } catch { return null } }
