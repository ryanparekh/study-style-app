import { useEffect, useRef, useState } from 'react'

const SAID = { saved: 'Saved', saving: 'Saving…', offline: 'Not connected. Your drawing is kept on this device', toobig: 'Too big to save. Remove something large', watching: '' }

// The Whiteboard app, small, inside a note (see lib/small.js there). `handle.current.finish()` saves the drawing and
// gives back { ok, picture }.
export default function SketchFrame({ url, name, handle, onSaying, onMoved }) {
  const frame = useRef(null)
  const [ready, setReady] = useState(false)
  const latest = useRef({}); latest.current = { onSaying, onMoved }

  useEffect(() => {
    const origin = new URL(url, window.location.href).origin
    let up = false, done = null
    const hear = e => {
      const m = e.data
      if (e.source !== frame.current?.contentWindow || e.origin !== origin || m?.app !== 'whiteboard') return
      if (m.type === 'ready') { if (!up) { up = true; setReady(true); frame.current.contentWindow.focus() } }
      if (m.type === 'state') latest.current.onSaying({ text: SAID[m.state] || '', warn: m.state === 'offline' || m.state === 'toobig', watching: m.state === 'watching' })
      if (m.type === 'moved') latest.current.onMoved(m.board, m.name)
      if (m.type === 'finished') done?.(m)
    }
    window.addEventListener('message', hear)
    const mine = {
      finish: () => (!up ? Promise.resolve({ ok: true }) : new Promise(resolve => {
        done = resolve
        frame.current.contentWindow.postMessage({ app: 'agile-space', type: 'finish' }, origin)
        setTimeout(() => resolve({ ok: false }), 8000)
      })),
    }
    handle.current = mine
    return () => { window.removeEventListener('message', hear); if (handle.current === mine) handle.current = null }
  }, [url, handle])

  return (
    <div className="ag-sketch-live">
      {!ready && <span role="status">Getting your pens out…</span>}
      <iframe ref={frame} src={url} title={`Draw on ${name}`} allow="clipboard-read; clipboard-write" className={ready ? '' : 'wait'} />
    </div>
  )
}
