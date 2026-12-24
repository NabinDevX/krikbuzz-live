const CACHE_NAME = 'krikbuzz-live-__REVISION__'
const OFFLINE_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '__BUILD_ASSETS__',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(OFFLINE_ASSETS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith('krikbuzz-live-') && key !== CACHE_NAME,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws')) {
    return
  }
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/', { ignoreVary: true })),
    )
  } else if (OFFLINE_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches
        .match(url.pathname, { ignoreVary: true })
        .then((hit) => hit || fetch(request)),
    )
  }
})

self.addEventListener('push', (event) => {
  if (!event.data) return
  const { matchId, seq, score, over } = event.data.json()
  event.waitUntil(
    self.registration.showNotification('Wicket! · Krikbuzz Live', {
      body: `Over ${over} · ${score.runs}/${score.wickets} (${score.overs} ov)`,
      icon: '/favicon.svg',
      tag: `wicket-${matchId}-${seq}`,
      data: { matchId },
    }),
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.openWindow(
      '/matches/' + encodeURIComponent(event.notification.data.matchId),
    ),
  )
})
