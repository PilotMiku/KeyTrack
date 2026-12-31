import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type CSSProperties,
} from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Keyboard,
  ListMusic,
  Piano,
  Timer,
  Volume2,
  VolumeX,
  ArrowDownToLine,
  MoveHorizontal,
} from 'lucide-react'
import { scoreWindow } from './score-window'
import { usePlaybackFrame, usePlaybackReadout } from './playback-frame'
import {
  ChallengeControls,
  HandGuide,
  Results,
  ReviewButton,
  Roll,
  compactRange,
  handName,
  pendingKeys,
  voicesOf,
  type Voice,
} from './roll-view'
import {
  hasBlack,
  midiToJianpu,
  midiToKeyLabel,
  pitchName,
  pitchesOf,
  whitePitches,
  type ScoreNote,
} from './music'
import type { PracticeSession } from './session'
import './chords.css'

type Props = { s: PracticeSession }

type RangeProps = {
  label: string
  valueText?: string
  value: number
  max: number
  step: number
  onChange: (n: number) => void
}
export function Range({ label, valueText, value, max, step, onChange }: RangeProps) {
  const stop = (100 * value) / max + '%'
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      min={0}
      max={max}
      step={step}
      style={{ '--progress': stop } as CSSProperties}
      value={value}
      onPointerUp={(e) => e.currentTarget.blur()}
      onChange={(e) => onChange(e.target.valueAsNumber)}
    />
  )
}

const time = (seconds: number) =>
  [Math.floor(seconds / 60), Math.floor(seconds % 60)].map((n) => String(n).padStart(2, '0')).join(':')

export function SeekBar({ s }: Props) {
  usePlaybackReadout(s)
  const { line, beatsPerBar, secondsPerBeat } = s
  const { loop, totalMeasures, totalBeats } = line
  const [preview, setPreview] = useState<number | null>(null)
  function showPreview(e: PointerEvent<HTMLDivElement>) {
    const { left, width } = e.currentTarget.getBoundingClientRect()
    // The native range travels from thumb center to thumb center.
    const position = (e.clientX - left - 8) / Math.max(1, width - 16)
    setPreview(Math.min(1, Math.max(0, position)))
  }
  function location(beat: number) {
    if (beat >= totalBeats) return '曲终'
    return (
      '第 ' +
      (Math.floor(beat / beatsPerBar) + 1) +
      ' 小节 · 第 ' +
      ((Math.floor(beat) % beatsPerBar) + 1) +
      ' 拍'
    )
  }
  return (
    <div className="scrub">
      <span>{time(line.beat * secondsPerBeat)}</span>
      <div
        className="seekbar"
        onPointerDown={showPreview}
        onPointerMove={showPreview}
        onPointerLeave={() => setPreview(null)}
        onPointerUp={() => setPreview(null)}
        onPointerCancel={() => setPreview(null)}
      >
        <Range
          label="播放进度"
          valueText={location(line.beat)}
          value={line.beat}
          max={totalBeats}
          step={0.01}
          onChange={(beat) => s.seek(beat)}
        />
        <div className="ruler" aria-hidden="true">
          {totalMeasures <= 40 &&
            Array.from({ length: totalMeasures - 1 }, (_, i) => (
              <i key={i} style={{ left: (100 * (i + 1)) / totalMeasures + '%' }} />
            ))}
          {loop && (
            <b
              style={{
                left: (100 * (loop[0] - 1)) / totalMeasures + '%',
                right: 100 - (100 * loop[1]) / totalMeasures + '%',
              }}
            />
          )}
          {preview !== null && (
            <span className="seek-preview" style={{ left: preview * 100 + '%' }}>
              {location(preview * totalBeats)}
            </span>
          )}
        </div>
      </div>
      <span>{time(totalBeats * secondsPerBeat)}</span>
    </div>
  )
}

function pageLength() {
  return window.innerWidth < 500 ? 1 : window.innerWidth < 900 ? 2 : 4
}

