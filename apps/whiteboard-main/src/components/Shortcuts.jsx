import Dialog from './Dialog.jsx'
import { Cross } from './icons.jsx'

const MAC = /Mac|iPhone|iPad/.test(navigator.platform)
const CMD = MAC ? '⌘' : 'Ctrl', SHIFT = MAC ? '⇧' : 'Shift'
// The keys students are most likely to want. They are the drawing library's own, so check them when it is upgraded.
const LIST = [
  ['Tools', [['Select', 'V'], ['Move around', 'H'], ['Rectangle', 'R'], ['Diamond', 'D'], ['Circle', 'O'], ['Arrow', 'A'], ['Line', 'L'], ['Draw', 'P'], ['Text', 'T'], ['Picture', '9'], ['Rubber', 'E']]],
  ['Editing', [['Undo', CMD, 'Z'], ['Redo', CMD, SHIFT, 'Z'], ['Copy', CMD, 'C'], ['Paste', CMD, 'V'], ['Duplicate', CMD, 'D'], ['Group', CMD, 'G'], ['Select everything', CMD, 'A'], ['Delete', 'Delete']]],
  ['Getting around', [['Move the board', 'Space', 'drag'], ['Zoom in', CMD, '+'], ['Zoom out', CMD, '−'], ['See everything', SHIFT, '1'], ['Find on the board', CMD, 'F'], ['This list', '?']]],
]

export default function Shortcuts({ onClose }) {
  return (
    <Dialog label="Shortcuts" onClose={onClose} className="wb-keys">
      <div className="ag-dlg-top"><h2>Shortcuts</h2><button type="button" className="ag-x" data-autofocus onClick={onClose} aria-label="Close"><Cross /></button></div>
      <div className="wb-keys-cols">
        {LIST.map(([name, rows]) => (
          <section key={name}><h3>{name}</h3>
            <dl>{rows.map(([what, ...keys]) => <div key={what}><dt>{what}</dt><dd>{keys.map(k => <kbd key={k}>{k}</kbd>)}</dd></div>)}</dl>
          </section>
        ))}
      </div>
    </Dialog>
  )
}
