import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Only the project URL and the public (anon) key may reach the browser.
// The service role key starts with SUPABASE_SERVICE..., which is NOT listed
// here, so Vite never exposes it.
export default defineConfig({
  base: './',
  plugins: [react()],
  envPrefix: ['VITE_', 'SUPABASE_URL', 'SUPABASE_ANON_KEY'],
  server: { port: 5175 },
})
