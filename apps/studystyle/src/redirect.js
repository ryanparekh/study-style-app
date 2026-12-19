// Where to send someone after they sign in: the page they were trying to reach.
// Only same-site relative paths are allowed, so a crafted link can't bounce a
// signed-in student to another website.
export function safeNext(raw) {
  if (!raw || typeof raw !== 'string') return null
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null
  try {
    const u = new URL(raw, window.location.origin)
    if (u.origin !== window.location.origin) return null
    return u.pathname + u.search + u.hash
  } catch {
    return null
  }
}

export function getNext() {
  return safeNext(new URLSearchParams(window.location.search).get('next'))
}
