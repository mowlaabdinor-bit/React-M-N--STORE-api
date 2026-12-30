export function isAdminUser(user) {
  if (!user) return false
  return user.role === 'admin' || user.app_metadata?.role === 'admin'
}
