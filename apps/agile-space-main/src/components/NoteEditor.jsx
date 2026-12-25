import { useEffect, useMemo, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import Dialog from './Dialog.jsx'
import DocView from './DocView.jsx'
import { BoardsContext, extensions } from './noteSchema.jsx'
import { useDoc } from './useDoc.js'
import { Chevron, Cross, Expand, Icon, Shrink } from './icons.jsx'
import { isBlank } from '../lib/content.js'

const EMPTY = { type: 'doc', content: [{ type: 'paragraph' }] }
const filled = content => (content?.content?.length ? content : EMPTY)
const STATE = { saved: 'Saved', saving: 'Saving…', offline: 'Not connected. Your writing is kept on this device', toobig: 'This is too long to save. Move some of it into a new note', conflict: 'Not saved yet', gone: 'Not saved' }

// Notes and ideas are written here, in a panel or filling the page. They save as you type (see useDoc).
// only: why it can't be changed by you, like "Only Leo can change this". Then it is only to read.
export default function NoteEditor({ kind, id, item, head, only, full, me, groupId, groupName, boards, namer, actions, say, onSaved, boardFrame, onOpenBoard, onDelete, onFull, onClose }) {
  const [title, setTitle] = useState(item?.title || '')
  const [menu, setMenu] = useState(false)
  const [broken, setBroken] = useState(false) // made by something newer than this page: show it, but don't edit it
  const [busy, setBusy] = useState(false)
  const now = useRef({ title: item?.title || '' })
  const menuBtn = useRef(null)
  const body = useRef(null)

  const doc = useDoc({ kind, id, item, me, groupId, actions, onSaved, read: () => ({ title: now.current.title, content: now.current.editor.getJSON() }) })
  const editor = useEditor({
    extensions, content: filled(item?.content), enableContentCheck: true,
    onContentError: () => setBroken(true),
    onUpdate: () => doc.changed(),
    editorProps: { attributes: { class: 'ag-doc', role: 'textbox', 'aria-multiline': 'true', 'aria-label': kind === 'idea' ? 'Idea' : 'Note' } },
  }, [id])
  now.current.editor = editor
  const on = useEditorState({ editor, selector: ({ editor: e }) => ({
    h2: e.isActive('heading', { level: 2 }), h3: e.isActive('heading', { level: 3 }), hand: e.isActive('paragraph', { style: 'hand' }), bold: e.isActive('bold'),
    bullets: e.isActive('bulletList'), checks: e.isActive('taskList'), table: e.isActive('table') }) })

  const setAll = row => { now.current.title = row.title; setTitle(row.title); editor.commands.setContent(filled(row.content), { emitUpdate: false }) }
  const stopped = doc.state === 'conflict' || doc.state === 'gone'
  useEffect(() => { editor.setEditable(!stopped && !broken && !only, false) }, [editor, stopped, broken, only])

  // A teammate's newer version appears by itself, as long as there is nothing of yours it would replace.
  useEffect(() => {
    if (item && item.version > (doc.version() ?? 0) && doc.clean()) { setAll(item); doc.adopt(item) }
  }, [item?.version]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- drawing in the note. One sketch at a time is a working drawing area; the rest are pictures.
  const [live, setLive] = useState(null)
  const frame = useRef(null)
  const KEPT = 'Not connected. Your drawing is kept on this device. Open the sketch again when you’re back and it will save'
  // Saves what is being drawn and turns it back into a picture. Gives back whether it saved.
  async function putDown() {
    if (!live) return true
    const res = await (frame.current?.finish() ?? { ok: true })
    if (!res.ok) return false
    await Promise.race([actions.boardDrawn(live, res.picture), new Promise(r => setTimeout(r, 3000))])
    setLive(null)
    return true
  }
  async function finish() { setBusy(true); if (!await putDown()) say(KEPT); setBusy(false) }
  async function draw(board) {
    setBusy(true)
    if (await putDown()) setLive(board); else say(KEPT)
    setBusy(false)
  }
  // Someone else changed the board meanwhile, so Whiteboard kept this drawing as a copy. It goes in just below.
  function moved(from, copy, name) {
    let at = null
    editor.state.doc.descendants((n, pos) => { if (at === null && n.type.name === 'whiteboard' && n.attrs.board === from) at = pos + n.nodeSize })
    if (at === null) return
    editor.commands.insertContentAt(at, { type: 'whiteboard', attrs: { board: copy } })
    actions.boardDrawn(copy, null)
    setLive(copy)
    say(`Someone else changed this sketch, so yours is kept below it as “${name}”`)
  }

  async function close() {
    if (broken) { onClose(); return }
    if (stopped) { say(doc.state === 'gone' ? 'Bring it back or let it go first' : 'Choose which version to keep first'); return }
    setBusy(true)
    const drawn = await putDown() // first, as it can add a sketch to the note
    const ok = await Promise.race([doc.save(), new Promise(r => setTimeout(r, 6000))])
    setBusy(false)
    if (!doc.clean() && doc.isStopped()) return // it has just turned out that they need to choose
    onClose()
    if (!ok && doc.version() === null && isBlank(editor.getJSON()) && !title.trim()) return
    if (!ok) say('Not connected. Your writing is kept on this device and will save when you’re back')
    else if (!drawn) say(KEPT)
  }

  async function sketch() {
    setBusy(true)
    try {
      // The note is saved first, so nothing written so far depends on the board working out.
      doc.changed()
      if (!await doc.save() && doc.version() !== null) throw new Error('Not saved')
      if (!await putDown()) throw new Error('Not saved')
      const board = await actions.createBoard(`${(title.trim() || 'Untitled').slice(0, 110)} sketch`)
      editor.chain().insertContentAt(editor.state.selection.to, [{ type: 'whiteboard', attrs: { board } }, { type: 'paragraph' }]).run() // after a selected sketch, not over it
      setLive(board)
      await doc.save()
    } catch { say('That didn’t work. Check your connection and try again') }
    setBusy(false)
  }
  // The whole Whiteboard app, in a new tab. The tab has to be opened during the click itself, or the browser blocks it.
  async function openBoard(board) {
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    setBusy(true)
    const ok = (live !== board || await putDown()) && (await doc.save() || doc.clean())
    setBusy(false)
    if (ok) onOpenBoard(board, id, tab); else { tab?.close(); say('Your work has to save first. Check your connection') }
  }

  // ---- someone else changed it while you were writing
  const who = doc.theirs ? namer.first(doc.theirs.updated_by) : ''
  async function choose(which) {
    setBusy(true)
    try {
      if (which === 'both') {
        const mine = { id: crypto.randomUUID(), title: `${(title.trim() || 'Untitled').slice(0, 185)} (my version)`, content: editor.getJSON(), version: null }
        const r = await actions.saveDoc(kind, mine)
        if (r.status !== 'saved') throw new Error('Not saved')
        say('Yours is saved as a separate ' + kind)
      }
      if (which === 'mine') await doc.insist(doc.theirs); else { setAll(doc.theirs); doc.adopt(doc.theirs) }
    } catch { say('That didn’t save. Check your connection and try again') }
    setBusy(false)
  }

  const run = fn => () => { setMenu(false); fn(editor.chain().focus()).run() }
  const styles = [
    ['Heading', on.h2, c => c.setNode('heading', { level: 2 }), { fontSize: 20, fontWeight: 800 }],
    ['Subheading', on.h3, c => c.setNode('heading', { level: 3 }), { fontSize: 17, fontWeight: 700 }],
    ['Text', !on.h2 && !on.h3 && !on.hand, c => c.setNode('paragraph', { style: null }), { fontSize: 16 }],
    ['Handwritten', on.hand, c => c.setNode('paragraph', { style: 'hand' }), { fontFamily: 'var(--hand)', fontSize: 22, fontWeight: 700 }],
  ]
  const more = on.table
    ? [['Add a row', c => c.addRowAfter()], ['Add a column', c => c.addColumnAfter()], ['Remove this row', c => c.deleteRow()], ['Remove this column', c => c.deleteColumn()], ['Remove table', c => c.deleteTable()]]
    : [['Add a table', c => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true })]]
  const locked = stopped || broken || !!only || busy || !!live // while drawing, the sketch covers the writing
  const inTable = on.table // boards can't go inside a table cell

  const inner = <>
    <div className="ag-note-tb">
      <span className="ag-note-head">{full ? <button type="button" className="ag-textlink" onClick={close}>Back to {groupName}</button> : head}</span>
      {!only && <div className="ag-tools" role="toolbar" aria-label={`${kind === 'idea' ? 'Idea' : 'Note'} tools`} onMouseDown={e => { if (e.target.closest('button')) e.preventDefault() }}>
        <button ref={menuBtn} type="button" className={'ag-tool aa' + (menu ? ' on' : '')} aria-label="Text style" aria-haspopup="menu" aria-expanded={menu} disabled={locked} onClick={e => { setMenu(m => !m); if (e.detail === 0) setTimeout(() => menuBtn.current.parentElement.querySelector('.ag-styles button')?.focus(), 0) }}>Aa<Chevron /></button>
        <button type="button" className="ag-tool" aria-pressed={on.bullets} disabled={locked} onClick={run(c => c.toggleBulletList())}><Icon name="bullets" size={20} width={2} />Bullets</button>
        <button type="button" className="ag-tool" aria-pressed={on.checks} disabled={locked} onClick={run(c => c.toggleTaskList())}><Icon name="checklist" size={20} width={2} />Checklist</button>
        <button type="button" className="ag-tool" disabled={locked || inTable} title={inTable ? 'Move out of the table first' : undefined} onClick={sketch}><Icon name="sketch" size={20} width={2} />Sketch</button>
        {menu && <>
          <button type="button" className="ag-catch" aria-label="Close the menu" tabIndex={-1} onClick={() => setMenu(false)} />
          <div className="ag-styles ag-pop" role="menu" onKeyDown={e => {
            const items = [...e.currentTarget.querySelectorAll('button')], i = items.indexOf(document.activeElement)
            if (e.key === 'Escape') { e.stopPropagation(); setMenu(false); menuBtn.current.focus() } // only the menu, not the note
            if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus() }
            if (e.key === 'ArrowUp') { e.preventDefault(); items[(i + items.length - 1) % items.length].focus() }
          }}>
            {styles.map(([name, active, go, style]) => <button key={name} type="button" role="menuitemradio" aria-checked={active} className={active ? 'on' : ''} style={style} onClick={run(go)}>{name}</button>)}
            <hr />
            <button type="button" role="menuitemcheckbox" aria-checked={on.bold} className={on.bold ? 'on' : ''} style={{ fontWeight: 800 }} onClick={run(c => c.toggleBold())}>Bold</button>
            {more.map(([name, go]) => <button key={name} type="button" role="menuitem" onClick={run(go)}>{name}</button>)}
          </div>
        </>}
      </div>}
      <span className="ag-note-end">
        <button type="button" className="ag-x" onClick={async () => { if (!await putDown()) say(KEPT); else if (doc.version() !== null || await doc.save()) onFull(!full); else say('Write something first') }} aria-label={full ? 'Show in a panel' : 'Open as a full page'} title={full ? 'Show in a panel' : 'Open as a full page'}>{full ? <Shrink /> : <Expand />}</button>
        <button type="button" className="ag-x" onClick={close} aria-label="Close"><Cross /></button>
      </span>
    </div>
    {doc.state === 'conflict' && (
      <section className="ag-clash" aria-label="Two versions">
        <p><b>{who} changed this while you were writing.</b> Both versions are safe. Which one should the group see?</p>
        <div className="ag-clash-two">
          <div><h3>Your version</h3><div className="ag-clash-doc"><b>{title || 'Untitled'}</b><DocView doc={editor.getJSON()} /></div><button type="button" className="ag-act" disabled={busy} onClick={() => choose('mine')}>Use mine</button></div>
          <div><h3>{who === 'Former member' ? 'Their' : who + '’s'} version</h3><div className="ag-clash-doc"><b>{doc.theirs.title}</b><DocView doc={doc.theirs.content} /></div><button type="button" className="ag-act" disabled={busy} onClick={() => choose('theirs')}>Use theirs</button></div>
        </div>
        <button type="button" className="ag-cta" disabled={busy} onClick={() => choose('both')}>Keep both</button>
      </section>
    )}
    {doc.state === 'gone' && (
      <section className="ag-clash" aria-label="Deleted"><p><b>Someone deleted this {kind} while you were writing.</b></p>
        <div className="ag-form-foot end"><button type="button" className="ag-textlink" onClick={() => { doc.forget(); onClose() }}>Let it go</button><button type="button" className="ag-cta" onClick={() => doc.insist(null)}>Bring it back</button></div></section>
    )}
    <div className="ag-note-mid" hidden={doc.state === 'conflict'}><div ref={body} className={'ag-note-body' + (live ? ' drawing' : '')} onMouseDown={e => {
      if (e.target !== body.current || locked) return // below the last line: carry on writing at the end
      e.preventDefault()
      const last = editor.state.doc.lastChild
      if (last && last.type.name !== 'paragraph' && !last.isTextblock) editor.chain().insertContentAt(editor.state.doc.content.size, { type: 'paragraph' }).focus('end').run(); else editor.commands.focus('end')
    }}>
      <input className="ag-note-title" data-autofocus={item ? undefined : true} autoComplete="off" aria-label="Title" placeholder="Title" maxLength={200} readOnly={stopped || broken || !!only} value={title}
        onChange={e => { setTitle(e.target.value); now.current.title = e.target.value; doc.changed() }}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); editor.commands.setTextSelection(0); editor.view.focus() } }} />
      {only ? <DocView doc={item?.content} /> : broken ? <><p className="ag-small">This was written in a newer version. Refresh the page to edit it.</p><DocView doc={item?.content} /></> : <EditorContent editor={editor} />}
    </div></div>
    <div className="ag-note-foot">
      {onDelete && <button type="button" className="ag-textlink red ag-left" onClick={() => onDelete(() => doc.forget())}>Delete</button>}
      <span role="status" className={['offline', 'toobig', 'conflict', 'gone'].includes(doc.state) ? 'warn' : ''}>{only || (!item && doc.version() === null && doc.state === 'saved' ? 'Saves as you write' : STATE[doc.state])}</span>
      <button type="button" className="ag-cta" disabled={busy} onClick={close}>{only ? 'Done' : 'Save'}</button>
    </div>
  </>

  const latest = useRef({}); latest.current = { openBoard, draw, finish, moved }
  const ctx = useMemo(() => ({
    boards, live, busy, frame, url: boardFrame,
    draw: b => latest.current.draw(b), finish: () => latest.current.finish(), open: b => latest.current.openBoard(b), moved: (...a) => latest.current.moved(...a),
  }), [boards, live, busy, boardFrame])
  return (
    <BoardsContext.Provider value={ctx}>
      {full ? <main className="ag-root ag-fullnote"><div className="ag-dlg ag-note" aria-label={head}>{inner}</div></main> : <Dialog label={head} onClose={() => (menu ? setMenu(false) : close())} className="ag-note">{inner}</Dialog>}
    </BoardsContext.Provider>
  )
}
