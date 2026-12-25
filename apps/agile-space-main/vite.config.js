import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Only the project URL and the public (anon) key may reach the browser.
// The service role key starts with SUPABASE_SERVICE..., which is NOT listed
// in envPrefix, so Vite never exposes it.

// Dev only: serve the built StudyStyle sign-in page at /signin/ on this same address, so
// sign-in and Agile Space share one origin (and one session), as they do on the real site.
// Build the sign-in page first:  npm --prefix ../studystyle run build
const HERE = path.dirname(fileURLToPath(import.meta.url))
const SIGNIN_DIST = path.resolve(HERE, '../studystyle/dist')

// Settings come from this folder's .env.local. Without one, use the sign-in page's: every StudyStyle
// app shares one Supabase project, and that file holds only the two public values.
const ENV_DIR = fs.existsSync(path.join(HERE, '.env.local')) ? HERE : path.resolve(HERE, '../studystyle')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' }
const serveSignin = {
  name: 'serve-signin-dev',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const [url, qs] = (req.url || '').split('?')
      if (url !== '/signin' && !url.startsWith('/signin/')) return next()
      if (url === '/signin') { res.statusCode = 301; res.setHeader('Location', '/signin/' + (qs ? '?' + qs : '')); return res.end() }
      let file = path.join(SIGNIN_DIST, url.slice('/signin/'.length))
      if (!file.startsWith(SIGNIN_DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(SIGNIN_DIST, 'index.html')
      if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('Build the sign-in page first: npm --prefix ../studystyle run build') }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream')
      fs.createReadStream(file).pipe(res)
    })
  },
}

export default defineConfig({
  base: './',
  plugins: [react(), serveSignin],
  envDir: ENV_DIR,
  envPrefix: ['VITE_', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'],
  server: { port: 5178, strictPort: true },
})
