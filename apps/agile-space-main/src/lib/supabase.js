import { createClient } from '@supabase/supabase-js'

// Both values come from apps/agile-space-main/.env.local (SUPABASE_URL, SUPABASE_ANON_KEY).
// Only these two may reach the browser; the service role key never does.
const url = import.meta.env.SUPABASE_URL
const anonKey = import.meta.env.SUPABASE_ANON_KEY

// A request on a dead connection can hang for minutes. Give up after 20 seconds so the student is told.
const withLimit = (input, init = {}) => fetch(input, { ...init, signal: init.signal || AbortSignal.timeout(20000) })

export const configured = Boolean(url && anonKey)
export const supabase = configured ? createClient(url, anonKey, { global: { fetch: withLimit } }) : null
