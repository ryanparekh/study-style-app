// Notes and ideas are stored as structured data (the editor's JSON document), never as HTML.
// These helpers read that structure for previews and search. They only ever produce plain text.

function textOf(node) {
  if (!node) return ''
  if (node.type === 'text') return node.text || ''
  if (node.type === 'hardBreak') return '\n'
  return (node.content || []).map(textOf).join('')
}
function walk(node, visit) { if (!node) return; visit(node); node.content?.forEach(n => walk(n, visit)) }

// One line per paragraph or list item, with "• " for bullets and "✓ " / "○ " for checklist items.
export function previewText(doc) {
  const out = []
  for (const n of doc?.content || []) {
    if (n.type === 'bulletList') n.content?.forEach(li => out.push('• ' + textOf(li).trim()))
    else if (n.type === 'taskList') n.content?.forEach(li => out.push((li.attrs?.checked ? '✓ ' : '○ ') + textOf(li).trim()))
    else if (n.type === 'table') n.content?.forEach(row => out.push((row.content || []).map(c => textOf(c).trim()).filter(Boolean).join(' · ')))
    else out.push(textOf(n).trim())
    if (out.length > 12) break // cards show three lines
  }
  return out.filter(l => l.replace(/^[•✓○] /, '').trim()).join('\n')
}

// The boards shown in a note, in order. A note stores only each board's ID.
export function boardIds(doc) { const ids = []; walk(doc, n => { if (n.type === 'whiteboard' && n.attrs?.board) ids.push(n.attrs.board) }); return ids }

// Everything a search should find: all the text, plus the names of and words on its boards.
export function searchText(doc, boards = []) {
  const parts = []
  walk(doc, n => { if (n.type === 'text') parts.push(n.text || '') })
  for (const id of boardIds(doc)) { const b = boards.find(x => x.id === id); if (b) parts.push(b.name, b.search_text) }
  return parts.join(' ')
}
export const isBlank = doc => { let any = false; walk(doc, n => { if ((n.type === 'text' && n.text.trim()) || n.type === 'whiteboard') any = true }); return !any }
