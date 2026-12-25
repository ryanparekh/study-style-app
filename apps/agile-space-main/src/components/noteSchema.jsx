// What a note can contain. Anything else, including anything pasted in, is dropped by the editor.
import { createContext, useContext } from 'react'
import { Node, NodeViewWrapper, ReactNodeViewRenderer, mergeAttributes } from '@tiptap/react'
import { Paragraph } from '@tiptap/extension-paragraph'
import StarterKit from '@tiptap/starter-kit'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { Placeholder } from '@tiptap/extensions'

// Gives the board cards in a note their names and pictures: { boards, open(id) }.
export const BoardsContext = createContext({ boards: [], open() {} })

// The latest picture of a board, its name, Open and Remove. Removing it from the note keeps the board.
export function BoardCard({ id, onRemove }) {
  const { boards, open } = useContext(BoardsContext)
  const board = boards.find(b => b.id === id)
  return (
    <div className="ag-sketch">
      {board && <button type="button" className="ag-sketch-canvas" onClick={() => open(id)} aria-label={`Open ${board.name}`}>{board.picture ? <img src={board.picture} alt="" draggable="false" /> : <span>Nothing drawn yet</span>}</button>}
      <div className="ag-sketch-foot">
        <b>{board ? board.name : 'This board has been deleted'}</b>
        {onRemove && <button type="button" className="ag-textlink" onClick={onRemove} title="Takes it out of this note. The board itself is kept.">Remove</button>}
        {board && <button type="button" className="ag-act" onClick={() => open(id)}>Open</button>}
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
    <NodeViewWrapper contentEditable={false}><BoardCard id={node.attrs.board} onRemove={editor.isEditable ? deleteNode : null} /></NodeViewWrapper>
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
