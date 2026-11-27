import { useEffect } from 'react'

/**
 * Keeps the screen awake while cooking (SPEC.md §8.4). Silent no-op where the
 * API does not exist, and re-acquired after the tab comes back — the browser
 * drops the lock whenever the page is hidden.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) {
      return
    }

    let sentinel: WakeLockSentinel | null = null
    let released = false

    const acquire = async () => {
      try {
        const lock = await navigator.wakeLock.request('screen')

        // Unmounted while the request was in flight: nobody is left to release it.
        if (released) {
          void lock.release().catch(() => undefined)
          return
        }

        sentinel = lock
      } catch {
        // Denied, or the device refuses while on battery saver. Not an error
        // worth showing: the screen simply dims as it normally would.
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !released) {
        void acquire()
      }
    }

    void acquire()
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      released = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      void sentinel?.release().catch(() => undefined)
    }
  }, [active])
}
