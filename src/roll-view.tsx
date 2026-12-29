import { ArrowDownToLine, ListMusic, Play, RotateCcw, Trophy } from 'lucide-react'
import { useRef } from 'react'
import type { PracticeSession } from './session'
import { whitePitches, hasBlack, type Song, type ScoreNote } from './music'
import { notesBetween } from './roll'
import { usePlaybackFrame } from './playback-frame'

type Props = { s: PracticeSession }
const windowBeats = 6
const percent = (beats: number) => (beats * 100) / windowBeats + '%'

export function compactRange(song: Song) {
  // Frame the whole song on small screens. The track must never pan mid-note.
  const pitches = song.notes.filter((n) => !n.isRest).map((n) => n.pitch)
  const low = Math.min(55, ...pitches)
  const high = Math.max(72, ...pitches)
  return whitePitches.filter((p) => p + Number(hasBlack(p)) >= low && p <= high)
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

function cue(s: PracticeSession) {
  if (s.line.ended) return '全曲完成'
  if (!s.line.playing) return s.countIn === 2 ? '音符到线按下，松键不扣分' : '已暂停'
  const hit = s.feedback
  if (hit) {
    const timing = hit.offsetMs > 0 ? '晚 ' : hit.offsetMs < 0 ? '早 ' : ''
    return (
      <span className={'grade ' + hit.kind} key={hit.time}>
        {grades[hit.kind]}
        {hit.kind !== 'miss' && <small>{timing + Math.abs(hit.offsetMs)} ms</small>}
      </span>
    )
  }
  if (s.countIn > 0) return '预备 · ' + Math.ceil(s.countIn)
  if (s.wrong) return '请按 ' + s.note.key
  if (s.line.waiting) return '等待按键 ' + s.note.key
  if (s.note.isRest) return '休止 · ' + s.note.durationBeat + ' 拍'
  return '第 ' + s.measure + ' / ' + s.line.totalMeasures + ' 小节'
}

export function RollHeader({ s }: Props) {
  const { score, combo } = s.judge.stats
  return (
    <div className="roll-header">
      <h2>
        <ArrowDownToLine />
        下落谱
      </h2>
      <button className="back-score" onClick={() => s.toggleRoll()} title="切换到横向谱">
        <ListMusic size={16} />
        横向谱
      </button>
      <div className="cue">{cue(s)}</div>
      {s.challenge && (
        <>
          <div className="rhythm-score">
            得分 <strong>{score}</strong>
          </div>
          <div className="combo">
            连击 <strong key={combo}>{combo}</strong>
          </div>
        </>
      )}
      <button className="icon" onClick={() => s.restart()} title="重新开始">
        <RotateCcw />
      </button>
    </div>
  )
}

function Block({ s, note, black, origin }: Props & { note: ScoreNote; black: boolean; origin: number }) {
  const status = s.challenge
    ? s.judge.status(note.startBeat)
    : note.startBeat <= s.rollBeat
      ? 'playing'
      : undefined
  const digit = note.jianpu.replace(/[\u0307\u0323]/g, '')
  const octave = note.pitch >= 72 ? 'high' : note.pitch < 60 ? 'low' : ''
  const color = note.pitch % 12 < 4 ? 'mint' : note.pitch % 12 < 7 ? 'sky' : 'lilac'
  return (
    <div
      className={[
        'fall-note',
        color,
        black ? 'sharp' : '',
        status,
        note.durationBeat < 1 ? 'quick' : '',
      ].join(' ')}
      data-beat={note.startBeat}
      data-midi={note.pitch}
      style={{ bottom: percent(note.startBeat - origin), height: percent(note.durationBeat) }}
      aria-label={note.key + ' · ' + note.durationBeat + ' 拍'}
    >
      <div className="block-label">
        <small className={octave}>{digit}</small>
        <b>{note.key}</b>
      </div>
    </div>
  )
}

function Results({ s }: Props) {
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
      <button onClick={() => s.restart()}>
        <RotateCcw size={16} />
        再来一次
      </button>
    </div>
  )
}

