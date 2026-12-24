export interface AuthRedirectState {
  from?: {
    pathname?: string
    search?: string
    hash?: string
  }
}

export function getAuthenticatedPath(
  role: string,
  from?: AuthRedirectState['from'],
): string {
  const defaultPath = role === 'admin' ? '/admin' : '/fan/'
  if (!from?.pathname) return defaultPath

  const pathname = from.pathname
  const isAuthPath =
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password'
  const isAllowedForRole =
    role === 'admin'
      ? pathname.startsWith('/admin')
      : !pathname.startsWith('/admin')

  if (isAuthPath || !isAllowedForRole) return defaultPath
  return `${pathname}${from.search ?? ''}${from.hash ?? ''}`
}
