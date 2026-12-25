import { exportToBlob, getSceneVersion } from '@excalidraw/excalidraw'

const BACK = '#ffffff'
// What a search should find: every word on the board.
export const wordsIn = elements => elements.map(e => (e.type === 'text' ? e.originalText || e.text : e.type === 'frame' ? e.name : '')).filter(Boolean).join(' ').slice(0, 200000)

// Changes whenever something that gets saved changes, including a pasted picture finishing loading.
export const markOf = (elements, state, files) => [getSceneVersion(elements), elements.length, elements.filter(e => e.type === 'image' && files[e.fileId]).length, state.viewBackgroundColor, state.gridModeEnabled].join('|')

// The whole board as a picture, no side longer than `side`.
export async function pictureOf({ elements, appState, files }, { side, scale = 1 } = {}) {
  if (!elements.length) return blank()
  return exportToBlob({
    elements, files, mimeType: 'image/png', exportPadding: 24,
    appState: { exportBackground: true, viewBackgroundColor: appState.viewBackgroundColor || BACK },
    ...(side ? { maxWidthOrHeight: side } : { getDimensions: (w, h) => { const k = Math.min(scale, 8000 / Math.max(w, h)); return { width: w * k, height: h * k, scale: k } } }),
  })
}
function blank() {
  const c = Object.assign(document.createElement('canvas'), { width: 32, height: 18 })
  const g = c.getContext('2d'); g.fillStyle = BACK; g.fillRect(0, 0, 32, 18)
  return new Promise(r => c.toBlob(r, 'image/png'))
}
