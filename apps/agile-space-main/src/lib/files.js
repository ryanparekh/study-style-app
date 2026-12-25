// Which files can be added, and uploading them with progress. The storage rules check all of this again
// (supabase/migrations/005_storage.sql); checking here first means a clear message instead of a failed upload.
import { supabase } from './supabase.js'

const OFFICE = 'application/vnd.openxmlformats-officedocument.'
const ODF = 'application/vnd.oasis.opendocument.'
const TYPES = {
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown', rtf: 'application/rtf',
  doc: 'application/msword', docx: OFFICE + 'wordprocessingml.document', odt: ODF + 'text', pages: 'application/vnd.apple.pages',
  ppt: 'application/vnd.ms-powerpoint', pptx: OFFICE + 'presentationml.presentation', odp: ODF + 'presentation', key: 'application/vnd.apple.keynote',
  xls: 'application/vnd.ms-excel', xlsx: OFFICE + 'spreadsheetml.sheet', ods: ODF + 'spreadsheet', numbers: 'application/vnd.apple.numbers',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', zip: 'application/zip',
}
const MAX = 25 * 1024 * 1024
const extOf = name => (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase()
export const ACCEPT = Object.keys(TYPES).map(x => '.' + x).join(',')
export const typeOf = name => TYPES[extOf(name)]
// These open in the browser. Anything else is downloaded.
export const opensInTab = name => ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt'].includes(extOf(name))
export function sizeLabel(bytes) { return bytes < 1e6 ? Math.max(1, Math.round(bytes / 1e3)) + ' KB' : (bytes / 1e6).toFixed(1).replace('.0', '') + ' MB' }

// Why this file can't be added, or '' if it can.
export function fileProblem(file) {
  if (/\.(mp4|mov|m4v|avi|mkv|webm|wmv)$/i.test(file.name)) return 'Videos can’t be uploaded here. Share a link to it in Our work instead'
  if (file.size > MAX) return `${file.name} is too big. Files can be up to 25 MB. You could share a link to it instead`
  if (!file.size) return `${file.name} is empty`
  if (!typeOf(file.name)) return 'That kind of file can’t be added. Try a document, slides, a spreadsheet, a PDF, a picture or a zip'
  return ''
}

// Uploads into the group's own private folder and gives back the path. fetch() can't report progress, so this uses XMLHttpRequest.
export async function upload(bucket, folder, file, onProgress) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Signed out')
  const path = `${folder}/${crypto.randomUUID()}.${extOf(file.name)}`
  await new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', `${import.meta.env.SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/${bucket}/${path}`)
    x.setRequestHeader('apikey', import.meta.env.SUPABASE_ANON_KEY)
    x.setRequestHeader('Authorization', 'Bearer ' + session.access_token)
    x.setRequestHeader('Content-Type', typeOf(file.name))
    x.upload.onprogress = e => { if (e.lengthComputable) onProgress?.(e.loaded / e.total) }
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error('Upload failed: ' + x.status)))
    x.onerror = x.onabort = () => reject(new Error('Upload failed'))
    x.send(file)
  })
  return path
}
