import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' }

// Dev only: serve other built StudyStyle apps on this same address, so they share one sign-in,
// as they do on the real site. Build them first with `npm run build` in each folder.
const NEIGHBOURS = { '/signin': '../studystyle/dist', '/apps/agile-space': '../agile-space-main/dist' }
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
      if (!fs.existsSync(file)) { res.statusCode = 404; return res.end(`Not built yet: ${mount}`) }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream')
      fs.createReadStream(file).pipe(res)
    })
  },
}

// The drawing library fetches its fonts when they are needed. We host them ourselves (at ./excalidraw/fonts),
// so no other website is contacted. lib/fonts.js tells the library where they are.
const FONTS = path.resolve(HERE, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts')
const hostFonts = {
  name: 'host-excalidraw-fonts',
  configureServer(server) {
    server.middlewares.use('/excalidraw/fonts', (req, res, next) => {
      const file = path.join(FONTS, decodeURIComponent((req.url || '').split('?')[0]))
      if (!file.startsWith(FONTS) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return next()
      res.setHeader('Content-Type', 'font/woff2')
      fs.createReadStream(file).pipe(res)
    })
  },
  writeBundle(options) { fs.cpSync(FONTS, path.join(options.dir, 'excalidraw/fonts'), { recursive: true }) },
}

// Settings come from this folder's .env.local or, without one, the sign-in page's (the same Supabase project;
// that file holds only the two public values). Only the URL and the anon key may reach the browser: the service
// role key's name isn't in envPrefix, so Vite never exposes it.
export default defineConfig({
  base: './',
  plugins: [react(), serveNeighbours, hostFonts],
  envDir: fs.existsSync(path.join(HERE, '.env.local')) ? HERE : path.resolve(HERE, '../studystyle'),
  envPrefix: ['VITE_', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'],
  define: { 'process.env.IS_PREACT': JSON.stringify('false') }, // the drawing library's docs ask for this with Vite
  server: { port: 5179, strictPort: true },
  build: { chunkSizeWarningLimit: 3000 },
})
