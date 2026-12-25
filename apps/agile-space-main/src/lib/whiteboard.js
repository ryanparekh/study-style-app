// Boards belong to the Whiteboard app. Agile Space only links to it; it never loads the drawing library.
const WHITEBOARD = import.meta.env.VITE_STUDYSTYLE_WHITEBOARD_URL || '/apps/whiteboard/'
// `back` is this note's own address, for "Back to note".
export const boardUrl = (id, back) => `${WHITEBOARD}?board=${id}&back=${encodeURIComponent(back)}`
export function noteAddress(project, kind, id, full) {
  const q = new URLSearchParams({ project, [kind]: id })
  if (full) q.set('full', '1')
  return window.location.pathname + '?' + q
}
