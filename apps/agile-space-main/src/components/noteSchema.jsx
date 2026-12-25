// What a note can contain. Anything else, including anything pasted in, is dropped by the editor.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes } from '@tiptap/react'
import { Paragraph } from '@tiptap/extension-paragraph'
import StarterKit from '@tiptap/starter-kit'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'
import SketchFrame from './SketchFrame.jsx'

// What the board cards in a note need: the boards, which one is being drawn on here (`live`), and what the buttons do.
export const BoardsContext = createContext({ boards: [], live: null, open() {} })

// A sketch in a note: its latest picture or, once clicked, a working drawing area that fills the note until it is saved.
// Without `onRemove` it is only to look at. Removing it from the note keeps the board.
export function BoardCard({ id, writing = false, onRemove }) {
  const { boards, live, busy, frame, url, draw, finish, moved, open } = useContext(BoardsContext)
  const [saying, setSaying] = useState({ text: '' })
  const board = boards.find(b => b.id === id)
  const drawing = writing && live === id
  const name = board?.name || (drawing ? 'Sketch' : 'This board has been deleted')
  const card = useRef(null), was = useRef(false)
  useEffect(() => { if (was.current && !drawing) card.current.scrollIntoView({ block: 'nearest' }); was.current = drawing }, [drawing])
  const picture = board?.picture ? <img src={board.picture} alt="" draggable="false" /> : <span>Nothing drawn yet</span>
  return (
    <div ref={card} className={'ag-sketch' + (drawing ? ' live' : '')}>
      {drawing ? <SketchFrame key={id} url={url(id)} name={name} handle={frame} onSaying={setSaying} onMoved={(copy, called) => moved(id, copy, called)} />
        : board && (onRemove ? <button type="button" className="ag-sketch-canvas" disabled={busy} onClick={() => draw(id)} aria-label={`Draw on ${name}`}>{picture}</button> : <div className="ag-sketch-canvas still">{picture}</div>)}
      <div className="ag-sketch-foot">
        <b>{name}</b>
        {drawing && <span role="status" className={saying.warn ? 'warn' : ''}>{saying.text}</span>}
        {onRemove && !drawing && <button type="button" className="ag-textlink" onClick={onRemove} title="Takes it out of this note. The board itself is kept.">Remove</button>}
        {(board || drawing) && <button type="button" className="ag-textlink" disabled={busy} onClick={() => open(id)} title="Opens in a new tab">Open in Whiteboard</button>}
        {drawing ? <button type="button" className="ag-act" disabled={busy} onClick={finish}>{saying.watching ? 'Close sketch' : 'Save sketch'}</button>
          : board && onRemove && <button type="button" className="ag-act" disabled={busy} onClick={() => draw(id)}>Draw</button>}
      </div>
    </div>
  )
}

const Whiteboard = Node.create({
  name: 'whiteboard', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({ board: { default: null, parseHTML: el => el.getAttribute('data-board'), renderHTML: a => ({ 'data-board': a.board }) } }),
  parseHTML: () => [{ tag: 'div[data-board]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(({ node, deleteNode, editor }) => (
    <NodeViewWrapper contentEditable={false}><BoardCard id={node.attrs.board} writing onRemove={editor.isEditable ? deleteNode : null} /></NodeViewWrapper>
  )),
})

// Handwritten is ordinary text in another style, so it can be switched back.
const Text = Paragraph.extend({
  addAttributes: () => ({ style: { default: null, parseHTML: el => (el.classList.contains('hand') ? 'hand' : null), renderHTML: a => (a.style === 'hand' ? { class: 'hand' } : {}) } }),
})

export const extensions = [
  StarterKit.configure({
    paragraph: false, heading: { levels: [2, 3] }, bulletList: { HTMLAttributes: { class: 'bullets' } }, trailingNode: false,
    blockquote: false, code: false, codeBlock: false, horizontalRule: false, link: false, orderedList: false, strike: false, underline: false,
  }),
  Text, Whiteboard,
  TaskList.configure({ HTMLAttributes: { class: 'checks' } }), TaskItem,
  Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
  Placeholder.configure({ placeholder: 'Write here…' }),
]