export function Roll({ s, compact }: Props & { compact: number[] }) {
  const { line, rollBeat: beat } = s
  const origin = Math.floor(beat)
  const scroll = useRef<HTMLDivElement>(null)
  // Include the next beat above the viewport. Only the shared layer moves
  // between beats, leaving the lanes and impact effects fixed at the keys.
  usePlaybackFrame(s, () => {
    scroll.current!.style.transform = `translate3d(0, ${percent(s.rollBeat - origin)}, 0)`
  })
  const notes = notesBetween(
    line,
    Math.max(beat, s.challenge ? s.runStart : 0),
    origin + windowBeats + 1,
  ).filter((note) => !s.challenge || note.startBeat >= s.runStart)
  const hit = line.playing ? s.feedback : undefined
  // Float toward open space, keeping clear of the next key on narrow screens.
  const next = hit && notes.find((n) => !n.isRest && n.startBeat > hit.startBeat)
  const position = hit ? compact.filter((pitch) => pitch < hit.midi).length / compact.length : 0
  const labelLeft = position > 0.7 || (position > 0.23 && hit && next && next.pitch > hit.midi)
  const lanes = whitePitches.map((pitch) => {
    const contains = (midi: number) => midi === pitch || (hasBlack(pitch) && midi === pitch + 1)
    const lane = notes.filter((n) => contains(n.pitch))
    const outer = compact.includes(pitch) ? '' : 'outer'
    const active = lane.find((n) => {
      if (!s.challenge) return n.startBeat <= beat && !line.waiting
      const status = s.judge.status(n.startBeat)
      return status === 'perfect' || status === 'good'
    })
    const wrong = s.wrong && s.last && contains(s.last.midi) && s.bus.activeNotes.has(s.last.midi)
    // A late input can still hit a short note after its block has left the field.
    const impact = hit && contains(hit.midi) ? hit : undefined
    const midi = impact?.midi ?? active?.pitch
    const kind = impact?.kind ?? (active && s.judge.status(active.startBeat))
    const start = impact?.startBeat ?? active?.startBeat
    return { pitch, lane, outer, wrong, midi, kind, start, impact }
  })
  return (
    <div className="fall-field" aria-label="下落音轨">
      {lanes.map(({ pitch, outer, wrong, midi, kind, start, impact }) => (
        <div
          key={pitch}
          className={['lane', outer, pitch % 12 === 0 ? 'octave' : '', wrong ? 'error' : ''].join(' ')}
        >
          {impact?.kind === 'perfect' && (
            <b
              key={'label-' + start}
              className={[
                'perfect-label',
                labelLeft ? 'left' : '',
                midi !== pitch ? 'sharp' : '',
              ].join(' ')}
              aria-hidden="true"
            >
              Perfect
            </b>
          )}
          {line.playing && midi !== undefined && (
            <i
              key={start}
              className={['spark', kind, midi !== pitch ? 'sharp' : ''].join(' ')}
              aria-hidden="true"
            >
              {/* A sustained note keeps its glow. Only the original attack emits particles. */}
              {(impact || !s.challenge) && (
                <Impact perfect={impact?.kind === 'perfect'} />
              )}
            </i>
          )}
        </div>
      ))}
      <div ref={scroll} className="fall-scroll">
        {Array.from({ length: windowBeats + 1 }, (_, i) => (
          <div
            key={i}
            className={'beat-line' + ((origin + i + 1) % s.beatsPerBar === 0 ? ' downbeat' : '')}
            style={{ bottom: percent(i + 1) }}
          />
        ))}
        {notes
          .filter((n) => n.isRest)
          .map((n) => (
            <div
              key={n.startBeat}
              className="fall-rest"
              style={{ bottom: percent(n.startBeat - origin), height: percent(n.durationBeat) }}
            >
              0　休止
            </div>
          ))}
        {lanes.map(({ pitch, lane, outer }) => (
          <div key={pitch} className={'fall-column ' + outer}>
            {lane.map((n) => (
              <Block key={n.startBeat} s={s} note={n} origin={origin} black={pitch !== n.pitch} />
            ))}
          </div>
        ))}
      </div>
      <div className="hit-line" />
      {line.ended ? (
        s.challenge ? (
          <Results s={s} />
        ) : (
          <button className="launch" onClick={() => s.restart()}>
            再次播放
          </button>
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
