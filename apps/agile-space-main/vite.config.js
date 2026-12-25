import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Only the project URL and the public (anon) key may reach the browser.
// The service role key starts with SUPABASE_SERVICE..., which is NOT listed
// in envPrefix, so Vite never exposes it.

// Dev only: serve the built sign-in page and Whiteboard on this same address, so all three share
// one origin (and one session), as they do on the real site. Build them first:
//   npm --prefix ../studystyle run build && npm --prefix ../whiteboard-main run build
const HERE = path.dirname(fileURLToPath(import.meta.url))

// Settings come from this folder's .env.local. Without one, use the sign-in page's: every StudyStyle
// app shares one Supabase project, and that file holds only the two public values.
const ENV_DIR = fs.existsSync(path.join(HERE, '.env.local')) ? HERE : path.resolve(HERE, '../studystyle')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' }
const NEIGHBOURS = { '/signin': '../studystyle/dist', '/apps/whiteboard': '../whiteboard-main/dist' }
const serveNeighbours = {
  name: 'serve-neighbours-dev',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const [url, qs] = (req.url || '').split('?')
      const mount = Object.keys(NEIGHBOURS).find(m => url === m || url.startsWith(m + '/'))
      if (!mount) return next()
      if (url === mount) { res.statusCode = 301; res.setHeader('Location', mount + '/' + (qs ? '?' + qs : '')); return res.end() }
      const dist = path.resolve(HERE, NEIGHBOURS[mount])
      let file = path.join(dist, decodeURIComponent(url.slice(mount.length + 1)))
      if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html')
      if (!fs.existsSync(file)) { res.statusCode = 404; return res.end(`Not built yet: ${mount}. Run npm run build in its folder.`) }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream')
      fs.createReadStream(file).pipe(res)
    })
  },
}

export default defineConfig({
  base: './',
  plugins: [react(), serveNeighbours],
  envDir: ENV_DIR,
  envPrefix: ['VITE_', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'],
  server: { port: 5178, strictPort: true },
})
