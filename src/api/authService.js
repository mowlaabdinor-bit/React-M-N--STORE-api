import { isSupabaseConfigured, supabase } from '../lib/supabaseClient'
import { readJSON, removeKey, writeJSON } from '../utils/storage'

const USERS_KEY = 'mini-store-users'
const SESSION_KEY = 'mini-store-session'

function assertLocalFallbackAllowed() {
  if (import.meta.env.PROD) {
    throw new Error(
      'Kimlik doğrulama servisi yapılandırılmamış. Lütfen yönetici ile iletişime geçin.',
    )
  }
}

async function hashPassword(password) {
  const data = new TextEncoder().encode(password)
  const buffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function loadLocalSession() {
  const session = readJSON(SESSION_KEY, null)
  return session &&
    typeof session.id === 'string' &&
    typeof session.email === 'string'
    ? session
    : null
}

function loadLocalUsers() {
  const users = readJSON(USERS_KEY, [])
  return Array.isArray(users) ? users : []
}

function saveLocalSession(account) {
  const session = {
    id: account.id,
    name: account.name || account.email.split('@')[0],
    email: account.email,
  }
  writeJSON(SESSION_KEY, session)
  return session
}

export function mapSupabaseUser(sbUser, fallbackName = '') {
  if (!sbUser) return null
  const email = sbUser.email ?? ''
  const metaName =
    sbUser.user_metadata?.full_name ||
    sbUser.user_metadata?.name ||
    fallbackName ||
    email.split('@')[0] ||
    'Kullanıcı'

  return {
    id: sbUser.id,
    name: String(metaName).trim(),
    email,
    role: sbUser.app_metadata?.role || null,
  }
}

function translateSupabaseAuthError(error, fallbackMessage) {
  const msg = (error?.message || '').toLowerCase()
  if (msg.includes('invalid login credentials')) {
    return 'E-posta veya şifre hatalı.'
  }
  if (msg.includes('email not confirmed')) {
    return 'Lütfen giriş yapmadan önce e-posta adresinize gönderilen bağlantıyı onaylayın.'
  }
  if (
    msg.includes('user already registered') ||
    msg.includes('already exists')
  ) {
    return 'Bu e-posta ile kayıtlı bir hesap zaten var.'
  }
  if (msg.includes('password should be at least')) {
    return 'Şifre en az 6 karakter olmalıdır.'
  }
  if (msg.includes('unable to validate email')) {
    return 'Geçerli bir e-posta adresi girin.'
  }
  return error?.message || fallbackMessage
}

export async function signUpUser({ name, email, password }) {
  const trimmedName = name.trim()
  const normalizedEmail = email.trim().toLowerCase()

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: {
          full_name: trimmedName,
          name: trimmedName,
        },
      },
    })

    if (error) {
      throw new Error(
        translateSupabaseAuthError(error, 'Kayıt işlemi tamamlanamadı.'),
      )
    }

    const needsEmailConfirmation = Boolean(data.user && !data.session)
    const mappedUser = data.session
      ? mapSupabaseUser(data.user, trimmedName)
      : null

    return {
      user: mappedUser,
      needsEmailConfirmation,
      message: needsEmailConfirmation
        ? 'Kayıt başarılı! Hesabınızı aktifleştirmek için e-posta adresinize gönderilen doğrulama bağlantısını onaylayın.'
        : '',
    }
  }

  assertLocalFallbackAllowed()
  const passwordHash = await hashPassword(password)
  const users = loadLocalUsers()
  if (users.some((u) => u.email === normalizedEmail)) {
    throw new Error('Bu e-posta ile kayıtlı bir hesap zaten var.')
  }

  const account = {
    id: crypto.randomUUID(),
    name: trimmedName,
    email: normalizedEmail,
    passwordHash,
  }

  if (!writeJSON(USERS_KEY, [...users, account])) {
    throw new Error(
      'Kayıt oluşturulamadı: tarayıcı depolaması kullanılamıyor.',
    )
  }

  const session = saveLocalSession(account)
  return { user: session, needsEmailConfirmation: false, message: '' }
}

export async function signInUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase()

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    })

    if (error) {
      throw new Error(
        translateSupabaseAuthError(error, 'E-posta veya şifre hatalı.'),
      )
    }

    return mapSupabaseUser(data.user)
  }

  assertLocalFallbackAllowed()
  const passwordHash = await hashPassword(password)
  const account = loadLocalUsers().find(
    (u) => u.email === normalizedEmail && u.passwordHash === passwordHash,
  )

  if (!account) {
    throw new Error('E-posta veya şifre hatalı.')
  }

  return saveLocalSession(account)
}

export async function signOutUser() {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.signOut()
    if (error) {
      console.error('Supabase çıkış hatası:', error)
    }
  }
  removeKey(SESSION_KEY)
}

export async function getInitialUser() {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.getSession()
    if (!error && data?.session?.user) {
      return mapSupabaseUser(data.session.user)
    }
    return null
  }

  if (import.meta.env.PROD) return null
  return loadLocalSession()
}

export function subscribeAuthChanges(onChange) {
  if (!isSupabaseConfigured || !supabase) {
    return () => {}
  }

  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    onChange(session?.user ? mapSupabaseUser(session.user) : null)
  })

  return () => {
    data?.subscription?.unsubscribe()
  }
}
