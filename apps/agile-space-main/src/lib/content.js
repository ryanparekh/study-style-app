// Notes and ideas are stored as structured data (the editor's JSON document), never as HTML.
// These helpers read that structure for previews and search. They only ever produce plain text.

function textOf(node) {
  if (!node) return ''
  if (node.type === 'text') return node.text || ''
  if (node.type === 'hardBreak') return '\n'
  return (node.content || []).map(textOf).join('')
}

// One line per paragraph or list item, with "• " for bullets and "✓ " / "○ " for checklist items.
export function previewLines(doc) {
  const out = []
  const walk = (node, prefix = '') => {
    for (const n of node?.content || []) {
      if (n.type === 'bulletList') n.content?.forEach(li => out.push('• ' + textOf(li).trim()))
      else if (n.type === 'taskList') n.content?.forEach(li => out.push((li.attrs?.checked ? '✓ ' : '○ ') + textOf(li).trim()))
      else if (n.type === 'table') n.content?.forEach(row => out.push(row.content.map(c => textOf(c).trim()).join(' · ')))
      else if (n.type === 'sketch') continue
      else { const t = textOf(n).trim(); if (t) out.push(prefix + t) }
    }
  }
  walk(doc)
  return out.filter(l => l.replace(/^[•✓○] /, '').trim())
}

export function previewText(doc) { return previewLines(doc).join('\n') }

// Everything a search should find: all text plus the labels inside sketches.
export function searchText(doc) {
  const parts = []
  const walk = node => {
    if (!node) return
    if (node.type === 'text') parts.push(node.text || '')
    if (node.type === 'sketch') parts.push(...(node.attrs?.labels || []))
    node.content?.forEach(walk)
  }
  walk(doc)
  return parts.join(' ')
}

export function firstSketch(doc) {
  let found = null
  const walk = node => { if (found || !node) return; if (node.type === 'sketch') found = node; else node.content?.forEach(walk) }
  walk(doc)
  return found
}

// A plain one-paragraph document.
export const docFromText = text => ({ type: 'doc', content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }] })

// A sketch picture is only ever shown through <img>, so nothing inside it can run.
export const svgSrc = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
