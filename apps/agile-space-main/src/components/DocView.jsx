import { Tick } from './icons.jsx'
import { BoardCard } from './noteSchema.jsx'

// Draws a stored note (the editor's JSON document) as plain React elements, to read rather than edit. Only known
// node types are drawn and text is always text, so nothing in a note can run as code.
function Inline({ nodes }) {
  return (nodes || []).map((n, i) => {
    if (n.type === 'hardBreak') return <br key={i} />
    if (n.type !== 'text') return null
    let el = n.text
    for (const m of n.marks || []) {
      if (m.type === 'bold') el = <strong>{el}</strong>
      if (m.type === 'italic') el = <em>{el}</em>
    }
    return <span key={i}>{el}</span>
  })
}

function Block({ node }) {
  const kids = node.content || []
  const blocks = list => (list || []).map((b, j) => <Block key={j} node={b} />)
  switch (node.type) {
    case 'paragraph': return <p className={node.attrs?.style === 'hand' ? 'hand' : undefined}><Inline nodes={kids} /></p>
    case 'heading': return node.attrs?.level === 3 ? <h3><Inline nodes={kids} /></h3> : <h2><Inline nodes={kids} /></h2>
    case 'bulletList': return <ul className="bullets">{kids.map((li, i) => <li key={i}>{blocks(li.content)}</li>)}</ul>
    case 'taskList': return (
      <ul className="checks">
        {kids.map((li, i) => <li key={i} data-checked={!!li.attrs?.checked}><span className="ag-check" aria-hidden="true"><Tick /></span><div>{blocks(li.content)}</div></li>)}
      </ul>
    )
    case 'table': return <table><tbody>{kids.map((r, i) => <tr key={i}>{(r.content || []).map((c, j) => (c.type === 'tableHeader' ? <th key={j}>{blocks(c.content)}</th> : <td key={j}>{blocks(c.content)}</td>))}</tr>)}</tbody></table>
    case 'whiteboard': return <BoardCard id={node.attrs?.board} />
    default: return null
  }
}

export default function DocView({ doc }) {
  return <div className="ag-doc">{(doc?.content || []).map((n, i) => <Block key={i} node={n} />)}</div>
}
