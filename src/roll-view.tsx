import {
  ArrowDownToLine,
  ListMusic,
  Maximize2,
  Minimize2,
  ListRestart,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Waves,
} from 'lucide-react'
import { Fragment, useRef } from 'react'
import type { PracticeSession } from './session'
import {
  handsOf,
  hasBlack,
  midiToJianpu,
  midiToKeyLabel,
  pitchesOf,
  whitePitches,
  type Hand,
  type Song,
  type ScoreNote,
} from './music'
import { notesBetween, visibleBeats } from './roll'
import { ScrollSpeed } from './scroll-speed'
import { usePlaybackFrame } from './playback-frame'
import { useRollLandscape } from './roll-landscape'
import { EdgeEffects } from './roll-effects'

type Props = { s: PracticeSession }
const percent = (beats: number, span: number) => (beats * 100) / span + '%'

export function compactRange(song: Song) {
  // Frame the whole song on small screens. The track must never pan mid-note.
  const pitches = song.notes.flatMap(pitchesOf)
  const low = Math.min(55, ...pitches)
  // A black key straddles two white keys. Keep its right neighbour in view.
  const highest = Math.max(72, ...pitches)
  const high = whitePitches.includes(highest) ? highest : highest + 1
  return whitePitches.filter((p) => p + Number(hasBlack(p)) >= low && p <= high)
}

// The transport advances once for the whole chord. Only the views split it
// into individual keys; each one has its own hand and judgement.
export function voicesOf(note: ScoreNote) {
  const pitches = pitchesOf(note)
  const hands = note.hands || pitches.length > 1 ? handsOf(note) : undefined
  return pitches.map((pitch, i) => ({
    pitch,
    hand: hands?.[i],
    adjacent: pitches[i - 1] === pitch - 1 || pitches[i + 1] === pitch + 1,
    key: midiToKeyLabel(pitch),
    jianpu: midiToJianpu(pitch),
    startBeat: note.startBeat,
    durationBeat: note.durationBeat,
  }))
}
export type Voice = ReturnType<typeof voicesOf>[number]
export const handName = (hand?: Hand) => (hand === 'left' ? '左手' : hand === 'right' ? '右手' : '')

export function pendingKeys(s: PracticeSession) {
  const keys = pitchesOf(s.note).filter((pitch) => !s.line.hasHit(pitch))
  return keys.length > 4 ? keys.length + ' 个音' : keys.map(midiToKeyLabel).join('+')
}

export function HandGuide({ s, pending = false }: Props & { pending?: boolean }) {
  const voices = s.target ? voicesOf(s.target) : []
  const legend = !voices[0]?.hand
  return (
    <span className="hand-guide">
      {(['left', 'right'] as const).map((hand) => {
        const keys = voices.filter((v) => v.hand === hand && (!pending || !s.line.hasHit(v.pitch)))
        if (!keys.length && (!legend || (s.part !== 'both' && hand !== s.part))) return null
        return (
          <span key={hand} data-hand={hand}>
            {handName(hand)} {keys.length > 4 ? keys.length + ' 音' : keys.map((v) => v.key).join('+')}
          </span>
        )
      })}
    </span>
  )
}

export const grades = {
  perfect: 'Perfect',
  good: 'Good',
  miss: 'Miss',
}

export function Impact({ perfect }: { perfect: boolean }) {
  return (
    <>
      <i className="ripple" />
      <i className="particles" />
      {perfect && (
        <i className="perfect-burst">
          <i className="perfect-star" />
        </i>
      )}
    </>
  )
}

