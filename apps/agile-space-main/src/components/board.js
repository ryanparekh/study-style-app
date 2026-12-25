// Board wording and layout shared by the Board, the task panel and the Huddle.
export const COLS = ['todo', 'doing', 'review', 'done']
export const COL_LABEL = { todo: 'To do', doing: 'In progress', review: 'Review', done: 'Done' }
// The link at the top of each column, its slot in agile_links, and its colour.
export const COL_LINK = {
  todo: { slot: 'brief', label: 'Assignment brief', tint: 'rose' },
  doing: { slot: 'deck', label: 'Slide deck', tint: 'amber' },
  review: { slot: 'first', label: 'What a First looks like', tint: 'violet' },
  done: { slot: 'checklist', label: 'Hand-in checklist', tint: 'green' },
}
export const LINK_NAME = Object.fromEntries(Object.values(COL_LINK).map(l => [l.slot, l.label]))
export const byPosition = (a, b) => a.position - b.position || String(a.id).localeCompare(String(b.id))
// Every word has to be there somewhere, in any order. Accents don't matter.
const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'").toLowerCase()
export const matches = (q, ...parts) => { const all = plain(parts.filter(Boolean).join(' ')); return plain(q).split(/\s+/).every(w => all.includes(w)) }

// Where a card goes to sit just above `before` (or last). Positions are plain numbers, so a new one fits between its
// neighbours. If they are too close together, gives the column's new order instead: { ids }.
export function placeCard(tasks, id, col, before) {
  const cards = tasks.filter(t => t.col === col && t.id !== id).sort(byPosition)
  const found = before ? cards.findIndex(t => t.id === before) : -1
  const i = found < 0 ? cards.length : found
  const a = cards[i - 1]?.position, b = cards[i]?.position
  if (a === undefined) return { position: b === undefined ? 1 : b - 1 }
  if (b === undefined) return { position: a + 1 }
  if (b - a > 1e-6) return { position: (a + b) / 2 }
  const ids = cards.map(t => t.id); ids.splice(i, 0, id)
  return { ids }
}

// "Looks good" belongs to the checker. If nobody was picked, anyone but the person who did the work can say it.
// Someone working alone can sign off their own.
export function canCheck(task, me, members) {
  if (task.checker_id) return task.checker_id === me
  return task.owner_id !== me || members.length === 1
}
