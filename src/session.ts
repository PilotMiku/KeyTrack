import { PianoAudio } from './audio'
import { InputBus, KeyboardInputAdapter, MidiInputAdapter, type ActiveNote } from './input'
import { songs, type Song } from './music'
import { Timeline, type Mode, type MeasureLoop } from './timeline'
import { goodMs, RhythmJudge, type Feedback } from './judge'
import { notesBetween } from './roll'

export class PracticeSession {
  readonly audio = new PianoAudio()
  readonly bus = new InputBus({
    noteOn: (note) => this.startNote(note),
    noteOff: ({ midi, source }) => {
      this.audio.noteOff(midi, source)
      if (this.last?.midi === midi && this.last.source === source)
        this.lastDuration = (performance.now() - this.last.startTime) / 1000
      this.publish()
    },
    pedal: (source, down) => this.audio.pedal(down, source),
  })
  readonly keyboard = new KeyboardInputAdapter(this.bus, () => this.toggle())
  readonly midi = new MidiInputAdapter(this.bus, (status) => {
    if (status.state === 'connected') this.audio.bank.prepareMidi()
    this.publish()
  })
  line = new Timeline(songs[0])
  metronome = false
  volume = 0.75
  transpose = 0
  last?: ActiveNote
  lastDuration?: number
  wrong = false
  now = performance.now()
  falling = false
  readonly judge = new RhythmJudge()
  feedback?: Feedback & { time: number }
  countIn = 0
  runStart = 0
  get challenge() {
    return this.line.mode === 'rhythm'
  }
  get rollBeat() {
    return this.line.continuousBeat - this.countIn
  }
  get bpm() {
    return this.line.song.bpm * this.line.speed
  }

  private report(result: Feedback | null) {
    if (result) this.feedback = { ...result, time: this.now }
  }

  private resetRun() {
    this.countIn = this.challenge && !this.line.ended ? 2 : 0
    this.runStart = this.line.beat
    this.feedback = undefined
    this.judge.reset(this.runStart)
  }

  toggleRoll() {
    if (this.challenge) return this.setMode('demo')
    this.falling = !this.falling
    this.publish()
  }

  restart() {
    this.seek(this.line.start)
    if (!this.line.playing) this.toggle()
  }

  private demoPitch?: number
  private freeBeat = 0
  private frame = 0
  private listeners = new Set<() => void>()
  private painters = new Set<() => void>()
  onFrame = (paint: () => void) => {
    this.painters.add(paint)
    return () => {
      this.painters.delete(paint)
    }
  }
  private revision = 0
  snapshot = () => this.revision
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  publish = () => {
    this.revision++
    this.listeners.forEach((listener) => listener())
    this.schedule()
  }

  private schedule() {
    if (!this.frame && this.running) this.frame = requestAnimationFrame(this.tick)
  }

  get note() {
    return this.line.song.notes[this.line.index]
  }
  get target() {
    return this.line.mode !== 'free' && !this.line.ended ? this.note : undefined
  }
  get beatsPerBar() {
    return this.line.song.timeSignature[0]
  }
  get secondsPerBeat() {
    return 60 / (this.line.song.bpm * this.line.speed)
  }
  get measure() {
    return Math.min(this.line.totalMeasures, Math.floor(this.line.beat / this.beatsPerBar) + 1)
  }
  get lastSeconds() {
    return this.lastDuration ?? (this.last ? Math.max(0, this.now - this.last.startTime) / 1000 : 0)
  }
  get pulse() {
    return this.line.mode === 'free' ? this.freeBeat : this.line.beat - this.countIn
  }
  private get running() {
    return (
      (this.line.playing && !this.line.waiting) ||
      this.bus.activeNotes.size > 0 ||
      (this.metronome && this.line.mode === 'free')
    )
  }

  mount = () => {
    void this.audio.preload().then(this.publish)
    this.keyboard.start()
    this.midi.start()
    const hide = () => {
      if (!document.hidden) return
      this.bus.clear()
      if (this.line.mode === 'free') this.metronome = false
      this.pause()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      this.keyboard.stop()
      this.midi.stop()
      this.audio.dispose()
      cancelAnimationFrame(this.frame)
      this.frame = 0
    }
  }

  private startNote(note: ActiveNote) {
    this.audio.noteOn(note.midi, note.velocity, note.source)
    this.advanceTo(note.startTime)
    this.last = note
    this.lastDuration = undefined
    if (this.line.waiting) this.wrong = !this.line.hit(note.midi)
    if (this.challenge && this.line.playing) {
      const beat = this.rollBeat
      this.report(
        this.judge.press(
          note,
          beat,
          this.bpm,
          notesBetween(this.line, beat - 1, beat + 1),
          this.line.strict,
        ),
      )
    }
    this.publish()
  }

