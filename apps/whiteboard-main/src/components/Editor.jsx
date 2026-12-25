import { useEffect, useRef, useState } from 'react'
import { Excalidraw, MainMenu } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import Screen from './Screen.jsx'
import { Back, Picture, StudyStyleMark } from './icons.jsx'
import { Toast, useToast } from './Toast.jsx'
import { HOME } from '../lib/signin.js'
import { useBoard } from '../lib/useBoard.js'
import { pictureOf } from '../lib/scene.js'

const SAVED = { saved: 'Saved', saving: 'Saving…', offline: 'Not connected. Your work is kept on this device', toobig: 'This board is too big to save. Remove something large' }
const OPTIONS = { canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: false } }

// One board, filling the page. Everything inside the drawing area is the library's own; we add only the bar above it.
export default function Editor({ id, api, me, back, notice, onNoticed, onMoved, onHome }) {
  const board = useBoard(api, id, me, onMoved)
  const { status, mode, saved } = board
  const name = board.board?.name || ''
  const ex = useRef(null)
  const canvas = useRef(null)
  const [renaming, setRenaming] = useState(null)
  const [busy, setBusy] = useState(false)
  const { toast, say, clear } = useToast()

  useEffect(() => { if (name) document.title = name + ' · Whiteboard'; return () => { document.title = 'Whiteboard · StudyStyle' } }, [name])
  useEffect(() => { if (notice && status === 'ready') { say(notice); onNoticed() } }, [notice, status, say, onNoticed])

  async function leave(e) {
    e?.preventDefault()
    setBusy(true)
    await board.leave()
    if (back) window.location.assign(back); else onHome()
  }
  async function rename(e) {
    e?.preventDefault()
    const next = renaming?.trim()
    setRenaming(null)
    setTimeout(() => canvas.current?.querySelector('.excalidraw-container')?.focus(), 0) // so shortcuts and paste work straight away
    if (!next || next === name) return
    board.setName(next)
    try { await api.renameBoard(id, next) } catch { board.setName(name); say('That name didn’t save. Check your connection and try again') }
  }
  async function savePicture() {
    const x = ex.current, elements = x.getSceneElements()
    if (!elements.length) { say('There’s nothing on the board yet'); return }
    try {
      const url = URL.createObjectURL(await pictureOf({ elements, appState: x.getAppState(), files: x.getFiles() }, { scale: 2 }))
      Object.assign(document.createElement('a'), { href: url, download: (name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Board') + '.png' }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch { say('That picture didn’t save. Try again') }
  }

  const home = <button type="button" className="ag-cta" onClick={() => (back ? window.location.assign(back) : onHome())}>{back ? 'Back to note' : 'Go to my boards'}</button>
  if (status === 'loading') return <Screen title="Opening your board…" />
  if (status === 'failed') return <Screen title="We can’t open this board"><p>Check your connection and try again.</p><div className="ag-form-foot end"><button type="button" className="ag-cta" onClick={board.again}>Try again</button></div></Screen>
  if (status === 'gone') return <Screen title="You can’t open this board"><p>It may have been deleted, or it belongs to a group you’re not in.</p><div className="ag-form-foot end">{home}</div></Screen>

  const wayBack = back ? 'Back to note' : 'My boards'
  return (
    <div className="wb-page">
      <header className="wb-bar">
        <a className="wb-logo" href={HOME} aria-label="StudyStyle: all your apps" onClick={async e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); await board.leave(); window.location.assign(HOME) }}><StudyStyleMark size={24} /></a>
        <button type="button" className="wb-btn" onClick={leave} disabled={busy}><Back /><span>{busy ? 'Saving…' : wayBack}</span></button>
        {renaming === null
          ? <button type="button" className="wb-name" title="Rename" aria-label={`${name}. Rename this board`} onClick={() => setRenaming(name)}>{name}</button>
          : <form className="wb-rename" onSubmit={rename}><input autoFocus aria-label="Board name" maxLength={120} value={renaming} onFocus={e => e.target.select()} onChange={e => setRenaming(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Escape') setRenaming(null) }} /></form>}
        {mode.editing && <span className={'wb-saved' + (saved === 'offline' || saved === 'toobig' ? ' warn' : '')} role="status">{SAVED[saved]}</span>}
        <button type="button" className="wb-btn wb-pic" onClick={savePicture} aria-label="Save as picture"><Picture /><span>Save as picture</span></button>
      </header>
      {!mode.editing && (
        <div className="wb-turn" role="status">
          <span>{mode.you ? 'You have this board open in another tab.' : mode.free ? `${first(mode.who)} has stopped drawing.` : `${first(mode.who)} is drawing. You can look around, and draw when they finish.`}</span>
          {(mode.you || mode.free) && <button type="button" className="ag-cta" onClick={() => board.takeOver().catch(() => say('That didn’t work. Check your connection and try again'))}>{mode.you ? 'Draw here instead' : 'Start drawing'}</button>}
        </div>
      )}
      <div ref={canvas} className="wb-canvas" onPointerDownCapture={board.onActive} onKeyDownCapture={board.onActive} onPasteCapture={board.onActive} onDropCapture={board.onActive}>
        <Excalidraw excalidrawAPI={x => { ex.current = x; board.attach(x) }} initialData={{ ...board.initial, scrollToContent: true }} onChange={board.onChange} viewModeEnabled={!mode.editing}
          name={name} langCode="en" theme="light" aiEnabled={false} UIOptions={OPTIONS} autoFocus>
          <MainMenu>
            <MainMenu.Item onSelect={() => leave()}>{wayBack}</MainMenu.Item>
            <MainMenu.Item onSelect={() => setRenaming(name)}>Rename board</MainMenu.Item>
            <MainMenu.Item onSelect={savePicture}>Save as picture</MainMenu.Item>
            <MainMenu.Separator />
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.DefaultItems.Help />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.Separator />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
            <MainMenu.Separator />
            <MainMenu.ItemLink href="./licences.txt">Licences</MainMenu.ItemLink>
          </MainMenu>
        </Excalidraw>
      </div>
      <Toast toast={toast} onClear={clear} />
    </div>
  )
}
const first = full => (full || '').trim().split(/\s+/)[0] || 'Someone'