function HoldMeter({ s }: Props) {
  usePlaybackReadout(s)
  const { target, line } = s
  const seconds = (target?.durationBeat ?? 1) * s.secondsPerBeat
  const held = s.lastSeconds
  const last = s.last
  const match =
    target &&
    last &&
    !s.wrong &&
    pitchesOf(target).some(
      (pitch) => pitch === last.midi || (!line.strict && (last.midi - pitch) % 12 === 0),
    )
  const manual = match && !s.challenge && !line.playing && s.lastDuration === undefined
  const progress = manual ? Math.min(1, held / seconds) : line.progress
  const track = useRef<HTMLElement>(null)
  usePlaybackFrame(s, () => {
    if (!track.current) return
    const value = manual ? Math.min(1, s.lastSeconds / seconds) : line.progress
    track.current.style.transform = 'scaleX(' + value + ')'
  })
  if (!target)
    return (
      <div className="meter">
        <Timer size={17} />
        {line.ended ? '全曲完成' : '自由弹奏'}
        {line.ended && line.mode === 'wait' && !s.falling && <ReviewButton s={s} />}
        {!line.ended && s.last && ' · 按键时长 ' + held.toFixed(2) + ' 秒'}
      </div>
    )
  return (
    <div className={'meter' + (s.wrong ? ' wrong' : '')}>
      <Timer size={17} />
      <span className="prompt">
        {s.wrong
          ? '请按 ' + pendingKeys(s)
          : line.waiting
            ? '等待 ' + pendingKeys(s)
            : target.isRest
              ? '休止'
              : s.challenge
                ? '时值'
                : '按住'}{' '}
        {target.durationBeat} 拍
      </span>
      <div className="track">
        <i ref={track} />
      </div>
      <span className="numbers">
        {(progress * seconds).toFixed(2)} / {seconds.toFixed(2)} s
      </span>
    </div>
  )
}

function ScoreButton({ s, note, fill }: Props & { note: ScoreNote; fill: React.Ref<HTMLElement> }) {
  const { line, target, view } = s
  const current = target === note
  const done = note.startBeat < line.beat && !current && line.mode !== 'free'
  const voices = note.isRest ? [{ ...note, hand: undefined }] : voicesOf(note).reverse()
  const text = note.isRest
    ? '休止'
    : voices.map((v) => handName(v.hand) + pitchName(v.pitch) + ' · ' + v.key).join(' + ')
  const label = text + ' · ' + note.durationBeat + ' 拍'
  // Map the printed measure back to this pass through an A–B loop.
  const inLoop = note.startBeat >= line.start && note.startBeat < line.end
  const length = line.end - line.start
  const pass = line.loop ? Math.round((line.continuousBeat - line.beat) / length) : 0
  const onset = note.startBeat + pass * length
  const state = current ? 'current' : done ? 'done' : ''
  return (
    <button
      className={'note ' + state + (note.isRest ? ' rest' : voices.length > 1 ? ' chord' : '')}
      aria-current={current}
      aria-label={label}
      title={label}
      onClick={() => s.seek(note.startBeat)}
    >
      {current && (
        <span className="fill-clip">
          <i ref={fill} className="fill" />
        </span>
      )}
      {voices.map(({ pitch, hand, key, jianpu }) => {
        const result = s.challenge && inLoop
          ? s.judge.status(onset, pitch)
          : current && line.hasHit(pitch)
            ? 'accepted'
            : undefined
        const octave = pitch >= 72 ? 'high' : pitch >= 0 && pitch < 60 ? 'low' : undefined
        return (
          <span
            className="printed-pitch"
            key={pitch}
            data-midi={pitch}
            data-hand={hand}
            data-status={result}
          >
            {view !== '键盘谱' && (
              <strong className={octave}>{jianpu.replace(/[\u0307\u0323]/g, '')}</strong>
            )}
            {view !== '简谱' && <kbd>{key}</kbd>}
          </span>
        )
      })}
    </button>
  )
}

