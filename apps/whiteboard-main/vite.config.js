import { defineConfig, loadEnv } from 'vite'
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

// The fonts we ship from the drawing library. Each one's licence is in public/licences.txt, so add it there before adding
// it here. Left out on purpose: Virgil (its own notices disagree about commercial use) and Liberation Sans (an old copy
// under the GPL). Neither can be picked in the app.
const SHIPPED = ['Assistant', 'Cascadia', 'ComicShanns', 'Excalifont', 'Lilita', 'Nunito', 'Xiaolai']
// The drawing library fetches its fonts when they are needed. We host them ourselves (at ./excalidraw/fonts),
// so no other website is contacted. lib/fonts.js tells the library where they are.
const FONTS = path.resolve(HERE, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts')
const hostFonts = {
  name: 'host-excalidraw-fonts',
  configureServer(server) {
    server.middlewares.use('/excalidraw/fonts', (req, res, next) => {
      const file = path.join(FONTS, decodeURIComponent((req.url || '').split('?')[0]))
      if (!SHIPPED.includes(path.relative(FONTS, file).split(path.sep)[0]) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return next()
      res.setHeader('Content-Type', 'font/woff2')
      fs.createReadStream(file).pipe(res)
    })
  },
  writeBundle(options) { for (const f of SHIPPED) fs.cpSync(path.join(FONTS, f), path.join(options.dir, 'excalidraw/fonts', f), { recursive: true }) },
}

// The library also lists esm.sh as a spare address for every font. The policy below refuses it, but with a red error in the
// console for each of about 200 fonts, so built copies leave it out. If an upgrade changes this code, the build stops here.
let spareGone = false
const noSpareFonts = {
  name: 'no-spare-fonts', apply: 'build',
  transform(code, id) {
    if (!id.includes('@excalidraw/excalidraw') || !code.includes('ASSETS_FALLBACK_URL')) return
    const out = code.replace(/return (\w+)\.push\(new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)\),\1\}/, 'return $1}')
    if (out !== code) { spareGone = true; return { code: out, map: null } }
  },
  generateBundle() { if (!spareGone) this.error('Excalidraw has changed how it finds its fonts: update noSpareFonts in vite.config.js') },
}

// The browser may only load from, or send to, this site and our Supabase project. The drawing library knows other
// addresses (Excalidraw's servers and esm.sh); this stops it ever reaching them.
// It doesn't limit who may show this app in a frame, so Agile Space notes still can.
const securityPolicy = (supabase, dev) => ({
  name: 'security-policy',
  transformIndexHtml(html) {
    const live = supabase.replace(/^http/, 'ws')
    const policy = Object.entries({
      'default-src': "'self'",
      'script-src': "'self' 'wasm-unsafe-eval'" + (dev ? " 'unsafe-inline'" : ''), // wasm: puts fonts into saved pictures
      'worker-src': "'self' blob:",
      'style-src': "'self' 'unsafe-inline'", // the library styles its own parts inline
      'img-src': `'self' data: blob: ${supabase}`,
      'font-src': "'self' data:",
      'connect-src': `'self' data: blob: ${supabase} ${live}` + (dev ? ' ws://localhost:*' : ''),
      'frame-src': "'none'", 'object-src': "'none'", 'base-uri': "'self'", 'form-action': "'self'",
    }).map(([k, v]) => `${k} ${v.trim()}`).join('; ')
    const tag = '<meta charset="utf-8" />'
    if (!html.includes(tag)) throw new Error('index.html has changed: nowhere to put the security policy')
    return html.replace(tag, `${tag}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`)
  },
})

// Settings come from this folder's .env.local or, without one, the sign-in page's (the same Supabase project;
// that file holds only the two public values). Only the URL and the anon key may reach the browser: the service
// role key's name isn't in envPrefix, so Vite never exposes it.
const ENV_DIR = fs.existsSync(path.join(HERE, '.env.local')) ? HERE : path.resolve(HERE, '../studystyle')
export default defineConfig(({ mode, command }) => ({
  base: './',
  plugins: [react(), serveNeighbours, hostFonts, noSpareFonts, securityPolicy((loadEnv(mode, ENV_DIR, 'SUPABASE_URL').SUPABASE_URL || '').replace(/\/+$/, ''), command === 'serve')],
  envDir: ENV_DIR,
  envPrefix: ['VITE_', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'],
  define: { 'process.env.IS_PREACT': JSON.stringify('false') }, // the drawing library's docs ask for this with Vite
  server: { port: 5179, strictPort: true },
  build: { chunkSizeWarningLimit: 3000 },
}))
