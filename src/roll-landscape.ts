import { useLayoutEffect, useState } from 'react'

// TypeScript's DOM library omits lock() because it isn't available everywhere.
type MobileOrientation = ScreenOrientation & { lock?: (mode: 'landscape') => Promise<void> }

// RollHeader mounts once per visit to the falling score. Keep the choice across
// resizes, including the resize triggered by a successful orientation lock.
export function useRollLandscape() {
  const [phone] = useState(
    () =>
      matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) <= 600,
  )
  const [wide, setWide] = useState(phone)

  useLayoutEffect(() => {
    if (!wide) return
    const root = document.documentElement
    const orientation = screen.orientation as MobileOrientation | undefined
    let closed = false
    let ownFullscreen = false
    let locking = false
    root.classList.add('roll-landscape')

    function exitFullscreen() {
      if (ownFullscreen && document.fullscreenElement === root)
        void document.exitFullscreen().catch(() => {})
    }
    function fullscreenChanged() {
      if (ownFullscreen && document.fullscreenElement !== root) setWide(false)
    }
    async function enter() {
      // Start the request in the same interaction that opened the score.
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        try {
          await root.requestFullscreen({ navigationUI: 'hide' })
          ownFullscreen = true
        } catch {
          // Standalone apps can also support orientation without fullscreen.
        }
      }
      if (closed) {
        if (!root.classList.contains('roll-landscape')) exitFullscreen()
        return
      }
      if (!orientation?.lock) return
      try {
        locking = true
        await orientation.lock('landscape')
      } catch {
        // The CSS layout also works when the viewport stays in portrait.
        locking = false
      }
    }
    document.addEventListener('fullscreenchange', fullscreenChanged)
    void enter()
    return () => {
      closed = true
      root.classList.remove('roll-landscape')
      document.removeEventListener('fullscreenchange', fullscreenChanged)
      if (locking) {
        try {
          orientation?.unlock()
        } catch {
          // Some browsers already released the lock on leaving fullscreen.
        }
      }
      exitFullscreen()
    }
  }, [wide])

  return { phone, wide, setWide }
}
