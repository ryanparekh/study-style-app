// Writing that hasn't reached the database yet, kept on this device so a dropped connection or a closed tab can't lose it.
const SESSION = crypto.randomUUID()
// Held for as long as this tab is open, so another tab can tell whether a draft belongs to one that is still going.
navigator.locks?.request('agile-' + SESSION, () => new Promise(() => {}))

const PREFIX = 'agile-draft:'
const key = (me, group, kind, id) => [PREFIX + me, group, kind, id].join(':')
export function keepDraft(me, group, kind, { id, title, content, version }) {
  try { localStorage.setItem(key(me, group, kind, id), JSON.stringify({ title, content, version, session: SESSION })); return true } catch { return false }
}
export function dropDraft(me, group, kind, id) { try { localStorage.removeItem(key(me, group, kind, id)) } catch { /* private browsing */ } }

// Drafts for this project that no open tab is still working on.
export async function leftOverDrafts(me, group) {
  const found = []
  try {
    const open = new Set((await navigator.locks?.query())?.held.map(l => l.name) || [])
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(`${PREFIX}${me}:${group}:`)) continue
      const d = JSON.parse(localStorage.getItem(k))
      if (d.session === SESSION || !open.has('agile-' + d.session)) { const [kind, id] = k.split(':').slice(-2); found.push({ kind, id, ...d }) }
    }
  } catch { /* private browsing */ }
  return found
}
