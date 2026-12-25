export const ADMIN_EMAIL = (
  import.meta.env.VITE_ADMIN_EMAIL || 'mowlaabdinor@gmail.com'
)
  .trim()
  .toLowerCase()

export function isAdminUser(user) {
  if (!user) return false
  if (user.role === 'admin' || user.app_metadata?.role === 'admin') {
    return true
  }
  if (!user.email) return false
  return user.email.trim().toLowerCase() === ADMIN_EMAIL
}