function cue(s: PracticeSession, horizontal: boolean) {
  if (s.line.ended) return '全曲完成'
  if (!s.line.playing) {
    if (s.countIn !== 2) return '已暂停'
    if (s.note.hands || s.note.pitches) return <HandGuide s={s} />
    if (!horizontal && !s.note.isRest && visibleBeats(s.scrollSpeed) <= s.countIn)
      return '起始键 ' + s.note.key + ' · 预备两拍'
    return horizontal ? '跟随光标按键' : '音符到线按下，松键不扣分'
  }
  const hit = s.feedback
  if (hit) {
    const timing = hit.offsetMs > 0 ? '晚 ' : hit.offsetMs < 0 ? '早 ' : ''
    return (
      <span className={'grade ' + hit.kind} key={hit.time}>
        {hit.kind === 'perfect' && <Sparkles size={15} aria-hidden="true" />}
        {hit.kind === 'good' && <Waves size={15} aria-hidden="true" />}
        {grades[hit.kind]}
        {hit.kind !== 'miss' && <small>{timing + Math.abs(hit.offsetMs)} ms</small>}
      </span>
    )
  }
  if (s.countIn > 0) return '预备 · ' + Math.ceil(s.countIn)
  if (s.wrong || s.line.waiting) {
    return (
      <>
        {s.wrong ? '请按 ' : '等待按键 '}
        {s.note.hands || s.note.pitches ? <HandGuide s={s} pending /> : pendingKeys(s)}
      </>
    )
  }
  if (s.note.isRest) return '休止 · ' + s.note.durationBeat + ' 拍'
  if (s.note.hands || s.note.pitches) return <HandGuide s={s} />
  return '第 ' + s.measure + ' / ' + s.line.totalMeasures + ' 小节'
}

export function ChallengeControls({ s, horizontal = false }: Props & { horizontal?: boolean }) {
  const { score, combo } = s.judge.stats
  return (
    <>
      <div className="cue">{cue(s, horizontal)}</div>
      {s.challenge && (
        <>
          <div className="rhythm-score">
            得分 <strong key={score}>{score}</strong>
          </div>
          <div className="combo">
            连击 <strong key={combo}>{combo}</strong>
          </div>
        </>
      )}
      <button className="icon" onClick={() => s.restart()} title="重新开始">
        <RotateCcw />
      </button>
      {horizontal && (
        <button className="challenge-play" onClick={() => s.toggle()}>
          {s.line.playing ? <Pause size={15} /> : <Play size={15} />}
          {s.line.playing ? '暂停挑战' : s.countIn === 2 ? '开始挑战' : '继续挑战'}
        </button>
      )}
    </>
  )
}

function RollHeader({ s, phone, wide, setWide }: Props & ReturnType<typeof useRollLandscape>) {
  const progress = useRef<HTMLElement>(null)
  usePlaybackFrame(s, () => {
    if (progress.current)
      progress.current.style.transform = 'scaleX(' + s.line.beat / s.line.totalBeats + ')'
  })
  return (
    <div className="roll-header">
      {wide ? (
        <>
          <button className="exit-landscape" onClick={() => setWide(false)} aria-label="退出横屏">
            <Minimize2 size={17} />
            <span>退出横屏</span>
          </button>
          <div className="roll-title">
            <strong>{s.line.song.title}</strong>
            <small>
              {s.challenge ? '下落挑战' : s.line.mode === 'wait' ? '等待跟弹' : '示范播放'}
              {' · '}
              {Math.round(s.bpm)} BPM
            </small>
          </div>
          <i className="roll-progress" ref={progress} aria-hidden="true" />
        </>
      ) : (
        <>
          <h2>
            <ArrowDownToLine />
            下落谱
          </h2>
          <button className="back-score" onClick={() => s.toggleRoll()} title="切换到横向谱">
            <ListMusic size={16} />
            横向谱
          </button>
          {phone && (
            <button className="icon" title="进入横屏" onClick={() => setWide(true)}>
              <Maximize2 />
            </button>
          )}
        </>
      )}
      <ScrollSpeed s={s} />
      <ChallengeControls s={s} />
      {wide && (
        <button className="play" onClick={() => s.toggle()} title={s.line.playing ? '暂停' : '播放'}>
          {s.line.playing ? (
            <Pause size={17} fill="currentColor" />
          ) : (
            <Play size={17} fill="currentColor" />
          )}
        </button>
      )}
    </div>
  )
}

