// "Blank board" and four light starters. Each gives back simple shapes that Excalidraw turns into a drawing.
const C = { orange: '#ffd8a8', yellow: '#ffec99', green: '#b2f2bb', blue: '#a5d8ff', violet: '#d0bfff', pink: '#fcc2d7', none: 'transparent' }
const box = (x, y, width, height, text, backgroundColor = C.none, extra = {}) => ({
  type: 'rectangle', x, y, width, height, backgroundColor, fillStyle: 'solid', roundness: { type: 3 }, ...(text ? { label: { text, fontSize: 20 } } : {}), ...extra })
const words = (x, y, text, fontSize = 20, extra = {}) => ({ type: 'text', x, y, text, fontSize, ...extra })
const arrow = (x, y, dx, dy, extra = {}) => ({ type: 'arrow', x, y, width: Math.abs(dx), height: Math.abs(dy), points: [[0, 0], [dx, dy]], ...extra })

const storyboard = () => ['1. Hook', '2. The problem', '3. What we found', '4. Our answer', '5. The numbers', '6. What to do next'].flatMap((t, i) => {
  const x = (i % 3) * 340, y = 90 + Math.floor(i / 3) * 330
  return [words(x, y, t), box(x, y + 36, 290, 165, '', [C.orange, C.pink, C.yellow, C.green, C.blue, C.violet][i]), words(x, y + 214, 'Who speaks:', 16), words(x, y + 240, 'What to say:', 16)]
}).concat(words(0, 0, 'Presentation storyboard', 36))

const essay = () => [
  words(0, 0, 'Essay plan', 36),
  box(0, 80, 900, 70, 'The question', C.orange), box(0, 180, 900, 70, 'My answer in one sentence', C.yellow),
  ...['Point 1', 'Point 2', 'Point 3'].flatMap((t, i) => [box(i * 310, 290, 280, 70, t, C.blue), box(i * 310, 375, 280, 90, 'Evidence'), box(i * 310, 480, 280, 90, 'Why it matters')]),
  box(0, 610, 435, 80, 'The other side of the argument', C.pink), box(465, 610, 435, 80, 'Conclusion', C.green),
]

const plan = () => [
  words(0, 0, 'Group project plan', 36), box(0, 80, 1160, 70, 'What we have to hand in, and when', C.orange),
  ...['Research', 'Draft', 'Check', 'Hand in'].flatMap((t, i) => [
    box(i * 300, 190, 260, 80, t, [C.pink, C.yellow, C.violet, C.green][i]), ...(i < 3 ? [arrow(i * 300 + 266, 230, 28, 0)] : []),
    words(i * 300, 292, 'Who:', 18), words(i * 300, 322, 'By when:', 18)]),
  box(0, 390, 560, 170, '', C.none), words(18, 404, 'Could go wrong'), box(600, 390, 560, 170, '', C.none), words(618, 404, 'Questions to ask'),
]

const revision = () => {
  const topics = [['Topic 1', -400, -190, C.pink], ['Topic 2', 260, -190, C.blue], ['Topic 3', -400, 170, C.yellow], ['Topic 4', 260, 170, C.green]]
  return [
    { ...box(-110, -20, 260, 110, 'Module', C.orange), type: 'ellipse' },
    ...topics.map(([t, x, y, c]) => box(x, y, 220, 80, t, c)),
    arrow(-86, 4, -84, -90), arrow(126, 4, 126, -104), arrow(-86, 68, -88, 96), arrow(126, 68, 126, 108),
    ...topics.flatMap(([, x, y]) => [words(x, y + 94, 'Key idea:', 16), words(x, y + 120, 'Example:', 16)]),
    words(-400, -290, 'Revision map', 36),
  ]
}

export const STARTERS = [
  { id: 'blank', name: 'Blank board', title: 'Untitled board', make: () => [] },
  { id: 'storyboard', name: 'Presentation storyboard', make: storyboard },
  { id: 'essay', name: 'Essay plan', make: essay },
  { id: 'plan', name: 'Group project plan', make: plan },
  { id: 'revision', name: 'Revision map', make: revision },
]

// Loads the drawing library, which the board is about to need anyway.
export async function sceneFor(starter) {
  const shapes = starter.make()
  if (!shapes.length) return { scene: { elements: [], files: {} }, search_text: '' }
  const [{ convertToExcalidrawElements }, { wordsIn }] = await Promise.all([import('@excalidraw/excalidraw'), import('./scene.js')])
  // Text is measured to fit its box, so its font has to be here first.
  try { const f = await new FontFace('Excalifont', `url(${window.EXCALIDRAW_ASSET_PATH}fonts/${LATIN})`).load(); document.fonts.add(f) } catch { /* it still opens; words may sit slightly off centre */ }
  const elements = convertToExcalidrawElements(shapes)
  return { scene: { elements, files: {} }, search_text: wordsIn(elements) }
}
const LATIN = 'Excalifont/Excalifont-Regular-a88b72a24fb54c9f94e3b5fdaa7481c9.woff2'
