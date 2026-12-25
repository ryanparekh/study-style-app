// Pictures pasted into a board. The library keeps them as data URLs; we store them as files beside the board.
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }
const MAX = 4 * 1024 * 1024
export const toBlob = async dataURL => (await fetch(dataURL)).blob()
export const toDataURL = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob) })

// Storage takes PNG, JPEG, GIF and WebP up to 4 MB. Anything else, SVG included, is redrawn as a flat picture,
// which also means nothing inside an SVG is ever stored.
export async function storable(dataURL) {
  const blob = await toBlob(dataURL)
  if (EXT[blob.type] && blob.size <= MAX) return { blob, ext: EXT[blob.type] }
  const img = new Image()
  img.src = dataURL
  await img.decode()
  const w = img.naturalWidth || 800, h = img.naturalHeight || 600
  for (const side of [2000, 1400, 900]) {
    const k = Math.min(1, side / Math.max(w, h))
    const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) })
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    const out = await new Promise(r => c.toBlob(r, 'image/png'))
    if (out && out.size <= MAX) return { blob: out, ext: 'png' }
  }
  throw new Error('Picture too big')
}
