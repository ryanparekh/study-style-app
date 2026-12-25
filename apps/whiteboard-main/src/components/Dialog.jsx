import { useEffect, useRef } from 'react'

// Open dialogs, newest last. Only the top one answers the keyboard.
const stack = []

// A modal on a dark shade. Closes on Escape or a click on the shade, keeps Tab inside,
// and puts focus back where it was when it closes.
export default function Dialog({ label, onClose, className = '', light = false, as: Tag = 'div', onSubmit, children }) {
  const box = useRef(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const before = document.activeElement
    const el = box.current
    stack.push(el)
    // Focus the first field marked data-autofocus, otherwise the dialog itself (its label is read out).
    const first = el.querySelector('[data-autofocus]')
    ;(first || el).focus({ preventScroll: !first })
    // Listens on the page, not the dialog, so keys still work if the focused button has just gone.
    const onKey = e => {
      if (stack[stack.length - 1] !== el || e.defaultPrevented) return
      if (e.key === 'Escape') { e.preventDefault(); close.current?.(); return }
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll('button,a[href],input,select,textarea,[contenteditable="true"],[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null)
      if (!items.length) return
      const a = items[0], z = items[items.length - 1], at = document.activeElement
      if (!el.contains(at)) { e.preventDefault(); a.focus() }
      else if (e.shiftKey && (at === a || at === el)) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && at === z) { e.preventDefault(); a.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(el), 1)
      if (before && before !== document.body && document.contains(before)) before.focus()
      else stack[stack.length - 1]?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <div className={'ag-shade ag-fade' + (light ? ' light' : '')} onMouseDown={e => { if (e.target === e.currentTarget) close.current?.() }}>
      <Tag ref={box} className={'ag-dlg ag-pop ' + className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onSubmit={onSubmit} noValidate={Tag === 'form' ? true : undefined}>
        {children}
      </Tag>
    </div>
  )
}
