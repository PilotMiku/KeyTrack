import type { Song } from './music'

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
  private accepted = false
  private lap = 0
  private tail: number | null = null

  constructor(song: Song) {
    this.song = song
    const last = song.notes.at(-1)
    if (!last) throw new Error('曲谱至少需要一个音符或休止符')
    this.totalBeats = last.startBeat + last.durationBeat
    this.totalMeasures = Math.ceil(this.totalBeats / song.timeSignature[0])
  }

  get ended() {
    return this.beat >= this.totalBeats && this.tail === null
  }

  get progress() {
    const note = this.song.notes[this.index]
    return Math.max(0, Math.min(1, (this.beat - note.startBeat) / note.durationBeat))
  }

  get waiting() {
    return this.playing && this.mode === 'wait' && !this.accepted && !this.song.notes[this.index].isRest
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
    return this.beat + this.lap * (this.end - this.start) + (this.tail ?? 0)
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
    this.tail = null
    this.lap = 0
    this.beat =
      this.loop && (beat < this.start || beat >= this.end)
        ? this.start
        : Math.min(this.totalBeats, Math.max(0, beat))
    const next = this.song.notes.findIndex((note) => note.startBeat > this.beat)
    this.index = (next < 0 ? this.song.notes.length : next) - 1
    this.accepted = false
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

  hit(midi: number) {
    if (!this.waiting) return false
    const pitch = this.song.notes[this.index].pitch
    this.accepted = this.strict ? midi === pitch : (midi - pitch) % 12 === 0
    return this.accepted
  }

  advance(seconds: number, lastWindowMs = 0) {
    if (!this.playing || this.waiting) return
    let remaining = (seconds * this.song.bpm * this.speed) / 60
    if (!Number.isFinite(remaining) || remaining <= 0) return

    const end = this.end
    let wrapped = false
    // Consume the full elapsed time across notes and rests, stopping exactly
    // at the next unplayed note even if a frame spans several boundaries.
    while (remaining > 0 && !this.waiting) {
      const next = this.song.notes[this.index + 1]
      const boundary = Math.min(end, next?.startBeat ?? end)
      const distance = boundary - this.beat
      if (remaining + EPSILON < distance) {
        this.beat += remaining
        return
      }
      remaining -= distance
      this.beat = boundary
      this.accepted = false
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
        const extra = (this.tail ?? 0) + Math.max(0, remaining)
        const windowBeats = (lastWindowMs * this.song.bpm * this.speed) / 60000
        if (!last.isRest && last.durationBeat + extra <= windowBeats + EPSILON) {
          this.tail = extra
          return
        }
        this.tail = null
        this.pause()
        return
      }
    }
  }
}
