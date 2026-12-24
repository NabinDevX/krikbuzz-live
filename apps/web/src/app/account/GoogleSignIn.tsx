import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api/client'

interface GoogleIdentity {
  initialize(options: {
    client_id: string
    callback: (data: { credential: string }) => void
  }): void
  renderButton(
    element: HTMLElement,
    options: { theme: string; size: string; text: string },
  ): void
}
let sdk: Promise<GoogleIdentity> | undefined
function loadGoogle() {
  sdk ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => {
      const identity = (
        window as Window & { google?: { accounts: { id: GoogleIdentity } } }
      ).google?.accounts.id
      if (identity) resolve(identity)
      else reject(Error('Google unavailable'))
    }
    script.onerror = () => reject(Error('Google unavailable'))
    document.head.appendChild(script)
  })
  return sdk
}

export function GoogleSignIn({
  onCredential,
}: {
  onCredential: (credential: string) => void
}) {
  const element = useRef<HTMLDivElement>(null)
  const [available, setAvailable] = useState(false)
  const [failed, setFailed] = useState(false)
  const callback = useRef(onCredential)
  useEffect(() => {
    callback.current = onCredential
  }, [onCredential])
  useEffect(() => {
    let cancelled = false
    async function init() {
      const { clientId } = await api<{ clientId: string | null }>(
        'auth/google/config',
      )
      if (!clientId || cancelled) return
      const google = await loadGoogle()
      if (cancelled || !element.current) return
      google.initialize({
        client_id: clientId,
        callback: ({ credential }) => {
          if (!cancelled) callback.current(credential)
        },
      })
      google.renderButton(element.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
      })
      setAvailable(true)
    }
    void init().catch(() => {
      sdk = undefined
      if (!cancelled) setFailed(true)
    })
    return () => {
      cancelled = true
    }
  }, [])
  if (failed)
    return (
      <p role="status" className="text-sm text-ink-muted">
        Google sign-in is unavailable. You can still use email.
      </p>
    )
  return (
    <div hidden={!available}>
      <div ref={element} className="flex justify-center" />
      <p className="mt-3 text-center text-xs text-ink-muted">
        or continue with email
      </p>
    </div>
  )
}
