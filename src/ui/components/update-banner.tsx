import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { fr } from '../i18n/fr'

/**
 * "Nouvelle version disponible — Recharger" (SPEC.md §10). The new worker takes
 * over in the background; the page you are on keeps running until you tap, so
 * a reload never happens mid-shop.
 *
 * An installed PWA is rarely navigated to: it is resumed from the background.
 * The browser only looks for a new service worker on a navigation, so without
 * asking it explicitly a phone could keep running an old build for days. The
 * check runs when the app comes back to the foreground, and every hour.
 */

const CHECK_EVERY_MS = 60 * 60 * 1000

export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) {
        return
      }

      const check = () => {
        if (navigator.onLine) {
          void registration.update().catch(() => undefined)
        }
      }

      setInterval(check, CHECK_EVERY_MS)

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          check()
        }
      })
    },
  })

  // A new worker took control of this page: the code on screen is now older
  // than what a reload would load. The very first install is not an update.
  const [replaced, setReplaced] = useState(false)

  useEffect(() => {
    const workers = navigator.serviceWorker

    if (!workers?.controller) {
      return
    }

    const onChange = () => setReplaced(true)
    workers.addEventListener('controllerchange', onChange)
    return () => workers.removeEventListener('controllerchange', onChange)
  }, [])

  if (!needRefresh && !replaced) {
    return null
  }

  const reload = () => {
    if (needRefresh) {
      void updateServiceWorker(true)
      return
    }

    window.location.reload()
  }

  return (
    <div
      role="status"
      className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl bg-ink px-4 py-3 text-surface shadow-lg"
      style={{ top: 'calc(16px + env(safe-area-inset-top))' }}
    >
      <span className="text-sm">{fr.pwa.updateAvailable}</span>
      <button
        type="button"
        className="min-h-11 shrink-0 font-semibold text-accent-inverse"
        onClick={reload}
      >
        {fr.pwa.reload}
      </button>
    </div>
  )
}
