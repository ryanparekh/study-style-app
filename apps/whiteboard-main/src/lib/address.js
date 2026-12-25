// ?board=<id> opens a board. &back=<path> is where "Back to note" goes; with &tab=1 the note is still open in the tab
// that opened this one, so going back closes this tab. (&small is in small.js.)
import { useCallback, useEffect, useState } from 'react'

// Only a path on this same site, so a crafted link can't send anyone elsewhere.
function safePath(raw) {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null
  try { const u = new URL(raw, window.location.origin); return u.origin === window.location.origin ? u.pathname + u.search + u.hash : null } catch { return null }
}
const read = () => { const q = new URLSearchParams(window.location.search); return { board: q.get('board'), back: safePath(q.get('back')), tab: q.has('tab') } }

export function useAddress() {
  const [address, setAddress] = useState(read)
  useEffect(() => {
    const onPop = () => setAddress(read())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const go = useCallback((board, { replace = false } = {}) => {
    const url = new URL(window.location.href)
    if (board) url.searchParams.set('board', board); else { url.searchParams.delete('board'); url.searchParams.delete('back'); url.searchParams.delete('tab') }
    window.history[replace ? 'replaceState' : 'pushState'](null, '', url)
    setAddress(read())
  }, [])
  return [address, go]
}
