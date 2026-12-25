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
export const byPosition = (a, b) => a.position - b.position || String(a.id).localeCompare(String(b.id))
export const matches = (q, ...parts) => !q.trim() || parts.join(' ').toLowerCase().includes(q.trim().toLowerCase())
