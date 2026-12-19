import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Only the project URL and the public (anon) key may reach the browser.
// base './' lets the built site work from any folder (e.g. /signin/).
export default defineConfig({
  base: './',
  plugins: [react()],
  envPrefix: ['VITE_', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'],
  server: { port: 5176 },
})
