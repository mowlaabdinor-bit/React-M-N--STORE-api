import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  getInitialUser,
  signInUser,
  signOutUser,
  signUpUser,
  subscribeAuthChanges,
} from '../api/authService'
import { isSupabaseConfigured } from '../lib/supabaseClient'
import { readJSON } from '../utils/storage'

const SESSION_KEY = 'mini-store-session'

const AuthContext = createContext(null)

function loadSyncLocalSession() {
  if (isSupabaseConfigured) return null
  const session = readJSON(SESSION_KEY, null)
  return session &&
    typeof session.id === 'string' &&
    typeof session.email === 'string'
    ? session
    : null
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadSyncLocalSession)
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authModalTab, setAuthModalTab] = useState('login')

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined

    let active = true

    getInitialUser()
      .then((initialUser) => {
        if (active) {
          setUser(initialUser)
          setAuthReady(true)
        }
      })
      .catch(() => {
        if (active) setAuthReady(true)
      })

    const unsubscribe = subscribeAuthChanges((nextUser) => {
      if (active) {
        setUser(nextUser)
        setAuthReady(true)
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const register = useCallback(async ({ name, email, password }) => {
    const result = await signUpUser({ name, email, password })
    if (result.user) {
      setUser(result.user)
    }
    return result
  }, [])

  const login = useCallback(async ({ email, password }) => {
    const sessionUser = await signInUser({ email, password })
    setUser(sessionUser)
    return sessionUser
  }, [])

  const logout = useCallback(async () => {
    await signOutUser()
    setUser(null)
  }, [])

  const openAuthModal = useCallback((tab = 'login') => {
    setAuthModalTab(tab === 'register' ? 'register' : 'login')
    setAuthModalOpen(true)
  }, [])

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false)
  }, [])

  const value = useMemo(
    () => ({
      user,
      authReady,
      login,
      register,
      logout,
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
    }),
    [
      user,
      authReady,
      login,
      register,
      logout,
      authModalOpen,
      authModalTab,
      openAuthModal,
      closeAuthModal,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth yalnızca AuthProvider içinde kullanılabilir')
  }
  return context
}
