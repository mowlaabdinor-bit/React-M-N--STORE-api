export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const PHONE_RE = /^\+?[1-9]\d{6,14}$|^05\d{9}$/
export const NAME_RE = /^[\p{L}\s'.-]+$/u
const HAS_LETTER_RE = /\p{L}/u

export const initialCheckoutValues = {
  fullName: '',
  email: '',
  phone: '',
  city: '',
  postalCode: '',
  address: '',
}

function normalizePhone(value) {
  return String(value ?? '').replace(/[\s\-()]/g, '')
}

export function isValidEmail(value) {
  const email = String(value ?? '').trim()
  return (
    email.length > 0 &&
    email.length <= 254 &&
    EMAIL_RE.test(email) &&
    !email.includes('..')
  )
}

export function isValidName(value) {
  const name = String(value ?? '').trim()
  return (
    name.length >= 2 &&
    name.length <= 100 &&
    NAME_RE.test(name) &&
    HAS_LETTER_RE.test(name)
  )
}

export function validateCheckout(values) {
  const errors = {}

  const fullName = String(values.fullName ?? '').trim()
  if (!fullName) {
    errors.fullName = 'Ad soyad boş bırakılamaz.'
  } else if (!NAME_RE.test(fullName) || !HAS_LETTER_RE.test(fullName)) {
    errors.fullName = 'Ad soyad yalnızca harf içermelidir.'
  } else if (fullName.length > 100) {
    errors.fullName = 'Ad soyad en fazla 100 karakter olabilir.'
  } else if (
    fullName.split(/\s+/).filter((part) => HAS_LETTER_RE.test(part)).length < 2
  ) {
    errors.fullName = 'Lütfen ad ve soyadını birlikte gir.'
  }

  const email = String(values.email ?? '').trim()
  if (!email) {
    errors.email = 'E-posta boş bırakılamaz.'
  } else if (!isValidEmail(email)) {
    errors.email = 'Geçerli bir e-posta adresi gir (örn. ad@site.com).'
  }

  const phone = normalizePhone(values.phone)
  if (!phone) {
    errors.phone = 'Telefon numarası boş bırakılamaz.'
  } else if (!PHONE_RE.test(phone)) {
    errors.phone =
      'Geçerli bir telefon numarası gir (örn. 05XX XXX XX XX veya +252...).'
  }

  const city = String(values.city ?? '').trim()
  if (!city) {
    errors.city = 'Şehir boş bırakılamaz.'
  } else if (city.length < 2 || city.length > 80 || !HAS_LETTER_RE.test(city)) {
    errors.city = 'Geçerli bir şehir adı gir (2-80 karakter).'
  }

  const postalCode = String(values.postalCode ?? '').trim()
  if (!postalCode) {
    errors.postalCode = 'Posta kodu boş bırakılamaz.'
  } else if (!/^[A-Za-z0-9\s-]{3,12}$/.test(postalCode)) {
    errors.postalCode = 'Geçerli bir posta kodu gir (3-12 karakter).'
  }

  const address = String(values.address ?? '').trim()
  if (!address) {
    errors.address = 'Adres boş bırakılamaz.'
  } else if (address.length < 10) {
    errors.address = 'Adres en az 10 karakter olmalıdır.'
  } else if (address.length > 500) {
    errors.address = 'Adres en fazla 500 karakter olabilir.'
  }

  return errors
}

export const initialLoginValues = { email: '', password: '' }

export const initialRegisterValues = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
}

export function validateLogin(values) {
  const errors = {}

  const email = String(values.email ?? '').trim()
  if (!email) errors.email = 'E-posta boş bırakılamaz.'
  else if (!isValidEmail(email))
    errors.email = 'Geçerli bir e-posta adresi gir.'

  if (!values.password) errors.password = 'Şifre boş bırakılamaz.'
  else if (String(values.password).length > 128)
    errors.password = 'Şifre en fazla 128 karakter olabilir.'

  return errors
}

export function validateRegister(values, { requireConfirm = true } = {}) {
  const errors = validateLogin(values)

  const name = String(values.name ?? '').trim()
  if (!name) errors.name = 'Ad soyad boş bırakılamaz.'
  else if (!isValidName(name))
    errors.name = 'Ad soyad 2-100 karakter olmalı ve yalnızca harf içermelidir.'

  if (!errors.password && String(values.password).length < 6) {
    errors.password = 'Şifre en az 6 karakter olmalıdır.'
  }

  if (requireConfirm) {
    if (!values.confirmPassword) {
      errors.confirmPassword = 'Şifre tekrarı boş bırakılamaz.'
    } else if (values.confirmPassword !== values.password) {
      errors.confirmPassword = 'Şifreler eşleşmiyor.'
    }
  }

  return errors
}

export function isValidLuhn(cardNumberDigits) {
  const digits = String(cardNumberDigits ?? '').replace(/\D/g, '')
  if (!/^\d{13,19}$/.test(digits)) return false

  let sum = 0
  let shouldDouble = false
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i])
    if (shouldDouble) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
    shouldDouble = !shouldDouble
  }
  return sum % 10 === 0
}

export function isExpiryInFuture(mmYY) {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(String(mmYY ?? '').trim())
  if (!match) return false
  const month = Number(match[1])
  const year = 2000 + Number(match[2])
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1
  return year > currentYear || (year === currentYear && month >= currentMonth)
}
