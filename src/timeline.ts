import { pitchesOf, type Song } from './music'
import { matchPitch } from './judge'

export type Mode = 'free' | 'demo' | 'wait' | 'rhythm'
export type MeasureLoop = [number, number] // 1-based, inclusive

// Use beats as the only clock so a speed change never moves the playhead.
const EPSILON = 1e-9

export class Timeline {
  readonly song: Song
  readonly totalBeats: number
  readonly totalMeasures: number
  mode: Mode = 'demo'
  playing = false
  beat = 0
  index = 0
  speed = 1
  strict = true
  loop: MeasureLoop | null = null
  private accepted = new Set<number>()
  private lap = 0
  private tail = 0
  private lastElapsedMs = 0
  private inGrace = false

  constructor(song: Song) {
    this.song = song
    const last = song.notes.at(-1)
    if (!last) throw new Error('曲谱至少需要一个音符或休止符')
    this.totalBeats = last.startBeat + last.durationBeat
    this.totalMeasures = Math.ceil(this.totalBeats / song.timeSignature[0])
  }

  get ended() {
    return this.beat >= this.totalBeats && !this.inGrace
  }

  get progress() {
    const note = this.song.notes[this.index]
    return Math.max(0, Math.min(1, (this.beat - note.startBeat) / note.durationBeat))
  }

  get waiting() {
    if (!this.playing || this.mode !== 'wait') return false
    const note = this.song.notes[this.index]
    return !note.isRest && this.accepted.size < (note.pitches?.length ?? 1)
  }

  get start() {
    return this.loop ? (this.loop[0] - 1) * this.song.timeSignature[0] : 0
  }

  get end() {
    return this.loop
      ? Math.min(this.totalBeats, this.loop[1] * this.song.timeSignature[0])
      : this.totalBeats
  }

  // Consecutive passes over the same bar must be distinct judge events.
  get continuousBeat() {
    return this.beat + this.lap * (this.end - this.start) + this.tail
  }

  setLoop(range: MeasureLoop | null) {
    if (!range) {
      this.loop = null
      this.lap = 0
      return
    }
    if (!range.every(Number.isInteger)) return
    const clamp = (value: number) => Math.min(this.totalMeasures, Math.max(1, value))
    const [a, b] = range.map(clamp)
    this.loop = [Math.min(a, b), Math.max(a, b)]
    this.seek(this.start)
  }

  setMode(mode: Mode) {
    if (this.mode === mode) return
    this.pause()
    this.mode = mode
    this.seek(this.start)
  }

  seek(beat: number) {
    if (!Number.isFinite(beat)) return
    this.tail = 0
    this.inGrace = false
    this.lap = 0
    this.beat =
      this.loop && (beat < this.start || beat >= this.end)
        ? this.start
        : Math.min(this.totalBeats, Math.max(0, beat))
    const next = this.song.notes.findIndex((note) => note.startBeat > this.beat)
    this.index = (next < 0 ? this.song.notes.length : next) - 1
    this.accepted.clear()
    const finalStart = this.song.notes.at(-1)!.startBeat
    this.lastElapsedMs = (Math.max(0, this.beat - finalStart) * 60000) / (this.song.bpm * this.speed)
    if (this.ended) this.pause()
  }

  play() {
    if (this.mode === 'free') return
    if (this.ended) this.seek(this.start)
    this.playing = true
  }

  pause() {
    this.playing = false
  }

  hasHit(midi: number) {
    return this.accepted.has(midi)
  }

  hit(midi: number) {
    if (!this.waiting) return false
    const pitch = matchPitch(pitchesOf(this.song.notes[this.index]), midi, this.strict, this.accepted)
    if (pitch === undefined) return false
    this.accepted.add(pitch)
    return true
  }

  advance(seconds: number, lastWindowMs = 0) {
    if (!this.playing || this.waiting) return
    const bpm = this.song.bpm * this.speed
    let remaining = (seconds * bpm) / 60
    if (!Number.isFinite(remaining) || remaining <= 0) return

    const end = this.end
    let wrapped = false
    // Consume the full elapsed time across notes and rests, stopping exactly
    // at the next unplayed note even if a frame spans several boundaries.
    while (remaining > 0 && !this.waiting) {
      const next = this.song.notes[this.index + 1]
      // Track the final onset in elapsed playing time, even when a speed
      // change occurs during the note or its short late-hit window.
      if (!next) this.lastElapsedMs += (remaining * 60000) / bpm
      const boundary = Math.min(end, next?.startBeat ?? end)
      const distance = boundary - this.beat
      if (remaining + EPSILON < distance) {
        this.beat += remaining
        return
      }
      remaining -= distance
      this.beat = boundary
      this.accepted.clear()
      if (boundary < end) {
        this.index++
      } else if (this.loop) {
        const lap = this.lap + 1
        this.seek(this.start)
        this.lap = lap
        // A complete pass without a wait also covers loops made only of rests.
        if (wrapped && remaining > 0) {
          this.lap += Math.floor(remaining / (end - this.start))
          remaining %= end - this.start
        }
        wrapped = true
      } else {
        // A very fast final eighth note can end before its late-hit window.
        // Keep the scrubber at the end while the judge clock runs out.
        const last = this.song.notes[this.index]
        if (!last.isRest && lastWindowMs > 0) this.tail += Math.max(0, remaining)
        this.inGrace = !last.isRest && lastWindowMs > 0 && this.lastElapsedMs <= lastWindowMs + EPSILON
        if (!this.inGrace) this.pause()
        return
      }
    }
  }
}
