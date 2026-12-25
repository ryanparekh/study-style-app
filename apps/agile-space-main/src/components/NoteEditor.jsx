import { useState } from 'react'
import Dialog from './Dialog.jsx'
import DocView from './DocView.jsx'
import { Chevron, Cross, Icon } from './icons.jsx'

// Notes and ideas open here. Stage 1 shows the layout and the stored note; typing
// (Tiptap), sketching (Excalidraw) and saving as you type arrive in Stage 5.
export default function NoteEditor({ item, head, onClose, say }) {
  const [title, setTitle] = useState(item?.title || '')
  const later = () => say('Writing and sketching arrive in Stage 5')

  return (
    <Dialog as="form" label={head} onClose={onClose} onSubmit={e => { e.preventDefault(); onClose() }} className="ag-note">
      <div className="ag-note-tb">
        <span className="ag-note-head">{head}</span>
        <div className="ag-tools" role="toolbar" aria-label="Note tools">
          <button type="button" className="ag-tool aa" aria-label="Text style" aria-expanded="false" onClick={later}>Aa<Chevron /></button>
          <button type="button" className="ag-tool" aria-pressed="false" onClick={later}><Icon name="bullets" size={20} width={2} />Bullets</button>
          <button type="button" className="ag-tool" aria-pressed="false" onClick={later}><Icon name="checklist" size={20} width={2} />Checklist</button>
          <button type="button" className="ag-tool" aria-pressed="false" onClick={later}><Icon name="sketch" size={20} width={2} />Sketch</button>
        </div>
        <span className="ag-note-end"><button type="button" className="ag-x" onClick={onClose} aria-label="Close"><Cross /></button></span>
      </div>
      <div className="ag-note-body">
        <input className="ag-note-title" data-autofocus autoComplete="off" aria-label="Title" placeholder="Title" value={title} onChange={e => setTitle(e.target.value)} />
        <DocView doc={item?.content} />
      </div>
      <div className="ag-note-foot"><span>Saves when you close it</span><button type="submit" className="ag-cta">Done</button></div>
    </Dialog>
  )
}
