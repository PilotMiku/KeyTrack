import { handsOf, midiToJianpu, midiToKeyLabel, pitchesOf, type Hand, type Song } from './music'
import { scrollSpeedRange } from './roll'
import type { MeasureLoop, Mode } from './timeline'

export type Part = Hand | 'both'
export const partNames = { both: '双手', left: '左手', right: '右手' }
export const speeds = [0.5, 0.75, 1, 1.25, 1.5]

type ScoreRef = Pick<Song, 'title' | 'importId'>
// Built-ins and scores saved before import IDs have unique titles within the library.
export const sameScore = (a: ScoreRef, b: ScoreRef) => a.title === b.title && a.importId === b.importId

export function availableParts(song: Song): Part[] {
  if (!song.notes.some((n) => n.pitches || n.hands)) return ['both']
  const hands = new Set(song.notes.flatMap(handsOf))
  return hands.size === 2 ? ['both', 'left', 'right'] : ['both']
}

// Keep every time slot. Removing the other hand must never move a downbeat.
export function partScore(song: Song, part: Part): Song {
  if (part === 'both' && !song.notes.some((n) => n.pitches || n.hands)) return song
  const notes = song.notes.map((n) => {
    if (n.isRest) return n
    const hands = handsOf(n)
    if (part === 'both') return n.hands ? n : { ...n, hands }
    const pitches = pitchesOf(n).filter((_, i) => hands[i] === part)
    const pitch = pitches.at(-1) ?? -1
    return {
      ...n,
      pitch,
      pitches,
      hands: pitches.map(() => part),
      isRest: pitch < 0,
      key: midiToKeyLabel(pitch),
      jianpu: midiToJianpu(pitch),
    }
  })
  return { ...song, notes }
}

function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

const preferences = 'keytrack.preferences.v1'
const history = 'keytrack.history.v1'
const partValid = (value: unknown): value is Part =>
  value === 'both' || value === 'left' || value === 'right'
const bounded = (value: number, max: number) => Number.isFinite(value) && value >= 0 && value <= max
const validBar = (v: number) => Number.isInteger(v) && v > 0 && v <= 256
const validLoop = (v: unknown): v is MeasureLoop =>
  Array.isArray(v) && v.length === 2 && v.every(validBar) && v[0] <= v[1]

export interface Preferences extends ScoreRef {
  part: Part
  mode: Mode
  falling: boolean
  scrollSpeed: number
  edgeEffects: boolean
  beat: number
  loop: MeasureLoop | null
  speed: number
  volume: number
  unmutedVolume: number
  ambience: number
  velocity: number
  strict: boolean
  transpose: number
  labels: boolean
  view: string
  metronome: boolean
}

export function loadPreferences(): Preferences {
  const p = read(preferences) ?? {}
  return {
    title: typeof p.title === 'string' ? p.title : '',
    importId: typeof p.importId === 'string' ? p.importId : undefined,
    part: partValid(p.part) ? p.part : 'both',
    mode: ['wait', 'rhythm', 'free'].includes(p.mode) ? p.mode : 'demo',
    falling: p.falling === true,
    scrollSpeed:
      Number.isFinite(p.scrollSpeed) &&
      Number.isInteger(p.scrollSpeed * 10) &&
      p.scrollSpeed >= scrollSpeedRange.min &&
      p.scrollSpeed <= scrollSpeedRange.max
        ? p.scrollSpeed
        : 1,
    edgeEffects: p.edgeEffects !== false,
    beat: bounded(p.beat, 1024) ? p.beat : 0,
    loop: validLoop(p.loop) ? p.loop : null,
    speed: speeds.includes(p.speed) ? p.speed : 1,
    volume: bounded(p.volume, 1) ? p.volume : 0.75,
    unmutedVolume: bounded(p.unmutedVolume, 1) && p.unmutedVolume > 0 ? p.unmutedVolume : 0.75,
    ambience: bounded(p.ambience, 0.5) ? p.ambience : 0.18,
    velocity: [40, 90, 112].includes(p.velocity) ? p.velocity : 90,
    strict: p.strict !== false,
    transpose: Number.isInteger(p.transpose) && Math.abs(p.transpose) <= 12 ? p.transpose : 0,
    labels: p.labels !== false,
    view: ['简谱', '键盘谱'].includes(p.view) ? p.view : '双视图',
    metronome: p.metronome === true,
  }
}
export const savePreferences = (p: Preferences) => write(preferences, p)

export interface Trouble {
  bar: number
  beat: number
  expected: number
  actual?: number
  wrong: number
  miss: number
}

export interface Attempt extends ScoreRef {
  part: Part
  mode: 'wait' | 'rhythm'
  time: number
  speed: number
  complete: boolean
  loop: MeasureLoop | null
  correct: number
  wrong: number
  miss: number
  score: number
  maxCombo: number
  trouble: Trouble[]
}

function ratio(a: Attempt) {
  const total = a.correct + (a.mode === 'wait' ? a.wrong : a.miss)
  return total ? a.correct / total : 0
}

export function accuracy(a: Attempt) {
  const rate = ratio(a)
  return rate === 1 ? 100 : Math.min(99, Math.round(rate * 100))
}

function isAttempt(a: Attempt): boolean {
  return (
    a &&
    typeof a.title === 'string' &&
    (a.importId === undefined || typeof a.importId === 'string') &&
    partValid(a.part) &&
    (a.mode === 'rhythm' || a.mode === 'wait') &&
    speeds.includes(a.speed) &&
    typeof a.complete === 'boolean' &&
    bounded(a.time, 8.64e15) &&
    [a.correct, a.wrong, a.miss, a.score, a.maxCombo].every((v) => Number.isInteger(v) && v >= 0) &&
    (a.loop === null || validLoop(a.loop)) &&
    Array.isArray(a.trouble) &&
    a.trouble.every(
      (t) =>
        t &&
        validBar(t.bar) &&
        bounded(t.beat, 4.5) &&
        t.beat >= 1 &&
        Number.isInteger(t.expected) &&
        (t.actual === undefined || Number.isInteger(t.actual)) &&
        Number.isInteger(t.wrong) &&
        Number.isInteger(t.miss),
    )
  )
}

export class PracticeLog {
  entries: Attempt[] = []
  best: Attempt[] = []
  active?: Attempt
  private dirty = false

  constructor() {
    const saved = read(history)
    if (Array.isArray(saved?.entries)) this.entries = saved.entries.filter(isAttempt).slice(0, 50)
    if (Array.isArray(saved?.best)) this.best = saved.best.filter(isAttempt)
  }

  personalBest(song: ScoreRef, part: Part, mode: Attempt['mode']) {
    return this.best.find(
      (entry) => sameScore(entry, song) && entry.part === part && entry.mode === mode,
    )
  }

  // Pausing, opening history and resuming all update one row for this attempt.
  update(attempt: Attempt) {
    if (this.active !== attempt) {
      this.active = attempt
      this.entries = [attempt, ...this.entries.slice(0, 49)]
    }
    this.dirty = true
    if (!attempt.complete || attempt.loop) return
    const prev = this.personalBest(attempt, attempt.part, attempt.mode)
    if (prev && (attempt.mode === 'wait' ? ratio(prev) >= ratio(attempt) : prev.score >= attempt.score))
      return
    this.best = [{ ...attempt, trouble: [] }, ...this.best.filter((entry) => entry !== prev)]
  }

  save() {
    if (this.dirty) this.dirty = !write(history, { entries: this.entries, best: this.best })
    return !this.dirty
  }
}
