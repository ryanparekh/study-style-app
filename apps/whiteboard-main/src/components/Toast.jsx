import { useCallback, useEffect, useRef, useState } from 'react'

// The dark message at the bottom of the screen. say(text, action?, onAction?)
export function useToast() {
  const [toast, setToast] = useState(null)
  const timer = useRef(null)
  const say = useCallback((text, act, go) => {
    clearTimeout(timer.current)
    setToast({ text, act, go, key: Date.now() })
    timer.current = setTimeout(() => setToast(null), act ? 7000 : 5000)
  }, [])
  const clear = useCallback(() => { clearTimeout(timer.current); setToast(null) }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return { toast, say, clear }
}

export function Toast({ toast, onClear }) {
  return (
    <div className="ag-toasts" role="status" aria-live="polite">
      {toast && (
        <div className="ag-toast ag-pop" key={toast.key}>
          <span>{toast.text}</span>
          {toast.act && <button type="button" onClick={() => { onClear(); toast.go?.() }}>{toast.act}</button>}
        </div>
      )}
    </div>
  )
}
