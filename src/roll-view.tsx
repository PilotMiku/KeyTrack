import { ArrowDownToLine, ListMusic, Play, RotateCcw, Trophy } from 'lucide-react'
import type { PracticeSession } from './session'
import { whitePitches, hasBlack, type Song, type ScoreNote } from './music'
import { notesBetween } from './roll'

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

const grades = {
  wrong: '错键',
  miss: '漏音',
  held: '按满 +20',
  short: '松早了',
  good: '不错',
  perfect: '精准',
}

function cue(s: PracticeSession) {
  if (s.line.ended) return '全曲完成'
  if (!s.line.playing) return s.countIn === 2 ? '音符到线时按下，尾端到线时松开' : '已暂停'
  const hit = s.feedback
  if (s.challenge && hit && s.now - hit.time < 510) {
    const offset =
      hit.kind === 'perfect' || hit.kind === 'good'
        ? (hit.offsetMs > 0 ? '晚 ' : hit.offsetMs < 0 ? '早 ' : '') + Math.abs(hit.offsetMs) + ' ms'
        : ''
    return (
      <span className={'grade ' + hit.kind} key={hit.time}>
        {grades[hit.kind]} {offset}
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
            连击 <strong>{combo}</strong>
          </div>
        </>
      )}
      <button className="icon" onClick={() => s.restart()} title="重新开始">
        <RotateCcw />
      </button>
    </div>
  )
}

function Block({ s, note, black }: Props & { note: ScoreNote; black: boolean }) {
  const position = note.startBeat - s.rollBeat
  const status = s.challenge ? s.judge.status(note.startBeat) : position <= 0 ? 'playing' : undefined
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
      style={{ bottom: percent(position), height: percent(note.durationBeat) }}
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
  const { perfect, good, maxCombo, score, miss, held, short, wrong } = s.judge.stats
  return (
    <div className="result-summary">
      <Trophy size={28} />
      <strong>
        {score} 分 · 最高连击 {maxCombo}
      </strong>
      <span>
        精准 {perfect}　不错 {good}　按满 {held}
      </span>
      <span>
        漏音 {miss}　错键 {wrong}　早松 {short}
      </span>
      <button onClick={() => s.restart()}>
        <RotateCcw size={16} />
        再来一次
      </button>
    </div>
  )
}

export function Roll({ s, compact }: Props & { compact: number[] }) {
  const { line, rollBeat: beat } = s
  const notes = notesBetween(
    line,
    Math.max(beat, s.challenge ? s.runStart : 0),
    beat + windowBeats,
  ).filter((note) => !s.challenge || note.startBeat >= s.runStart)
  const first = Math.ceil(beat)
  const held = s.bus.activeNotes
  return (
    <div className="fall-field" aria-label="下落音轨">
      {Array.from({ length: windowBeats }, (_, i) => {
        const tick = first + i
        return (
          <div
            key={tick}
            className={'beat-line' + (tick % s.beatsPerBar === 0 ? ' downbeat' : '')}
            style={{ bottom: percent(tick - beat) }}
          />
        )
      })}
      {notes
        .filter((n) => n.isRest)
        .map((n) => (
          <div
            key={n.startBeat}
            className="fall-rest"
            style={{ bottom: percent(n.startBeat - beat), height: percent(n.durationBeat) }}
          >
            0　休止
          </div>
        ))}
      {whitePitches.map((pitch) => {
        const lane = notes.filter((n) => n.pitch === pitch || (hasBlack(pitch) && n.pitch === pitch + 1))
        const active = lane.some((n) =>
          s.challenge
            ? s.judge.status(n.startBeat) === 'holding'
            : n.startBeat <= beat &&
              (line.mode === 'demo' ? line.playing : !line.waiting && line.playing),
        )
        const wrongPitch = s.wrong
          ? s.last?.midi
          : s.feedback?.kind === 'wrong'
            ? s.feedback.midi
            : undefined
        const isWrong =
          wrongPitch !== undefined &&
          held.has(wrongPitch) &&
          (pitch === wrongPitch || (hasBlack(pitch) && pitch + 1 === wrongPitch))
        return (
          <div
            key={pitch}
            className={[
              'lane',
              !compact.includes(pitch) ? 'outer' : '',
              pitch % 12 === 0 ? 'octave' : '',
              active ? 'lit' : '',
              isWrong ? 'error' : '',
            ].join(' ')}
          >
            {lane.map((n) => (
              <Block key={n.startBeat} s={s} note={n} black={pitch !== n.pitch} />
            ))}
            {active && <i className="spark" />}
          </div>
        )
      })}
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
