import { session } from '../auth/session'

export type ApiError = Error & { status: number; code?: string }

export type ApiMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

function responseError(data: unknown) {
  if (typeof data !== 'object' || data === null || !('error' in data)) {
    return undefined
  }
  return typeof data.error === 'string' ? data.error : undefined
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: ApiMethod
    body?: unknown
    token?: string
    signal?: AbortSignal
  } = {},
): Promise<T> {
  const { method, body, token = '', signal } = options
  const resolvedMethod: ApiMethod =
    method ?? (body !== undefined ? 'POST' : 'GET')
  const headers: Record<string, string> = {}
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(`/api/${path.replace(/^\/+/, '')}`, {
      method: resolvedMethod,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    const networkError = new Error(
      typeof navigator !== 'undefined' && !navigator.onLine
        ? 'You appear to be offline. Showing cached data where available.'
        : 'Unable to reach Krikbuzz Live server. Please try again.',
    ) as ApiError
    networkError.status = 0
    throw networkError
  }

  if (token && response.status === 401) {
    session.getState().markExpired()
  }

  const responseText = await response.text()
  let data: unknown
  if (responseText) {
    try {
      data = JSON.parse(responseText)
    } catch {
      const error = new Error(
        'The server returned an invalid response.',
      ) as ApiError
      error.status = response.status
      throw error
    }
  }

  if (!response.ok) {
    const error = new Error(
      responseError(data) ||
        (response.status === 429
          ? 'Too many requests. Please wait a moment and try again.'
          : response.status === 401
            ? 'Your session has expired. Please sign in again.'
            : 'Request failed'),
    ) as ApiError
    error.status = response.status
    throw error
  }

  if (data === undefined) {
    if (response.status === 204) return undefined as T
    const error = new Error(
      'The server returned an empty response.',
    ) as ApiError
    error.status = response.status
    throw error
  }

  return data as T
}

/** Backwards-compatible shorthand matching the previous client helper. */
export async function api<T = any>(
  path: string,
  body?: unknown,
  token = '',
): Promise<T> {
  return apiRequest<T>(path, { body, token })
}
