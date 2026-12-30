import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

function isValidSupabaseConfig(url, key) {
  if (!url || !key) return false
  if (
    url.includes('your-project-id') ||
    key.includes('your-supabase-anon-key')
  ) {
    return false
  }

  try {
    const parsed = new URL(url)
    if (import.meta.env.PROD) {
      return parsed.protocol === 'https:'
    }
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

let client = null

if (isValidSupabaseConfig(supabaseUrl, supabaseAnonKey)) {
  try {
    client = createClient(supabaseUrl, supabaseAnonKey)
  } catch (err) {
    console.warn('Supabase istemcisi başlatılamadı, yerel/API moduna geçiliyor:', err)
    client = null
  }
}

export const supabase = client
export const isSupabaseConfigured = Boolean(client)
