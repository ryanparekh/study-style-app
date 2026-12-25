import { useEffect, useRef } from 'react'

// A modal on a dark shade. Closes on Escape or a click on the shade, keeps Tab inside,
// and puts focus back where it was when it closes.
export default function Dialog({ label, onClose, className = '', light = false, as: Tag = 'div', onSubmit, children }) {
  const box = useRef(null)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const before = document.activeElement
    const el = box.current
    // Focus the first field marked data-autofocus, otherwise the dialog itself (its label is read out).
    const first = el.querySelector('[data-autofocus]')
    ;(first || el).focus()
    return () => { if (before && document.contains(before)) before.focus() }
  }, [])

  function onKeyDown(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close.current?.(); return }
    if (e.key !== 'Tab') return
    const items = [...box.current.querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null)
    if (!items.length) return
    const a = items[0], z = items[items.length - 1]
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
  }

  return (
    <div className={'ag-shade ag-fade' + (light ? ' light' : '')} onMouseDown={e => { if (e.target === e.currentTarget) close.current?.() }} onKeyDown={onKeyDown}>
      <Tag ref={box} className={'ag-dlg ag-pop ' + className} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onSubmit={onSubmit} noValidate={Tag === 'form' ? true : undefined}>
        {children}
      </Tag>
    </div>
  )
}
