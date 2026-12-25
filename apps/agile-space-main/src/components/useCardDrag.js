import { useCallback, useEffect, useRef, useState } from 'react'

// Dragging cards with a mouse, finger or pen. A mouse drags as soon as it moves; a finger has to hold
// for a moment first, so swiping still scrolls. Columns are marked data-col and cards data-card.
// Gives back the card in hand and the gap it would drop into: { id, col, before } (before: the next card, or null).
const HOLD = 260
const EDGE = 70

export function useCardDrag(onDrop) {
  const root = useRef(null)
  const ghost = useRef(null)
  const d = useRef(null) // the drag under way
  const swallow = useRef(false) // the click that ends a drag shouldn't open the card
  const drop = useRef(onDrop)
  drop.current = onDrop
  const [drag, setDrag] = useState(null)

  const place = useCallback(() => {
    const g = d.current
    if (!g?.active) return
    if (ghost.current) ghost.current.style.transform = `translate(${g.x - g.dx}px, ${g.y - g.dy}px) rotate(1.5deg)`
    // The column under the pointer, or the nearest one.
    let best = null, near = Infinity
    for (const c of root.current.querySelectorAll('[data-col]')) {
      const r = c.getBoundingClientRect()
      const away = Math.max(r.left - g.x, 0, g.x - r.right) + Math.max(r.top - g.y, 0, g.y - r.bottom)
      if (away < near) { near = away; best = c }
    }
    g.column = best
    const next = [...best.querySelectorAll('[data-card]')].find(c => { if (c.dataset.card === g.id) return false; const r = c.getBoundingClientRect(); return g.y < r.top + r.height / 2 })
    const spot = { col: best.dataset.col, before: next?.dataset.card || null }
    if (spot.col !== g.spot?.col || spot.before !== g.spot?.before) { g.spot = spot; setDrag({ id: g.id, w: g.w, h: g.h, ...spot }) }
  }, [])

  const end = useCallback(save => {
    const g = d.current
    if (!g) return
    d.current = null
    clearTimeout(g.timer); cancelAnimationFrame(g.raf); g.off()
    if (!g.active) return
    document.documentElement.classList.remove('ag-dragging')
    swallow.current = true; setTimeout(() => { swallow.current = false }, 0)
    setDrag(null)
    if (save && g.spot) drop.current(g.id, g.spot.col, g.spot.before)
  }, [])

  // Scrolls the column, or the page on a phone, when the card is held near an edge.
  const creep = useCallback(() => {
    const g = d.current
    if (!g?.active) return
    const list = g.column?.querySelector('.ag-scroll')
    const inside = list && list.scrollHeight > list.clientHeight + 1 && getComputedStyle(list).overflowY !== 'visible'
    const r = inside ? list.getBoundingClientRect() : { top: 0, bottom: window.innerHeight }
    const by = g.y < r.top + EDGE ? -Math.min(1, (r.top + EDGE - g.y) / EDGE) : g.y > r.bottom - EDGE ? Math.min(1, (g.y - r.bottom + EDGE) / EDGE) : 0
    if (by) { if (inside) list.scrollTop += by * 11; else window.scrollBy(0, by * 13); place() }
    g.raf = requestAnimationFrame(creep)
  }, [place])

  const begin = useCallback(() => {
    const g = d.current
    if (!g || g.active) return
    const r = g.el.getBoundingClientRect()
    Object.assign(g, { active: true, dx: g.startX - r.left, dy: g.startY - r.top, w: r.width, h: r.height })
    document.documentElement.classList.add('ag-dragging')
    window.getSelection()?.removeAllRanges()
    place(); creep()
  }, [place, creep])

  // Stops a phone scrolling while a card is in hand. It has to be in place before the touch starts.
  useEffect(() => {
    const el = root.current
    const hold = e => { if (d.current?.active) e.preventDefault() }
    const menu = e => { if (d.current?.touch) e.preventDefault() }
    el.addEventListener('touchmove', hold, { passive: false })
    el.addEventListener('contextmenu', menu)
    return () => { el.removeEventListener('touchmove', hold); el.removeEventListener('contextmenu', menu); end(false) }
  }, [end])
  // The floating card appears a moment after the drag starts, so put it under the pointer.
  useEffect(() => { if (drag) place() }, [drag, place])

  function onPointerDown(e, id) {
    if (e.button !== 0 || d.current) return
    const touch = e.pointerType === 'touch'
    const g = d.current = { id, el: e.currentTarget, pointer: e.pointerId, touch, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY }
    const move = ev => {
      if (ev.pointerId !== g.pointer) return
      g.x = ev.clientX; g.y = ev.clientY
      if (!g.active) {
        if (Math.hypot(g.x - g.startX, g.y - g.startY) < (touch ? 10 : 5)) return
        if (touch) { end(false); return } // they are scrolling
        begin()
      }
      place()
    }
    const up = ev => { if (ev.pointerId === g.pointer) end(true) }
    const cancel = ev => { if (ev.pointerId === g.pointer) end(false) }
    const key = ev => { if (ev.key === 'Escape' && g.active) { ev.preventDefault(); end(false) } }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', key)
    g.off = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', key)
    }
    if (touch) g.timer = setTimeout(begin, HOLD)
  }

  return { root, ghost, drag, onPointerDown, wasDrag: () => swallow.current }
}
