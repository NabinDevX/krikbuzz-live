import './global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Providers } from './app/Providers'
import { Router } from './app/Router'

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  import.meta.env.PROD
) {
  // Start caching the shell even if external fonts are still loading.
  void navigator.serviceWorker.register('/sw.js').catch(() => {
    // Non-fatal: app remains fully functional online
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers>
      <Router />
    </Providers>
  </StrictMode>,
)
