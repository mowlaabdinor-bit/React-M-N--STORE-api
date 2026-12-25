import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  initialLoginValues,
  initialRegisterValues,
  validateLogin,
  validateRegister,
} from '../utils/validators'
import FormField from './FormField'

function AuthModalDialog({ initialTab, onClose }) {
  const { login, register } = useAuth()

  const [activeTab, setActiveTab] = useState(initialTab)
  const [values, setValues] = useState({
    ...initialLoginValues,
    name: initialRegisterValues.name,
    confirmPassword: initialRegisterValues.confirmPassword,
  })
  const [touched, setTouched] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [infoMessage, setInfoMessage] = useState('')

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const isRegister = activeTab === 'register'
  const errors = isRegister
    ? validateRegister(values, { requireConfirm: true })
    : validateLogin(values)

  const errorFor = (field) =>
    touched[field] || submitted ? errors[field] : ''

  const switchTab = (tab) => {
    setActiveTab(tab)
    setTouched({})
    setSubmitted(false)
    setFormError('')
    setInfoMessage('')
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setValues((prev) => ({ ...prev, [name]: value }))
    setFormError('')
    setInfoMessage('')
  }

  const handleBlur = (e) => {
    const { name } = e.target
    setTouched((prev) => ({ ...prev, [name]: true }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return

    setSubmitted(true)
    setFormError('')
    setInfoMessage('')

    const errorKeys = Object.keys(errors)
    if (errorKeys.length > 0) {
      document
        .querySelector(`#auth-modal-form [name="${errorKeys[0]}"]`)
        ?.focus()
      return
    }

    setSubmitting(true)
    try {
      if (isRegister) {
        const result = await register({
          name: values.name,
          email: values.email,
          password: values.password,
        })

        if (result?.needsEmailConfirmation) {
          setInfoMessage(result.message)
          setSubmitting(false)
          return
        }
      } else {
        await login({
          email: values.email,
          password: values.password,
        })
      }

      setSubmitting(false)
      onClose()
    } catch (err) {
      setFormError(err.message || 'İşlem sırasında bir hata oluştu.')
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Giriş penceresini kapat"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="relative z-10 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-2xl"
      >

        <div className="flex items-center justify-between bg-brand-navy px-6 py-4 text-white">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-bold">
              {isRegister ? 'Hesap Oluştur' : 'Som Mini Mall’a Giriş Yap'}
            </h2>
            <p className="text-xs text-blue-200">
              {isRegister
                ? 'Siparişlerini takip etmek için hemen üye ol.'
                : 'Siparişlerin ve favorilerin için oturum aç.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Pencereyi kapat"
            className="cursor-pointer rounded-lg px-2.5 py-1 text-sm text-slate-200 transition hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="px-6 pt-5">
          <div
            role="tablist"
            aria-label="Oturum seçenekleri"
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              onClick={() => switchTab('login')}
              className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition ${
                !isRegister
                  ? 'bg-white text-brand-navy shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              onClick={() => switchTab('register')}
              className={`cursor-pointer rounded-lg py-2 text-sm font-semibold transition ${
                isRegister
                  ? 'bg-white text-brand-navy shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Kayıt Ol
            </button>
          </div>
        </div>

        <form
          id="auth-modal-form"
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 p-6"
        >
          {isRegister && (
            <FormField
              label="Ad Soyad"
              name="name"
              value={values.name}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errorFor('name')}
              autoComplete="name"
              placeholder="Ayşe Yılmaz"
            />
          )}

          <FormField
            label="E-posta"
            name="email"
            type="email"
            value={values.email}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errorFor('email')}
            autoComplete="email"
            placeholder="ornek@mail.com"
          />

          <FormField
            label="Şifre"
            name="password"
            type="password"
            value={values.password}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errorFor('password')}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            placeholder="En az 6 karakter"
          />

          {isRegister && (
            <FormField
              label="Şifre Tekrar"
              name="confirmPassword"
              type="password"
              value={values.confirmPassword}
              onChange={handleChange}
              onBlur={handleBlur}
              error={errorFor('confirmPassword')}
              autoComplete="new-password"
              placeholder="Şifreyi tekrar girin"
            />
          )}

          {formError && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {formError}
            </p>
          )}

          {infoMessage && (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
            >
              {infoMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full cursor-pointer rounded-lg bg-brand-orange px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
          >
            {submitting
              ? 'Lütfen bekleyin...'
              : isRegister
                ? 'Kayıt Ol'
                : 'Giriş Yap'}
          </button>

          <p className="text-center text-xs text-gray-500">
            {isRegister ? 'Zaten hesabın var mı?' : 'Henüz hesabın yok mu?'}{' '}
            <button
              type="button"
              onClick={() => switchTab(isRegister ? 'login' : 'register')}
              className="cursor-pointer font-semibold text-brand-orange hover:underline"
            >
              {isRegister ? 'Giriş Yap' : 'Kayıt Ol'}
            </button>
          </p>
        </form>
      </div>
    </div>
  )
}

function AuthModal({ isOpen, onClose, initialTab = 'login' }) {
  const { authModalOpen, authModalTab, closeAuthModal } = useAuth()

  const open = typeof isOpen === 'boolean' ? isOpen : authModalOpen
  const handleClose = onClose || closeAuthModal
  const effectiveInitialTab = onClose ? initialTab : authModalTab

  if (!open) return null

  return (
    <AuthModalDialog
      key={effectiveInitialTab}
      initialTab={effectiveInitialTab}
      onClose={handleClose}
    />
  )
}

export default AuthModal