function Block({ s, note, black, origin }: Props & { note: Voice; black: boolean; origin: number }) {
  const span = visibleBeats(s.scrollSpeed)
  const status = s.challenge
    ? s.judge.status(note.startBeat, note.pitch)
    : note.startBeat <= s.rollBeat && (!s.line.waiting || s.line.hasHit(note.pitch))
      ? 'playing'
      : undefined
  const digit = note.jianpu.replace(/[\u0307\u0323]/g, '')
  const octave = note.pitch >= 72 ? 'high' : note.pitch < 60 ? 'low' : ''
  const handColor = { left: 'sky', right: 'lilac' }
  const color = note.hand
    ? handColor[note.hand]
    : note.pitch % 12 < 4 ? 'mint' : note.pitch % 12 < 7 ? 'sky' : 'lilac'
  return (
    <div
      className={[
        'fall-note',
        color,
        black ? 'sharp' : '',
        note.adjacent ? 'adjacent' : '',
        status,
        note.durationBeat < 1 ? 'quick' : '',
      ].join(' ')}
      data-beat={note.startBeat}
      data-midi={note.pitch}
      data-hand={note.hand}
      style={{ bottom: percent(note.startBeat - origin, span), height: percent(note.durationBeat, span) }}
      aria-label={handName(note.hand) + note.key + ' · ' + note.durationBeat + ' 拍'}
    >
      <div className="block-label">
        <small className={octave}>{digit}</small>
        <b>{note.key}</b>
      </div>
    </div>
  )
}

export function ReviewButton({ s, onReview }: Props & { onReview?: () => void }) {
  if (!s.hasMistakes) return null
  return (
    <button className="review-errors" onClick={onReview ?? s.openReview}>
      <ListRestart size={16} />
      错音复练
    </button>
  )
}

export function Results({ s, onReview }: Props & { onReview?: () => void }) {
  const { maxCombo, score } = s.judge.stats
  return (
    <div className="result-summary">
      <Trophy size={28} />
      <strong>
        {score} 分 · 最高连击 {maxCombo}
      </strong>
      <div className="result-grades">
        {(['perfect', 'good', 'miss'] as const).map((kind) => (
          <span key={kind} className={kind}>
            {grades[kind]} <b>{s.judge.stats[kind]}</b>
          </span>
        ))}
      </div>
      <div className="result-actions">
        <ReviewButton s={s} onReview={onReview} />
        <button onClick={() => s.restart()}>
          <RotateCcw size={16} />
          再来一次
        </button>
      </div>
    </div>
  )
}

export function Roll({ s, compact }: Props & { compact: number[] }) {
  const display = useRollLandscape()
  return (
    <>
      <RollHeader s={s} {...display} />
      <RollField
        s={s}
        compact={compact}
        onReview={() => {
          display.setWide(false)
          s.openReview()
        }}
      />
    </>
  )
}

