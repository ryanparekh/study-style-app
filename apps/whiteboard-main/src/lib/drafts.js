// Drawing that hasn't reached the database yet, kept on this device so a dropped connection or a closed tab
// can't lose it. One per student per board: { scene, images, version, session }.
const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open('studystyle-whiteboard', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('drafts')
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})
async function run(mode, fn) {
  const db = await open()
  try { return await new Promise((resolve, reject) => { const t = db.transaction('drafts', mode); const r = fn(t.objectStore('drafts')); t.oncomplete = () => resolve(r.result); t.onerror = t.onabort = () => reject(t.error) }) } finally { db.close() }
}
const key = (me, board) => me + ':' + board
// Private browsing can refuse storage. The board still saves to the database as normal.
export const getDraft = (me, board) => run('readonly', s => s.get(key(me, board))).catch(() => null)
export const putDraft = (me, board, draft) => run('readwrite', s => s.put(draft, key(me, board))).then(() => true, () => false)
export const dropDraft = (me, board) => run('readwrite', s => s.delete(key(me, board))).catch(() => {})
