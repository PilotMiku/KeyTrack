import type { NoteOff, NoteOn } from './input'
import type { ScoreNote } from './music'

type Target = Pick<ScoreNote, 'pitch' | 'startBeat' | 'durationBeat' | 'isRest'>
type Status = 'holding' | 'held' | 'short' | 'miss'
type Hold = { note: Target; midi: number }
export type Feedback = {
  kind: 'perfect' | 'good' | 'wrong' | 'miss' | 'short' | 'held'
  startBeat: number
  midi: number
  offsetMs: number
}

const perfectMs = 70
const goodMs = 180
const milliseconds = (beats: number, bpm: number) => Math.round((beats * 60000) / bpm)
const key = ({ source, midi }: NoteOff) => source + '/' + midi
const emptyStats = () => ({
  score: 0,
  combo: 0,
  maxCombo: 0,
  perfect: 0,
  good: 0,
  miss: 0,
  wrong: 0,
  short: 0,
  held: 0,
})

// Targets and the playhead use continuous beats across loop turns. Each onset
// uniquely identifies one event in the monophonic score.
export class RhythmJudge {
  stats = emptyStats()
  private from = 0
  private results = new Map<number, Status>()
  private holds = new Map<string, Hold>()

  reset(startBeat = 0) {
    this.from = startBeat
    this.stats = emptyStats()
    this.results.clear()
    this.holds.clear()
  }

  status(startBeat: number) {
    return this.results.get(startBeat)
  }

  tick(beat: number, bpm: number, notes: readonly Target[], finished = false): Feedback | null {
    let result: Feedback | null = null
    for (const [id, { note }] of this.holds) {
      if (beat >= note.startBeat + note.durationBeat || finished) result = this.finish(id, beat, bpm)
    }
    for (const { startBeat, pitch, isRest } of notes) {
      if (startBeat > beat) break
      if (isRest || startBeat < this.from || this.results.has(startBeat)) continue
      const offsetMs = milliseconds(beat - startBeat, bpm)
      if (!finished && offsetMs <= goodMs) continue
      this.results.set(startBeat, 'miss')
      this.stats.miss++
      this.stats.combo = 0
      result = { kind: 'miss', startBeat, midi: pitch, offsetMs }
    }
    // Bound memory even on indefinite A-B practice. Advancing the cutoff also
    // prevents counting an evicted note again when given the entire score.
    this.from = Math.max(this.from, beat - 32)
    for (const [startBeat, status] of this.results) {
      if (startBeat < this.from && status !== 'holding') this.results.delete(startBeat)
    }
    return result
  }

  press(event: NoteOn, beat: number, bpm: number, notes: readonly Target[], strict = true): Feedback {
    this.tick(beat, bpm, notes)
    this.release(event, beat, bpm)
    const { midi } = event
    let target: Target | undefined
    let offsetMs = 0
    for (const note of notes) {
      if (note.isRest || note.startBeat < this.from || this.results.has(note.startBeat)) continue
      const delta = milliseconds(beat - note.startBeat, bpm)
      if (delta < -goodMs) break
      if (strict ? note.pitch !== midi : (note.pitch - midi) % 12 !== 0) continue
      if (!target || Math.abs(delta) < Math.abs(offsetMs)) {
        target = note
        offsetMs = delta
      }
    }
    if (!target) {
      this.stats.wrong++
      this.stats.combo = 0
      return { kind: 'wrong', startBeat: beat, midi, offsetMs: 0 }
    }
    const kind = Math.abs(offsetMs) <= perfectMs ? 'perfect' : 'good'
    this.results.set(target.startBeat, 'holding')
    this.holds.set(key(event), { note: target, midi })
    this.stats[kind]++
    this.stats.score += kind === 'perfect' ? 80 : 50
    this.stats.combo++
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.stats.combo)
    return { kind, startBeat: target.startBeat, midi, offsetMs }
  }

  release(event: NoteOff, beat: number, bpm: number) {
    return this.finish(key(event), beat, bpm)
  }

  private finish(id: string, beat: number, bpm: number): Feedback | null {
    const hold = this.holds.get(id)
    if (!hold) return null
    this.holds.delete(id)
    const {
      note: { startBeat, durationBeat },
      midi,
    } = hold
    const offsetMs = milliseconds(beat - startBeat - durationBeat, bpm)
    const grace = Math.min(120, milliseconds(durationBeat * 0.2, bpm))
    const kind = offsetMs >= -grace ? 'held' : 'short'
    this.results.set(startBeat, kind)
    this.stats[kind]++
    if (kind === 'held') this.stats.score += 20
    else this.stats.combo = 0
    return { kind, startBeat, midi, offsetMs }
  }
}
