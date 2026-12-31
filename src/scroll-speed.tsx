import { ChevronDown, Minus, Plus, RotateCcw, Wind } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { scrollSpeedRange, visibleBeats } from './roll'
import type { PracticeSession } from './session'

const { min, max, step } = scrollSpeedRange
const presets = [0.5, 1, 1.5, 2, 3, 4]

export function ScrollSpeed({ s }: { s: PracticeSession }) {
  const [open, setOpen] = useState(false)
  const panel = useId()
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const speed = s.scrollSpeed
  const label = speed.toFixed(1) + '×'

  useEffect(() => {
    s.keyboard.onScrollStep = (direction) => s.setScrollSpeed(s.scrollSpeed + direction * step)
    return () => {
      s.keyboard.onScrollStep = undefined
    }
  }, [s])

  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      toggle.current?.focus()
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return (
    <div ref={root} className="scroll-speed">
      <button
        ref={toggle}
        className="scroll-toggle"
        aria-label="调整下落流速"
        aria-keyshortcuts="[ ]"
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        title="下落流速（[ 减速，] 加速）"
        onClick={() => setOpen(!open)}
      >
        <Wind size={16} />
        流速 <b>{label}</b>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="scroll-panel" id={panel} role="group" aria-label="调节音符下落速度">
          <div className="scroll-heading">
            <span>
              <Wind size={17} /> 下落流速 <b>{label}</b>
            </span>
            <button aria-label="重置流速" onClick={() => s.setScrollSpeed(1)}>
              <RotateCcw size={13} /> 重置
            </button>
          </div>
          <div className="scroll-slider">
            <button
              aria-label="降低流速"
              disabled={speed <= min}
              onClick={() => s.setScrollSpeed(speed - step)}
            >
              <Minus size={18} />
            </button>
            <input
              type="range"
              aria-label="下落流速"
              aria-valuetext={label}
              {...scrollSpeedRange}
              value={speed}
              style={{ '--progress': ((speed - min) * 100) / (max - min) + '%' } as CSSProperties}
              onChange={(event) => s.setScrollSpeed(event.currentTarget.valueAsNumber)}
              onPointerUp={(event) => event.currentTarget.blur()}
            />
            <button
              aria-label="提高流速"
              disabled={speed >= max}
              onClick={() => s.setScrollSpeed(speed + step)}
            >
              <Plus size={18} />
            </button>
          </div>
          <div className="scroll-presets">
            {presets.map((rate) => (
              <button key={rate} aria-pressed={rate === speed} onClick={() => s.setScrollSpeed(rate)}>
                {rate}×
              </button>
            ))}
          </div>
          <small>可见 {+visibleBeats(speed).toFixed(1)} 拍 · 曲速和判定不变</small>
        </div>
      )}
    </div>
  )
}