  private syncDemo() {
    if (this.demoPitch !== undefined) this.audio.noteOff(this.demoPitch, 'demo')
    this.demoPitch = undefined
    if (this.line.mode === 'demo' && this.line.playing && !this.note.isRest) {
      this.demoPitch = this.note.pitch
      // Shape the phrase without changing the timing used by the score.
      const beat = this.note.startBeat % this.beatsPerBar
      const velocity = beat === 0 ? 90 : beat % 1 ? 67 : this.note.durationBeat >= 2 ? 84 : 77
      this.audio.noteOn(this.note.pitch, velocity, 'demo')
    }
  }

  private advanceTo(time: number) {
    const dt = Math.max(0, time - this.now) / 1000
    this.now = Math.max(this.now, time)
    const line = this.line
    const previous = this.pulse
    const index = line.index
    const playing = line.playing
    const feedback = this.feedback
    const count = Math.ceil(this.countIn)
    if (this.feedback && this.now - this.feedback.time >= 560) this.feedback = undefined
    if (line.mode === 'free' && this.metronome) this.freeBeat += dt / this.secondsPerBeat
    const before = this.rollBeat
    const prep = line.playing ? Math.min(this.countIn, dt / this.secondsPerBeat) : 0
    this.countIn -= prep
    line.advance(Math.max(0, dt - prep * this.secondsPerBeat), this.challenge ? goodMs : 0)
    if (this.challenge && (this.rollBeat > before || (playing && line.ended))) {
      const notes = notesBetween(line, before - 1, this.rollBeat + 1)
      this.report(this.judge.tick(this.rollBeat, this.bpm, notes, line.ended))
    }
    const changed = line.index !== index || line.playing !== playing || this.pulse < previous
    if (changed) {
      this.wrong = false
      this.syncDemo()
    }
    const newBeat = Math.floor(previous) !== Math.floor(this.pulse)
    if (this.metronome && !line.ended && newBeat) this.clickBeat()
    return (
      changed ||
      newBeat ||
      count !== Math.ceil(this.countIn) ||
      this.feedback !== feedback ||
      (this.metronome && previous % 1 < 0.2 && this.pulse % 1 >= 0.2)
    )
  }

  private tick = (time: number) => {
    this.frame = 0
    if (this.advanceTo(time)) this.publish()
    else {
      this.painters.forEach((paint) => paint())
      this.schedule()
    }
  }

  private clickBeat() {
    this.audio.click(Math.floor(this.pulse) % this.beatsPerBar === 0)
  }

  toggle() {
    if (this.line.mode === 'free') return
    if (this.line.playing) return this.pause()
    this.audio.unlock()
    this.now = performance.now()
    if (this.line.ended) {
      this.line.seek(this.line.start)
      this.resetRun()
    }
    this.line.play()
    this.syncDemo()
    if (this.metronome && this.pulse % 1 === 0) this.clickBeat()
    this.publish()
  }

  pause() {
    this.line.pause()
    this.feedback = undefined
    this.wrong = false
    this.syncDemo()
    this.publish()
  }

  setMode(mode: Mode) {
    if (this.line.mode === mode) return
    this.now = performance.now()
    this.freeBeat = 0
    this.line.setMode(mode)
    this.falling = this.challenge
    this.resetRun()
    this.pause()
    if (mode === 'wait') this.toggle()
    if (mode === 'free' && this.metronome) this.clickBeat()
  }

  selectSong(song: Song) {
    const next = new Timeline(song)
    next.strict = this.line.strict
    next.speed = this.line.speed
    next.mode = this.line.mode
    this.line = next
    this.resetRun()
    this.pause()
    if (next.mode === 'wait') this.toggle()
  }

  seek(beat: number) {
    const loop = this.line.loop
    if (loop && (beat < (loop[0] - 1) * this.beatsPerBar || beat >= loop[1] * this.beatsPerBar))
      this.line.setLoop(null)
    this.line.seek(beat)
    if (this.challenge && !this.line.ended) this.line.seek(this.note.startBeat)
    this.resetRun()
    this.now = performance.now()
    this.wrong = false
    this.syncDemo()
    this.publish()
  }

  setLoop(range: MeasureLoop | null) {
    this.line.setLoop(range)
    if (range || this.challenge) this.seek(this.line.beat)
    else this.publish()
  }

  setSpeed(speed: number) {
    this.advanceTo(performance.now())
    this.line.speed = speed
    this.publish()
  }

  toggleMetronome() {
    this.metronome = !this.metronome
    this.audio.unlock()
    if (this.line.mode === 'free') {
      this.freeBeat = 0
      this.now = performance.now()
      if (this.metronome) this.clickBeat()
    }
    this.publish()
  }

  setVolume(volume: number) {
    this.volume = volume
    this.audio.setVolume(volume)
    this.publish()
  }

  setTranspose(value: number) {
    this.transpose = value
    this.midi.setTranspose(value)
    this.publish()
  }
}