function RollField({ s, compact, onReview }: Props & { compact: number[]; onReview: () => void }) {
  const { line, rollBeat: beat } = s
  const span = visibleBeats(s.scrollSpeed)
  const origin = Math.floor(beat)
  const scroll = useRef<HTMLDivElement>(null)
  // Include the next beat above the viewport. Only the shared layer moves
  // between beats, leaving the lanes and impact effects fixed at the keys.
  usePlaybackFrame(s, () => {
    scroll.current!.style.transform = `translate3d(0, ${percent(s.rollBeat - origin, span)}, 0)`
  })
  const notes = notesBetween(
    line,
    Math.max(beat, s.challenge ? s.runStart : 0),
    origin + span + 1,
  ).filter((note) => !s.challenge || note.startBeat >= s.runStart)
  const voices = notes.flatMap(voicesOf)
  const hit = line.playing ? s.feedback : undefined
  // Float toward open space, keeping clear of the next key on narrow screens.
  const next = hit && notes.find((n) => !n.isRest && n.startBeat > hit.startBeat)
  const position = hit ? compact.filter((pitch) => pitch < hit.midi).length / compact.length : 0
  const labelLeft = position > 0.7 || (position > 0.23 && hit && next && next.pitch > hit.midi)
  const lanes = whitePitches.map((pitch) => {
    const contains = (midi: number) => midi === pitch || (hasBlack(pitch) && midi === pitch + 1)
    const lane = voices.filter((n) => contains(n.pitch))
    const outer = compact.includes(pitch) ? '' : 'outer'
    const wrong = s.wrong && s.last && contains(s.last.midi) && s.bus.activeNotes.has(s.last.midi)
    // A natural and its sharp share a column, but can both sound in a chord.
    const lit = new Map<number, number>()
    for (const n of lane) {
      const status = s.judge.status(n.startBeat, n.pitch)
      const active = s.challenge
        ? status === 'perfect' || status === 'good'
        : n.startBeat <= beat && (!line.waiting || line.hasHit(n.pitch))
      if (active && !lit.has(n.pitch)) lit.set(n.pitch, n.startBeat)
    }
    // A late input can hit a short note after its block has left the field.
    if (hit && contains(hit.midi)) lit.set(hit.midi, hit.startBeat)
    return { pitch, lane, outer, wrong, lit }
  })
  return (
    <div className="fall-field" aria-label="下落音轨">
      {s.challenge && s.edgeEffects && line.playing && <EdgeEffects s={s} />}
      {lanes.map(({ pitch, outer, wrong, lit }) => (
        <div
          key={pitch}
          className={['lane', outer, pitch % 12 === 0 ? 'octave' : '', wrong ? 'error' : ''].join(' ')}
        >
          {line.playing && Array.from(lit, ([midi, start]) => {
            const impact = hit?.midi === midi ? hit : undefined
            const kind = impact?.kind ?? s.judge.status(start, midi)
            const sharp = midi !== pitch ? 'sharp' : ''
            return (
              <Fragment key={start + '-' + midi}>
                {impact && impact.kind !== 'miss' && (
                  <b
                    className={['hit-label', impact.kind + '-label', labelLeft ? 'left' : '', sharp].join(' ')}
                    aria-hidden="true"
                  >
                    {grades[impact.kind]}
                  </b>
                )}
                <i className={['spark', kind, sharp].join(' ')} aria-hidden="true">
                  {/* Sustained notes keep their glow without replaying the particles. */}
                  {(impact || !s.challenge) && <Impact perfect={impact?.kind === 'perfect'} />}
                </i>
              </Fragment>
            )
          })}
        </div>
      ))}
      <div ref={scroll} className="fall-scroll">
        {Array.from({ length: Math.ceil(span) + 1 }, (_, i) => (
          <div
            key={i}
            className={'beat-line' + ((origin + i + 1) % s.beatsPerBar === 0 ? ' downbeat' : '')}
            style={{ bottom: percent(i + 1, span) }}
          />
        ))}
        {notes
          .filter((n) => n.isRest)
          .map((n) => (
            <div
              key={n.startBeat}
              className="fall-rest"
              style={{ bottom: percent(n.startBeat - origin, span), height: percent(n.durationBeat, span) }}
            >
              0　休止
            </div>
          ))}
        {lanes.map(({ pitch, lane, outer }) => (
          <div key={pitch} className={'fall-column ' + outer}>
            {lane.map((n) => (
              <Block
                key={n.startBeat + '-' + n.pitch}
                s={s}
                note={n}
                origin={origin}
                black={pitch !== n.pitch}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="hit-line" />
      {line.ended ? (
        s.challenge ? (
          <Results s={s} onReview={onReview} />
        ) : (
          <div className="repeat-actions">
            <ReviewButton s={s} onReview={onReview} />
            <button className="launch" onClick={() => s.restart()}>
              再次播放
            </button>
          </div>
        )
      ) : !line.playing ? (
        <button className="launch" onClick={() => s.toggle()}>
          <Play size={15} fill="currentColor" />
          {s.countIn === 2
            ? '开始挑战'
            : s.challenge
              ? '继续挑战'
              : line.mode === 'wait'
                ? '开始跟弹'
                : '播放示范'}
        </button>
      ) : (
        s.countIn > 0 && (
          <div key={Math.ceil(s.countIn)} className="count-in">
            {Math.ceil(s.countIn)}
          </div>
        )
      )}
    </div>
  )
}
