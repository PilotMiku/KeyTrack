import { useCallback, useLayoutEffect, useRef } from 'react'
import { usePlaybackFrame } from './playback-frame'
import type { PracticeSession } from './session'

type Brush = CanvasRenderingContext2D
const tau = Math.PI * 2
// Let the accent fade before the timing readout disappears.
const edgeDuration = 380
const easeOut = (t: number) => 1 - (1 - t) ** 3

function glow(c: Brush, x: number, y: number, radius: number, color: string) {
  const fill = c.createRadialGradient(x, y, 0, x, y, radius)
  fill.addColorStop(0, color)
  fill.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = fill
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
}

function star(c: Brush, x: number, y: number, r: number) {
  glow(c, x, y, r * 1.5, '#ffbc4270')
  c.fillStyle = '#fff9c6'
  c.beginPath()
  c.moveTo(x, y - r * 1.35)
  c.quadraticCurveTo(x + r * 0.1, y - r * 0.1, x + r, y)
  c.quadraticCurveTo(x + r * 0.1, y + r * 0.1, x, y + r * 1.35)
  c.quadraticCurveTo(x - r * 0.1, y + r * 0.1, x - r, y)
  c.quadraticCurveTo(x - r * 0.1, y - r * 0.1, x, y - r * 1.35)
  c.fill()
}

// Two staggered curves start at the strike line. Each star follows its
// own trail's tip, so the two stay together even on a dropped frame.
function starTrails(c: Brush, w: number, h: number, t: number) {
  const fade = 1 - t ** 2
  const size = Math.min(w / 132, h / 150, 1)
  for (const [i, reach] of [0.85, 0.36].entries()) {
    const progress = Math.max(0, (t - i * 0.1) / (1 - i * 0.1))
    if (!progress) continue
    const tip = easeOut(progress)
    const x = (p: number) => w * (0.04 + (reach - 0.04) * p ** (1.35 + i * 0.6))
    const y = (p: number) => h * (1 - p * (0.48 + i * 0.2))
    const start = Math.max(0, progress * 1.4 - 0.45)
    const trail = c.createLinearGradient(x(start), y(start), x(tip), y(tip))
    trail.addColorStop(0, '#ff9c2600')
    trail.addColorStop(0.68, '#ffbe56')
    trail.addColorStop(1, '#fff5cc')
    c.beginPath()
    for (let n = 0; n <= 24; n++) {
      const p = start + ((tip - start) * n) / 24
      c.lineTo(x(p), y(p))
    }
    c.strokeStyle = trail
    c.globalAlpha = fade
    c.lineWidth = 1.1 * size
    c.stroke()
    star(c, x(tip), y(tip), (i === 1 ? 8 : 6) * size * (1 - progress * 0.6))
  }

  // A deterministic spread keeps fine flecks on the same paths frame to frame.
  for (let i = 1; i <= 8; i++) {
    const angle = i * 2.4
    const p = Math.max(0, t - (i % 5) * 0.032)
    const lift = 1 - (1 - p) ** 4
    const x = w * (0.04 + (i % 9) * 0.101 * lift)
    const y = h * (1 - (0.52 + 0.36 * Math.sin(angle)) * lift + 0.23 * p * p)
    c.globalAlpha = fade * (0.7 + 0.3 * Math.cos(13 * p + angle))
    c.fillStyle = '#ffe7a2'
    c.beginPath()
    c.arc(x, y, 0.6 + (i % 3) * 0.3 * size, 0, tau)
    c.fill()
  }
}

function ripples(c: Brush, w: number, h: number, t: number) {
  const radius = Math.min(w * 0.95, h * 0.74)
  const y = h * 0.78
  c.globalAlpha = 1 - t
  glow(c, 0, y, radius, '#238aff50')
  for (let i = 0; i < 2; i++) {
    const p = (t - i * 0.12) / (1 - i * 0.12)
    if (p < 0) continue
    const r = radius * (0.08 + 0.9 * (1 - (1 - p) ** 2))
    c.globalAlpha = 1 - p
    c.strokeStyle = '#8decff'
    c.lineWidth = 1.2
    c.beginPath()
    c.arc(0, y, r, -Math.PI / 2, Math.PI / 2)
    c.stroke()
  }
  const lift = easeOut(t)
  for (let i = 1; i <= 5; i++) {
    const x = radius * (0.08 + (i % 7) * 0.14 * lift + 0.04 * Math.sin(i + 6 * t))
    const top = y + h * (0.14 * Math.cos(i * 2.4) - (0.15 + 0.087 * (i % 5)) * lift)
    c.globalAlpha = (1 - t * t) * 0.85
    c.strokeStyle = '#82ddff'
    c.fillStyle = '#92f4ff'
    c.lineWidth = 1
    c.beginPath()
    c.arc(x, top, (1 + (i % 3)) * lift + 0.3, 0, tau)
    if (i % 2) c.stroke()
    else c.fill()
  }
}

export function EdgeEffects({ s }: { s: PracticeSession }) {
  const left = useRef<HTMLCanvasElement>(null)
  const right = useRef<HTMLCanvasElement>(null)
  const burst = useRef(s.feedback)
  const painted = useRef(false)

  const paintFrame = useCallback(() => {
    const hit = s.feedback
    // Keep the same start time across the notes of a chord, even for mixed grades.
    if (!hit || hit.kind === 'miss') burst.current = undefined
    else if (burst.current?.startBeat !== hit.startBeat) burst.current = hit
    const time = burst.current ? (s.now - burst.current.time) / edgeDuration : 1
    if (time >= 1 && !painted.current) return
    const a = left.current!
    const b = right.current!
    if (!a.width || !a.height) return
    const ctx = a.getContext('2d')
    const mirror = b.getContext('2d')
    if (!ctx || !mirror) return
    ctx.clearRect(0, 0, a.width, a.height)
    mirror.clearRect(0, 0, b.width, b.height)
    painted.current = false
    if (!hit || time >= 1) return
    ctx.save()
    const ratio = Math.min(devicePixelRatio, 2)
    ctx.scale(ratio, ratio)
    const paint = hit.kind === 'perfect' ? starTrails : ripples
    paint(ctx, a.width / ratio, a.height / ratio, time)
    ctx.restore()
    mirror.drawImage(a, 0, 0)
    painted.current = true
  }, [s])

  // Only allocate pixels at the edges. CSS rotates the whole board on phones,
  // so use the unrotated content box, not the viewport's bounding rectangle.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const ratio = Math.min(devicePixelRatio, 2)
      for (const canvas of [left.current!, right.current!]) {
        canvas.width = Math.round(width * ratio)
        canvas.height = Math.round(height * ratio)
      }
      paintFrame()
    })
    observer.observe(left.current!)
    return () => observer.disconnect()
  }, [paintFrame])
  usePlaybackFrame(s, paintFrame)

  return (
    <>
      <canvas className="edge-fx" ref={left} width={0} height={0} aria-hidden="true" />
      <canvas className="edge-fx mirrored" ref={right} width={0} height={0} aria-hidden="true" />
    </>
  )
}
