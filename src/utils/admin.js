export const ADMIN_EMAIL = (
  import.meta.env.VITE_ADMIN_EMAIL || 'mowlidabdinor@gmail.com'
)
  .trim()
  .toLowerCase()

export function isAdminUser(user) {
  if (!user?.email) return false
  return user.email.trim().toLowerCase() === ADMIN_EMAIL
}