export function Score({ s }: Props) {
  const { view } = s
  const [capacity, setCapacity] = useState(pageLength)
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const drag = useRef<{ x: number; beat: number; id: number; resume: boolean; moving: boolean } | null>(
    null,
  )
  const suppress = useRef(false)
  const transitions = useRef<Animation[]>([])
  function stopTransition() {
    for (const animation of transitions.current) animation.cancel()
    transitions.current = []
  }
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const reduce = () => setReduced(motion.matches)
    const resize = () => setCapacity(pageLength())
    motion.addEventListener('change', reduce)
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('resize', resize)
      motion.removeEventListener('change', reduce)
    }
  }, [])
  const { line, beatsPerBar: beats } = s
  useLayoutEffect(() => stopTransition, [line, line.playing, reduced])
  const paged = reduced || line.mode === 'free'
  const voices = useMemo(
    () => Math.max(1, ...line.song.notes.map((n) => n.pitches?.length ?? 1)),
    [line.song],
  )
  const annotated = useMemo(() => line.song.notes.some((n) => n.hands || n.pitches), [line.song])
  const visible = voices > 1 ? Math.max(1, capacity / 2) : capacity
  const windowAtBeat = () => scoreWindow(line.beat / beats, line.totalMeasures, visible, paged)
  const { start, size, end } = windowAtBeat()
  const bars = useMemo(() => {
    const groups = Array.from({ length: line.totalMeasures }, () => [] as typeof line.song.notes)
    for (const note of line.song.notes) groups[Math.floor(note.startBeat / beats)].push(note)
    return groups
  }, [line, beats])
  const strip = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  const fill = useRef<HTMLElement>(null)
  usePlaybackFrame(s, () => {
    const current = windowAtBeat()
    const shift = current.shift + ((current.start - start) * 100) / size
    strip.current!.style.transform = 'translate3d(-' + shift + '%,0,0)'
    // The playhead follows musical time across the gutters between buttons.
    if (cursor.current) {
      const x = ((line.beat / beats - start) * 100) / size - shift
      cursor.current.style.transform = 'translate3d(clamp(11px, ' + x + '%, 100% - 11px),0,0)'
    }
    if (fill.current) fill.current.style.transform = 'translateX(' + (line.progress - 1) * 100 + '%)'
  })
  // Only explicit navigation animates. Independent translate leaves the
  // transport's per-frame transform intact and moves the cursor in sync.
  function reveal(from: string) {
    stopTransition()
    if (reduced) return
    for (const element of [strip.current, cursor.current]) {
      if (!element?.animate) continue
      transitions.current.push(
        element.animate(
          [
            { translate: from, opacity: 0.45 },
            { translate: '0 0', opacity: 1 },
          ],
          { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.25, 1)' },
        ),
      )
    }
  }
  function switchView(next: string) {
    if (view === next) return
    s.view = next
    s.publish()
    reveal(next === '简谱' ? '0 -6px' : '0 6px')
  }
  function turnPage(direction: -1 | 1) {
    s.seek((page + size * direction) * beats)
    reveal(direction * 22 + 'px 0')
  }
  function begin(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return
    stopTransition()
    suppress.current = false
    drag.current = {
      x: e.clientX,
      beat: line.beat,
      id: e.pointerId,
      resume: line.playing,
      moving: false,
    }
    // Capture on the note until the gesture becomes a drag (preserve tap-to-seek).
    const note = (e.target as HTMLElement).closest('button')
    const capture = note ?? e.currentTarget
    capture.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const delta = d.x - e.clientX
    if (!d.moving) {
      if (Math.abs(delta) < 5) return
      d.moving = suppress.current = true
      e.currentTarget.setPointerCapture(e.pointerId)
      e.currentTarget.classList.add('scrubbing')
      if (d.resume) s.pause()
    }
    const beat = d.beat + (delta * beats * size) / e.currentTarget.clientWidth
    s.seek(Math.min(line.totalBeats, Math.max(0, beat)))
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    e.currentTarget.classList.remove('scrubbing')
    if (!d.moving || line.ended) return
    if (line.mode === 'wait') s.seek(s.note.startBeat)
    if (d.resume) s.toggle()
  }
  const page = Math.floor((s.measure - 1) / size) * size
  const beat = Math.floor(line.beat) % beats
  return (
    <section
      className={'card score' + (voices > 1 ? ' polyphonic' : '')}
      style={{ '--voices': voices } as CSSProperties}
    >
      <div className="bar">
        <h2>
          <ListMusic />
          练习曲谱
        </h2>
        {s.target && (
          <div className="beat-dots" role="img" aria-label={'当前第 ' + (beat + 1) + ' 拍'}>
            {Array.from({ length: beats }, (_, i) => (
              <i key={i} className={i === beat ? 'active' : ''} />
            ))}
          </div>
        )}
        <div className="views">
          {['双视图', '简谱', '键盘谱'].map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => switchView(v)}>
              {v}
            </button>
          ))}
          {line.mode !== 'free' && (
            <button onClick={() => s.toggleRoll()}>
              <ArrowDownToLine size={15} />
              下落谱
            </button>
          )}
        </div>
      </div>
      {s.challenge ? (
        !line.ended && (
          <div className="score-challenge">
            <ChallengeControls s={s} horizontal />
          </div>
        )
      ) : annotated && (
        <HandGuide s={s} />
      )}
      <div
        className="staff"
        key={line.song.title}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onClickCapture={(e) => {
          if (suppress.current && e.detail > 0) {
            e.stopPropagation()
            suppress.current = false
          }
        }}
      >
        <div className="score-strip" ref={strip}>
          {/* On narrow screens the left edge can cross a bar between beats. */}
          {bars.slice(start, end + 1).map((notes, i) => {
            const bar = start + i
            const selected = !!s.target && bar + 1 === s.measure
            return (
              <div
                key={bar}
                data-bar={bar + 1}
                style={{ flexBasis: 100 / size + '%' }}
                className={'measure' + (selected ? ' selected' : '')}
              >
                <div className="measure-label">{String(bar + 1).padStart(2, '0')}</div>
                <div className="notes">
                  {notes.map((n) => (
                    <div
                      key={n.startBeat}
                      className={'slot' + (n.durationBeat < 1 ? ' half' : '')}
                      style={{
                        width: (n.durationBeat / beats) * 100 + '%',
                        paddingInline: n.durationBeat * 3,
                      }}
                    >
                      <ScoreButton s={s} note={n} fill={fill} />
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        {s.target && <div className="score-cursor" ref={cursor} aria-hidden="true" />}
      </div>
      {s.challenge && line.ended && <Results s={s} />}
      <div className="bar under">
        <HoldMeter s={s} />
        <div className="pages">
          <span className="drag-tip">
            <MoveHorizontal size={15} />
            左右拖动调整进度
          </span>
          <button title="上一页" disabled={!page} onClick={() => turnPage(-1)}>
            <ChevronLeft size={17} />
          </button>
          <span>
            第 {s.measure} / {line.totalMeasures} 小节
          </span>
          <button title="下一页" disabled={page + size >= line.totalMeasures} onClick={() => turnPage(1)}>
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
    </section>
  )
}

function KeyProgress({ s, midi }: Props & { midi: number }) {
  const bar = useRef<HTMLElement>(null)
  usePlaybackFrame(s, () => {
    const held = s.bus.activeNotes.get(midi)
    const duration = s.target && pitchesOf(s.target).includes(midi) && !s.countIn ? s.note.durationBeat : 1
    const progress = held
      ? Math.min(1, (s.now - held.startTime) / 1000 / s.secondsPerBeat / duration)
      : s.line.progress
    bar.current!.style.transform = 'scaleY(' + progress + ')'
  })
  return <i ref={bar} />
}

function Key({
  s,
  midi,
  voice,
  black = false,
}: Props & { midi: number; voice?: Voice; black?: boolean }) {
  const held = s.bus.activeNotes.get(midi)
  const target = voice !== undefined
  const accepted = target && s.line.hasHit(midi)
  const label = midiToKeyLabel(midi)
  function press(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    s.bus.noteOn({ midi, source: 'pointer', velocity: s.keyboard.velocity })
  }
  const release = () => s.bus.noteOff({ midi, source: 'pointer' })
  return (
    <button
      className={
        'key ' + (black ? 'black' : 'white') + (target ? ' target' : '') + (held ? ' held' : '')
      }
      data-pitch={midi}
      data-hand={voice?.hand}
      data-accepted={accepted || undefined}
      aria-pressed={!!held}
      aria-label={pitchName(midi) + ' ' + label}
      title={pitchName(midi) + ' · ' + label}
      onPointerDown={press}
      onPointerUp={release}
      onLostPointerCapture={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {(held || (target && s.line.playing)) && <KeyProgress s={s} midi={midi} />}
      {!black && (
        <>
          {s.labels && <span>{label}</span>}
          {midi % 12 === 0 && <small>{pitchName(midi)}</small>}
        </>
      )}
    </button>
  )
}

function LastDuration({ s }: Props) {
  usePlaybackReadout(s)
  return <>{s.lastSeconds.toFixed(2)} s</>
}

export function VirtualPiano({ s }: Props) {
  const { last } = s
  const keys = useRef<HTMLDivElement>(null)
  const compact = useMemo(() => compactRange(s.line.song), [s.line.song])
  const chords = useMemo(() => s.line.song.notes.some((n) => (n.pitches?.length ?? 0) > 1), [s.line.song])
  const fit = s.falling || (chords && s.line.mode !== 'free')
  const voices = s.target && !s.countIn ? voicesOf(s.target) : []
  const follow = s.target?.pitch
  useLayoutEffect(() => {
    const strip = keys.current!
    function center() {
      if (fit) {
        strip.scrollLeft = 0
        return
      }
      // Keep G3–C5 accessible together on compact screens.
      const key = strip.querySelector<HTMLElement>('[data-pitch="64"]')!
      strip.scrollLeft = key.parentElement!.offsetLeft + key.offsetWidth / 2 - strip.clientWidth / 2
    }
    center()
    window.addEventListener('resize', center)
    return () => window.removeEventListener('resize', center)
  }, [fit])
  useLayoutEffect(() => {
    const strip = keys.current!
    function reveal() {
      if (fit) return
      const pitch = follow ?? (last?.source !== 'pointer' ? last?.midi : undefined)
      if (pitch === undefined || strip.scrollWidth <= strip.clientWidth) return
      const key = strip.querySelector<HTMLElement>('[data-pitch="' + pitch + '"]')
      if (!key) return
      const bounds = strip.getBoundingClientRect()
      const rect = key.getBoundingClientRect()
      if (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)
        strip.scrollLeft += rect.left + rect.width / 2 - bounds.left - bounds.width / 2
    }
    reveal()
    window.addEventListener('resize', reveal)
    return () => window.removeEventListener('resize', reveal)
  }, [fit, follow, last])
  return (
    <section className={'card piano' + (fit && !s.falling ? ' chord-piano' : '')}>
      {s.falling && <Roll s={s} compact={compact} />}
      <div className="bar piano-tools">
        {s.falling ? (
          <HoldMeter s={s} />
        ) : (
          <h2>
            <Piano />
            虚拟钢琴
          </h2>
        )}
        <div className="monitor">
          {last ? (
            <span title={'简谱 ' + midiToJianpu(last.midi) + ' · ' + midiToKeyLabel(last.midi)}>
              {last.source.startsWith('midi:') ? 'MIDI · ' : ''}
              {pitchName(last.midi)} · vel {last.velocity} · <LastDuration s={s} />
            </span>
          ) : (
            <span>
              最近按键 <b>—</b>
            </span>
          )}
        </div>
        <div className="tools">
          <span
            className={'tone-state ' + s.audio.status}
            title="琴房音色，可在练习设置中调节触键和混响"
          >
            <i />
            {s.audio.status === 'ready'
              ? '原声三角琴'
              : s.audio.status === 'loading'
                ? '音源加载中'
                : '合成备用音色'}
          </span>
          <button
            className="labels"
            aria-pressed={s.labels}
            onClick={() => {
              s.labels = !s.labels
              s.publish()
            }}
          >
            <Keyboard size={18} />
            键位提示
            <i />
          </button>
          <b className="divider" />
          <div className="volume">
            <button
              title={s.volume ? '静音' : '取消静音'}
              onClick={() => s.setVolume(s.volume ? 0 : s.unmutedVolume)}
            >
              {s.volume ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </button>
            <Range label="音量" value={s.volume} max={1} step={0.01} onChange={(n) => s.setVolume(n)} />
          </div>
        </div>
      </div>
      <div className="keys" ref={keys}>
        {whitePitches.map((midi) => (
          <div key={midi} className={fit && !compact.includes(midi) ? 'pair outer' : 'pair'}>
            <Key s={s} midi={midi} voice={voices.find((v) => v.pitch === midi)} />
            {hasBlack(midi) && (
              <Key s={s} midi={midi + 1} black voice={voices.find((v) => v.pitch === midi + 1)} />
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
