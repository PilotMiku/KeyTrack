import { useLayoutEffect, useRef } from 'react'
import type { PracticeSession } from './session'

// Animate the surrounding surfaces only. The score strip and roll keep their
// own clock, and the keyboard stays mounted even when the layout changes.
export function useRoomTransitions(s: PracticeSession, focused: boolean) {
  const room = useRef<HTMLElement>(null)
  const { line, falling } = s
  const { mode } = line
  const state = { line, mode, falling, focused }
  const previous = useRef<typeof state | null>(null)
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = state
    const root = room.current!
    if (!root.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const animations: Animation[] = []
    function enter(selector: string, from = '0 0', stagger = 0) {
      root.querySelectorAll(selector).forEach((element, i) => {
        animations.push(
          element.animate(
            [
              { opacity: 0.32, translate: from },
              { opacity: 1, translate: '0 0' },
            ],
            {
              duration: 270,
              delay: Math.min(i, 5) * stagger,
              easing: 'cubic-bezier(.18,.8,.25,1)',
              fill: 'backwards',
            },
          ),
        )
      })
    }

    if (!before) {
      enter('.player', '0 8px')
      enter('.score, .piano', '0 0', 60)
    } else if (line !== before.line) {
      enter('.song, .meta', '0 9px', 42)
      // Fade the new notation in place, keeping every note aligned with its
      // key even if a song is started immediately from the library.
      enter(falling ? '.fall-scroll' : '.measure', '0 0', 24)
    } else if (focused !== before.focused || falling !== before.falling) {
      enter('.player', focused || falling ? '0 8px' : '0 -6px')
      enter('.score, .piano', '0 0', 30)
    } else if (mode !== before.mode) {
      enter('.controls, .score > .bar, .roll-header, .piano-tools', '0 4px', 18)
    }
    return () => animations.forEach((animation) => animation.cancel())
  }, [line, line.playing, mode, falling, focused])
  return room
}
