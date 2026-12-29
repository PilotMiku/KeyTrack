import { useLayoutEffect, useSyncExternalStore } from 'react'
import type { PracticeSession } from './session'

// Paint once after React changes the visible notes, then follow the same
// animation clock as the transport without reconciling the page every frame.
export function usePlaybackFrame(s: PracticeSession, paint: () => void) {
  useLayoutEffect(() => {
    paint()
    return s.onFrame(paint)
  })
}

// Only the small numeric readouts and native range need intermediate React
// renders. Keep those updates local and independent of display refresh rate.
export function usePlaybackReadout(s: PracticeSession) {
  useSyncExternalStore(s.onFrame, () => Math.floor(s.now / 50))
}
