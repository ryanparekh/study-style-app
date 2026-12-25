// ?small shows one board without our bar, so an Agile Space note can hold a small working drawing area.
// The two talk by message: we say how saving is going, and the note says when they have finished drawing.
export const SMALL = window.parent !== window && new URLSearchParams(window.location.search).has('small')
if (SMALL) document.documentElement.classList.add('wb-small')

// Both apps are on the same site. Only the dev server's samples are on two addresses.
const DEV = import.meta.env.DEV
export const tell = (type, more) => { if (SMALL) window.parent.postMessage({ app: 'whiteboard', type, ...more }, DEV ? '*' : window.location.origin) }
export function onFinish(fn) {
  const hear = e => { if (e.source === window.parent && (DEV || e.origin === window.location.origin) && e.data?.app === 'agile-space' && e.data.type === 'finish') fn() }
  window.addEventListener('message', hear)
  return () => window.removeEventListener('message', hear)
}
