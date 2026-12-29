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
    function enter(selector: string, from: string, stagger = 0) {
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
      enter('.card', '0 10px', 34)
    } else if (line !== before.line) {
      enter('.song, .meta', '14px 0', 24)
      enter(falling ? '.fall-note, .fall-rest' : '.measure', '12px 0', 22)
    } else if (focused !== before.focused || falling !== before.falling) {
      enter('.card', focused || falling ? '0 12px' : '0 -10px', 30)
    } else if (mode !== before.mode) {
      enter('.controls, .score, .roll-header, .piano-tools', '0 6px', 18)
    }
    return () => animations.forEach((animation) => animation.cancel())
  }, [line, line.playing, mode, falling, focused])
  return room
}
