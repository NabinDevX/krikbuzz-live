import { useState, useSyncExternalStore } from 'react'
import { api, apiRequest } from '../lib/api/client'

type Mode = 'off' | 'page' | 'push'
const settingsChanged = 'krikbuzz-wicket-settings'

function listenForChanges(refresh: () => void) {
  window.addEventListener('storage', refresh)
  window.addEventListener('focus', refresh)
  window.addEventListener(settingsChanged, refresh)
  return () => {
    window.removeEventListener('storage', refresh)
    window.removeEventListener('focus', refresh)
    window.removeEventListener(settingsChanged, refresh)
  }
}

function readSetting(key: string) {
  if (typeof Notification === 'undefined' || !Notification.requestPermission)
    return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  if (Notification.permission !== 'granted') return 'off'
  try {
    const saved = localStorage.getItem(key)
    if (saved === 'push' || saved === 'page') return saved
    return localStorage.getItem('krikbuzz-wicket-alerts') === '1'
      ? 'page'
      : 'off'
  } catch {
    return 'unsupported'
  }
}

export function useWicketAlerts(matchId: string) {
  const storageKey = 'krikbuzz-wickets:' + matchId
  const setting = useSyncExternalStore(listenForChanges, () =>
    readSetting(storageKey),
  )
  const mode: Mode = setting === 'push' || setting === 'page' ? setting : 'off'
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const path = 'matches/' + encodeURIComponent(matchId) + '/push'
  const unavailable =
    setting === 'blocked'
      ? 'Notifications are blocked. Allow notifications in your browser’s site settings, then return here.'
      : setting === 'unsupported'
        ? 'Browser notifications are unavailable here. Try a supported browser over HTTPS.'
        : ''

  function save(value: Mode) {
    localStorage.setItem(storageKey, value)
    localStorage.removeItem('krikbuzz-wicket-alerts')
    window.dispatchEvent(new Event(settingsChanged))
  }

  async function toggle() {
    if (busy || unavailable) return
    setBusy(true)
    setMessage('')
    try {
      if (mode !== 'off') {
        if (mode === 'push') {
          const registration = await navigator.serviceWorker.getRegistration()
          const subscription = await registration?.pushManager.getSubscription()
          // Other matches can share the same browser subscription.
          if (subscription)
            await apiRequest(path, {
              method: 'DELETE',
              body: subscription.toJSON(),
            })
        }
        save('off')
        return
      }
      if (Notification.permission !== 'granted') {
        const permission = await Notification.requestPermission()
        window.dispatchEvent(new Event(settingsChanged))
        if (permission !== 'granted') {
          if (permission === 'default')
            setMessage('Permission dismissed. Turn alerts on to try again.')
          return
        }
      }

      // The production app registers the service worker. Without one, the
      // live feed can still notify this browser about newly received wickets.
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        const registration = await navigator.serviceWorker.getRegistration()
        if (registration?.active) {
          const { publicKey } = await api<{ publicKey: string | null }>(
            'push/config',
          )
          if (publicKey) {
            const subscription =
              (await registration.pushManager.getSubscription()) ??
              (await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: publicKey,
              }))
            await api(path, subscription.toJSON())
            save('push')
            return
          }
        }
      }
      save('page')
    } catch {
      setMessage(
        'Could not update wicket alerts. Check your connection and notification permissions, then try again.',
      )
    } finally {
      setBusy(false)
    }
  }
  return {
    mode,
    message: unavailable || message,
    busy,
    toggle,
    unavailable: Boolean(unavailable),
  }
}
