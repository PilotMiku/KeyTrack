import type { NoteOn } from './input'
import type { ScoreNote } from './music'

type Target = Pick<ScoreNote, 'pitch' | 'startBeat' | 'durationBeat' | 'isRest'>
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

// Targets and the playhead use continuous beats across loop turns. Each onset
// uniquely identifies one event in the monophonic score.
export class RhythmJudge {
  stats = emptyStats()
  private from = 0
  private results = new Map<number, Feedback['kind']>()

  reset(startBeat = 0) {
    this.from = startBeat
    this.stats = emptyStats()
    this.results.clear()
  }

  status(startBeat: number) {
    return this.results.get(startBeat)
  }

  tick(beat: number, bpm: number, notes: readonly Target[], finished = false): Feedback | null {
    let result: Feedback | null = null
    for (const { startBeat, pitch, isRest } of notes) {
      if (startBeat > beat) break
      if (isRest || startBeat < this.from || this.results.has(startBeat)) continue
      const offset = milliseconds(beat - startBeat, bpm)
      if (!finished && offset <= goodMs + epsilonMs) break
      this.results.set(startBeat, 'miss')
      this.stats.miss++
      this.stats.combo = 0
      result = { kind: 'miss', startBeat, midi: pitch, offsetMs: Math.round(offset) }
    }
    // Bound memory even on indefinite A-B practice. Advancing the cutoff also
    // prevents counting an evicted note again when given the entire score.
    this.from = Math.max(this.from, beat - 32)
    for (const startBeat of this.results.keys()) {
      if (startBeat < this.from) this.results.delete(startBeat)
    }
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
    let target: Target | undefined
    let offset = 0
    for (const note of notes) {
      if (note.isRest || note.startBeat < this.from || this.results.has(note.startBeat)) continue
      const delta = milliseconds(beat - note.startBeat, bpm)
      if (delta < -goodMs - epsilonMs) break
      if (strict ? note.pitch !== midi : (note.pitch - midi) % 12 !== 0) continue
      if (!target || Math.abs(delta) < Math.abs(offset)) {
        target = note
        offset = delta
      }
    }
    // Stray presses leave the window open for a correction. Only a missed
    // onset resets the combo, and a hit is final regardless of release time.
    if (!target) return missed
    const kind = Math.abs(offset) <= perfectMs + epsilonMs ? 'perfect' : 'good'
    this.results.set(target.startBeat, kind)
    this.stats[kind]++
    this.stats.score += kind === 'perfect' ? 100 : 65
    this.stats.combo++
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo)
    return { kind, startBeat: target.startBeat, midi: target.pitch, offsetMs: Math.round(offset) || 0 }
  }
}
