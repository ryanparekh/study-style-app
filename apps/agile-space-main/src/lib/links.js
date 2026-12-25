// Web links people paste, such as a shared Google Doc or a Word file on OneDrive.

// The full address, or null if it isn't one. "docs.google.com/..." without https:// is fine.
export function webLink(text) {
  const t = text.trim()
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t)
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : null
  } catch { return null }
}

const EXT = { doc: 'doc docx odt pages rtf txt md', slides: 'ppt pptx odp key', sheet: 'xls xlsx ods numbers csv', pdf: 'pdf', picture: 'png jpg jpeg gif webp heic heif' }
const KIND = { doc: 'Document', slides: 'Slides', sheet: 'Spreadsheet', pdf: 'PDF', picture: 'Picture', link: 'Link', file: 'File' }
// What a file or link is: doc, slides, sheet, pdf, picture, link or file. Google and Microsoft say it in the address.
export function kindOf({ file_name, url }) {
  if (url) {
    if (/docs\.google\.com\/document|\/:w:\//.test(url)) return 'doc'
    if (/docs\.google\.com\/presentation|\/:p:\//.test(url)) return 'slides'
    if (/docs\.google\.com\/spreadsheets|\/:x:\//.test(url)) return 'sheet'
    return 'link'
  }
  const ext = (file_name || '').split('.').pop().toLowerCase()
  return Object.keys(EXT).find(k => EXT[k].split(' ').includes(ext)) || 'file'
}
export const kindName = f => KIND[kindOf(f)]
export const siteOf = url => new URL(url).hostname.replace(/^www\./, '')
// What to call a pasted link until someone gives it a name.
export const linkName = url => { const k = kindOf({ url }); return k === 'link' ? siteOf(url) : 'Shared ' + KIND[k].toLowerCase() }
