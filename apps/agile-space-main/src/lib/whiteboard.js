// Boards belong to the Whiteboard app. A note shows that app in a small frame to draw in, or opens it in a new tab;
// Agile Space itself never loads the drawing library.
const WHITEBOARD = import.meta.env.VITE_STUDYSTYLE_WHITEBOARD_URL || '/apps/whiteboard/'
// `back` is this note's own address, for "Back to note".
export const boardUrl = (id, extra) => `${WHITEBOARD}?${new URLSearchParams({ board: id, ...extra })}`
export function noteAddress(project, kind, id, full) {
  const q = new URLSearchParams({ project, [kind]: id })
  if (full) q.set('full', '1')
  return window.location.pathname + '?' + q
}
