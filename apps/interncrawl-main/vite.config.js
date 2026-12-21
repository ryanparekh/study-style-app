import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Only the project URL and the public (anon) key may reach the browser.
// The service role key starts with SUPABASE_SERVICE..., which is NOT listed
// here, so Vite never exposes it.

// Dev only: serve the built StudyStyle sign-in app at /signin/ on this same address, so
// sign-in and the dashboard share one origin (as they do in production). Build the sign-in
// app first:  cd ../studystyle && npx vite build
const SIGNIN_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../studystyle/dist')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json' }
const serveSignin = {
  name: 'serve-signin-dev',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = (req.url || '').split('?')[0]
      if (url !== '/signin' && !url.startsWith('/signin/')) return next()
      if (url === '/signin') { res.statusCode = 301; res.setHeader('Location', '/signin/' + (req.url.includes('?') ? '?' + req.url.split('?')[1] : '')); return res.end() }
      let file = path.join(SIGNIN_DIST, url.slice('/signin/'.length))
      if (!file.startsWith(SIGNIN_DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(SIGNIN_DIST, 'index.html')
      if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('Build the sign-in app first: cd ../studystyle && npx vite build') }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream')
      fs.createReadStream(file).pipe(res)
    })
  },
}

// Dev only: /admin opens the admin page (admin.html).
const adminRoute = {
  name: 'admin-route-dev',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const [url, qs] = (req.url || '').split('?')
      if (url === '/admin' || url === '/admin/') { res.statusCode = 302; res.setHeader('Location', '/admin.html' + (qs ? '?' + qs : '')); return res.end() }
      next()
    })
  },
}

export default defineConfig({
  base: './',
  plugins: [react(), serveSignin, adminRoute],
  build: { rollupOptions: { input: { main: path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'index.html'), admin: path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'admin.html') } } },
  envPrefix: ['VITE_', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'],
  server: { port: 5175 },
})
