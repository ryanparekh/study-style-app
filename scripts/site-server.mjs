// Local server that lays the site out the way it will be hosted:
//   /landing/, /assessment-prep/, ... (the existing pages, from the repo root)
//   /waitlist/            -> apps/waitlist/dist
//   /signin/              -> apps/studystyle/dist
//   /apps/interncrawl/    -> apps/interncrawl-main/dist
//   /apps/agile-space/    -> apps/agile-space-main/dist
//   /apps/whiteboard/     -> apps/whiteboard-main/dist
// Build the apps first with:  npm run apps:build
// Run with:                   npm run start:site   (http://localhost:5173)
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.argv[2] || process.env.PORT || 5173)

const MOUNTS = [
  ['/waitlist', 'apps/waitlist/dist'],
  ['/signin', 'apps/studystyle/dist'],
  ['/apps/interncrawl', 'apps/interncrawl-main/dist'],
  ['/apps/agile-space', 'apps/agile-space-main/dist'],
  ['/apps/whiteboard', 'apps/whiteboard-main/dist'],
]
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.webm': 'video/webm', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8',
}

function resolve(urlPath) {
  for (const [prefix, dir] of MOUNTS) {
    if (urlPath === prefix || urlPath.startsWith(prefix + '/')) {
      return path.join(root, dir, urlPath.slice(prefix.length))
    }
  }
  return path.join(root, urlPath)
}

http.createServer((req, res) => {
  let urlPath
  try { urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { res.writeHead(400).end('Bad request'); return }
  let file = path.normalize(resolve(urlPath))
  if (!file.startsWith(root)) { res.writeHead(403).end('Forbidden'); return }

  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!urlPath.endsWith('/')) { res.writeHead(301, { Location: urlPath + '/' + (new URL(req.url, 'http://x').search) }).end(); return }
    file = path.join(file, 'index.html')
  }
  if (!fs.existsSync(file)) {
    const built = MOUNTS.some(([p]) => urlPath === p || urlPath.startsWith(p + '/'))
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      .end(built ? 'Not found. Have you built the apps? Run: npm run apps:build' : 'Not found')
    return
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
  fs.createReadStream(file).pipe(res)
}).listen(port, () => console.log(`StudyStyle site on http://localhost:${port}`))
