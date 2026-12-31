import type { NoteOn } from './input'
import { pitchesOf, type ScoreNote } from './music'

type Target = Pick<ScoreNote, 'pitch' | 'pitches' | 'startBeat' | 'durationBeat' | 'isRest'>
export type Feedback = {
  kind: 'perfect' | 'good' | 'miss'
  startBeat: number
  midi: number
  offsetMs: number
}

const perfectMs = 80
export const goodMs = 160
// Allow for floating-point drift at inclusive boundaries, rounding only for display.
const epsilonMs = 1e-6
const milliseconds = (beats: number, bpm: number) => (beats * 60000) / bpm
const emptyStats = () => ({
  score: 0,
  combo: 0,
  maxCombo: 0,
  perfect: 0,
  good: 0,
  miss: 0,
})

// Match the exact key first. In pitch-class mode a second attack may cover
// another octave in the chord, but a single press can only cover one pitch.
export function matchPitch(
  pitches: readonly number[],
  midi: number,
  strict: boolean,
  resolved?: { has(pitch: number): boolean },
) {
  const exact = pitches.includes(midi) ? midi : undefined
  if (strict || (exact !== undefined && !resolved?.has(exact))) return exact
  const matches = pitches.filter((pitch) => (pitch - midi) % 12 === 0)
  return matches.find((pitch) => !resolved?.has(pitch)) ?? matches[0]
}

export function nearestPitch(pitches: readonly number[], midi: number) {
  return pitches.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a))
}

// A pitch and its continuous onset identify one target across chord notes
// and successive passes through an A-B loop.
export class RhythmJudge {
  stats = emptyStats()
  private from = 0
  private results = new Map<number, Map<number, Feedback['kind']>>()
  private changes: { beat: number; previousBpm: number }[] = []

  constructor(
    private readonly onFeedback?: (feedback: Feedback) => void,
    private readonly onWrong?: (startBeat: number, expected: number, actual: number) => void,
  ) {}

  reset(startBeat = 0) {
    this.from = startBeat
    this.stats = emptyStats()
    this.results.clear()
    this.changes.length = 0
  }

  status(startBeat: number, midi?: number) {
    const grades = this.results.get(startBeat)
    if (midi !== undefined) return grades?.get(midi)
    return grades?.values().next().value
  }

  changeTempo(beat: number, previousBpm: number) {
    if (beat > this.from && this.changes.at(-1)?.beat !== beat)
      this.changes.push({ beat, previousBpm })
  }

  // A late press can span tempo changes. Count only the elapsed beats at
  // each rate, using the current rate for the remaining time to a future note.
  private offsetMs(startBeat: number, beat: number, bpm: number) {
    let elapsed = 0
    for (let i = this.changes.length - 1; i >= 0; i--) {
      const change = this.changes[i]
      if (change.beat <= startBeat) break
      elapsed += milliseconds(beat - change.beat, bpm)
      beat = change.beat
      bpm = change.previousBpm
    }
    return elapsed + milliseconds(beat - startBeat, bpm)
  }

  private record(kind: Feedback['kind'], startBeat: number, midi: number, offset: number) {
    const feedback = { kind, startBeat, midi, offsetMs: Math.round(offset) || 0 }
    const grades = this.results.get(startBeat) ?? new Map<number, Feedback['kind']>()
    grades.set(midi, kind)
    this.results.set(startBeat, grades)
    this.stats[kind]++
    if (kind === 'miss') this.stats.combo = 0
    else {
      this.stats.score += kind === 'perfect' ? 100 : 65
      this.stats.combo++
      this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo)
    }
    this.onFeedback?.(feedback)
    return feedback
  }

  tick(beat: number, bpm: number, notes: readonly Target[], finished = false): Feedback | null {
    let result: Feedback | null = null
    for (const note of notes) {
      const { startBeat, isRest } = note
      if (startBeat > beat) break
      if (isRest || startBeat < this.from) continue
      const offset = this.offsetMs(startBeat, beat, bpm)
      if (!finished && offset <= goodMs + epsilonMs) break
      for (const pitch of pitchesOf(note)) {
        if (!this.status(startBeat, pitch)) result = this.record('miss', startBeat, pitch, offset)
      }
    }
    // Bound memory even on indefinite A-B practice. Advancing the cutoff also
    // prevents counting an evicted note again when given the entire score.
    this.from = Math.max(this.from, beat - 32)
    for (const startBeat of this.results.keys()) {
      if (startBeat < this.from) this.results.delete(startBeat)
    }
    while (this.changes.length && this.changes[0].beat <= this.from) this.changes.shift()
    return result
  }

  press(
    { midi }: NoteOn,
    beat: number,
    bpm: number,
    notes: readonly Target[],
    strict = true,
  ): Feedback | null {
    const missed = this.tick(beat, bpm, notes)
    let hit: { startBeat: number; pitch: number; offset: number } | undefined
    let nearest: { startBeat: number; expected: number; offset: number } | undefined
    let repeatDistance = Infinity
    for (const note of notes) {
      const { startBeat } = note
      if (note.isRest || startBeat < this.from) continue
      const offset = this.offsetMs(startBeat, beat, bpm)
      if (offset < -goodMs - epsilonMs) break
      if (offset > goodMs + epsilonMs) continue
      const pitches = pitchesOf(note)
      const grades = this.results.get(startBeat)
      const pitch = matchPitch(pitches, midi, strict, grades)
      if (pitch !== undefined) {
        if (grades?.has(pitch)) repeatDistance = Math.min(repeatDistance, Math.abs(offset))
        else if (!hit || Math.abs(offset) < Math.abs(hit.offset)) hit = { startBeat, pitch, offset }
      } else if (this.onWrong && (!nearest || Math.abs(offset) < Math.abs(nearest.offset))) {
        const available = pitches.filter((p) => !grades?.has(p))
        if (!available.length) continue
        const expected = nearestPitch(available, midi)
        nearest = { startBeat, expected, offset }
      }
    }
    // Stray presses leave the window open for a correction. Only a missed
    // onset resets the combo, and a hit is final regardless of release time.
    if (!hit) {
      if (nearest && Math.abs(nearest.offset) < repeatDistance)
        this.onWrong?.(nearest.startBeat, nearest.expected, midi)
      return missed
    }
    const kind = Math.abs(hit.offset) <= perfectMs + epsilonMs ? 'perfect' : 'good'
    return this.record(kind, hit.startBeat, hit.pitch, hit.offset)
  }
}
