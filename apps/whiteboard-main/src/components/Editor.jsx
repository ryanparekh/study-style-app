import { useEffect, useRef, useState } from 'react'
import { Excalidraw, MainMenu } from '@excalidraw/excalidraw'
import '@excalidraw/excalidraw/index.css'
import Screen from './Screen.jsx'
import Shortcuts from './Shortcuts.jsx'
import { Back, Picture, StudyStyleMark } from './icons.jsx'
import { Toast, useToast } from './Toast.jsx'
import { HOME } from '../lib/signin.js'
import { useBoard } from '../lib/useBoard.js'
import { pictureOf } from '../lib/scene.js'
import { SMALL, onFinish, tell } from '../lib/small.js'

const SAVED = { saved: 'Saved', saving: 'Saving…', offline: 'Not connected. Your work is kept on this device', toobig: 'This board is too big to save. Remove something large' }
const OPTIONS = { canvasActions: { loadScene: false, saveToActiveFile: false, export: false, toggleTheme: false } }

// One board, filling the page. Everything inside the drawing area is the library's own; we add only the bar above it.
// Inside a note (SMALL) there is no bar: the note shows the name, whether it has saved, and the way out.
export default function Editor({ id, api, me, back, tab, notice, onNoticed, onMoved, onHome }) {
  const board = useBoard(api, id, me, onMoved)
  const { status, mode, saved } = board
  const name = board.board?.name || ''
  const ex = useRef(null)
  const canvas = useRef(null)
  const [renaming, setRenaming] = useState(null)
  const [keys, setKeys] = useState(false) // our list of shortcuts
  const [busy, setBusy] = useState(false)
  const { toast, say, clear } = useToast()

  useEffect(() => { if (name) document.title = name + ' · Whiteboard'; return () => { document.title = 'Whiteboard · StudyStyle' } }, [name])
  useEffect(() => { if (notice && status === 'ready') { say(notice); onNoticed() } }, [notice, status, say, onNoticed])

  // ---- inside a note
  useEffect(() => { if (status !== 'loading') tell('ready') }, [status])
  useEffect(() => { if (status === 'ready') tell('state', { state: mode.editing ? saved : 'watching' }) }, [status, saved, mode.editing])
  const finish = useRef(board.finish); finish.current = board.finish
  useEffect(() => onFinish(async () => tell('finished', await finish.current())), [])

  function goBack() {
    if (!back) { onHome(); return }
    if (tab) window.close()
    setTimeout(() => window.location.assign(back), tab ? 300 : 0) // still here if the browser wouldn't close it
  }
  async function leave(e) {
    e?.preventDefault()
    setBusy(true)
    await board.leave()
    goBack()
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
      const url = URL.createObjectURL(await pictureOf({ elements, appState: x.getAppState(), files: x.getFiles() }))
      Object.assign(document.createElement('a'), { href: url, download: (name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Board') + '.png' }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch { say('That picture didn’t save. Try again') }
  }

  // Our own shortcuts open wherever the library would show its Help window, which is mostly links to its website.
  const typing = e => e.target.closest?.('input, textarea, [contenteditable="true"]')
  const onKey = e => { board.onActive(); if (e.key === '?' && !typing(e)) { e.preventDefault(); e.stopPropagation(); setKeys(true) } }
  const onClick = e => { if (e.target.closest?.('.help-icon')) { e.preventDefault(); e.stopPropagation(); setKeys(true) } }
  function onChange(elements, appState, files) {
    if (appState.openDialog?.name === 'help') { ex.current?.updateScene({ appState: { openDialog: null } }); setKeys(true) } // any other way in
    board.onChange(elements, appState, files)
  }

  const home = <button type="button" className="ag-cta" onClick={goBack}>{back ? 'Back to note' : 'Go to my boards'}</button>
  if (status === 'loading') return <Screen title="Opening your board…" />
  if (status === 'failed') return <Screen title="We can’t open this board"><p>Check your connection and try again.</p><div className="ag-form-foot end"><button type="button" className="ag-cta" onClick={board.again}>Try again</button></div></Screen>
  if (status === 'gone') return <Screen title="You can’t open this board"><p>It may have been deleted, or it belongs to a group you’re not in.</p>{!SMALL && <div className="ag-form-foot end">{home}</div>}</Screen>

  const wayBack = back ? 'Back to note' : 'My boards'
  return (
    <div className="wb-page">
      {!SMALL && <header className="wb-bar">
        <a className="wb-logo" href={HOME} aria-label="StudyStyle: all your apps" onClick={async e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); await board.leave(); window.location.assign(HOME) }}><StudyStyleMark size={24} /></a>
        <button type="button" className="wb-btn" onClick={leave} disabled={busy}><Back /><span>{busy ? 'Saving…' : wayBack}</span></button>
        {renaming === null
          ? <button type="button" className="wb-name" title="Rename" aria-label={`${name}. Rename this board`} onClick={() => setRenaming(name)}>{name}</button>
          : <form className="wb-rename" onSubmit={rename}><input autoFocus aria-label="Board name" maxLength={120} value={renaming} onFocus={e => e.target.select()} onChange={e => setRenaming(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Escape') setRenaming(null) }} /></form>}
        {mode.editing && <span className={'wb-saved' + (saved === 'offline' || saved === 'toobig' ? ' warn' : '')} role="status">{SAVED[saved]}</span>}
        <button type="button" className="wb-btn wb-pic" onClick={savePicture} aria-label="Save as picture"><Picture /><span>Save as picture</span></button>
      </header>}
      {!mode.editing && (
        <div className="wb-turn" role="status">
          <span>{mode.you ? 'You have this board open in another tab.' : mode.free ? `${first(mode.who)} has stopped drawing.` : `${first(mode.who)} is drawing. You can look around, and draw when they finish.`}</span>
          {(mode.you || mode.free) && <button type="button" className="ag-cta" onClick={() => board.takeOver().catch(() => say('That didn’t work. Check your connection and try again'))}>{mode.you ? 'Draw here instead' : 'Start drawing'}</button>}
        </div>
      )}
      <div ref={canvas} className="wb-canvas" onPointerDownCapture={board.onActive} onKeyDownCapture={onKey} onClickCapture={onClick} onPasteCapture={board.onActive} onDropCapture={board.onActive}>
        <Excalidraw excalidrawAPI={x => { ex.current = x; board.attach(x) }} initialData={{ ...board.initial, scrollToContent: true }} onChange={onChange} validateEmbeddable={false} viewModeEnabled={!mode.editing}
          name={name} langCode="en" theme="light" aiEnabled={false} UIOptions={OPTIONS} autoFocus>
          <MainMenu>
            {!SMALL && <MainMenu.Item onSelect={() => leave()}>{wayBack}</MainMenu.Item>}
            {!SMALL && <MainMenu.Item onSelect={() => setRenaming(name)}>Rename board</MainMenu.Item>}
            <MainMenu.Item onSelect={savePicture}>Save as picture</MainMenu.Item>
            <MainMenu.Separator />
            <MainMenu.DefaultItems.SearchMenu />
            <MainMenu.Item onSelect={() => setKeys(true)} shortcut="?">Shortcuts</MainMenu.Item>
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.Separator />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
          </MainMenu>
        </Excalidraw>
      </div>
      {keys && <Shortcuts onClose={() => setKeys(false)} />}
      <Toast toast={toast} onClear={clear} />
    </div>
  )
}
const first = full => (full || '').trim().split(/\s+/)[0] || 'Someone'
