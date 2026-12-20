import { createClient } from '@supabase/supabase-js'

// Both values come from apps/interncrawl-main/.env.local (SUPABASE_URL, SUPABASE_ANON_KEY).
const url = import.meta.env.SUPABASE_URL
const anonKey = import.meta.env.SUPABASE_ANON_KEY

export const configured = Boolean(url && anonKey)
export const supabase = configured ? createClient(url, anonKey) : null
