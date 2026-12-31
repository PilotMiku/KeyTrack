import { PianoAudio } from './audio'
import { InputBus, KeyboardInputAdapter, MidiInputAdapter, type ActiveNote } from './input'
import { pitchesOf, songs, type Song } from './music'
import { personalSongs } from './personal'
import {
  availableParts,
  loadPreferences,
  partScore,
  PracticeLog,
  sameScore,
  savePreferences,
  type Attempt,
  type Part,
} from './practice-data'
import { Timeline, type Mode, type MeasureLoop } from './timeline'
import { goodMs, nearestPitch, RhythmJudge, type Feedback } from './judge'
import { notesBetween, scrollSpeedRange } from './roll'

const feedbackDuration = 560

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
  score = songs[0]
  parts: Part[] = ['both']
  part: Part = 'both'
  line = new Timeline(this.score)
  view = '双视图'
  labels = true
  unmutedVolume = 0.75
  readonly log = new PracticeLog()
  saved = true
  openReview = () => {}
  get hasMistakes() {
    return !!this.log.active?.trouble.length
  }
  metronome = false
  volume = 0.75
  transpose = 0
  last?: ActiveNote
  lastDuration?: number
  wrong = false
  now = performance.now()
  falling = false
  scrollSpeed = 1
  edgeEffects = true
  readonly judge = new RhythmJudge(
    (feedback) => {
      const a = this.attempt()
      if (feedback.kind === 'miss') this.problem(a, feedback.startBeat, feedback.midi)
      else a.correct++
    },
    (beat, expected, actual) => this.problem(this.attempt(), beat, expected, actual),
  )
  feedback?: Feedback & { time: number }
  countIn = 0
  runStart = 0
  constructor() {
    const p = loadPreferences()
    const song =
      songs.find((v) => sameScore(v, p)) ?? (p.title && personalSongs().find((v) => sameScore(v, p)))
    if (song) {
      this.loadSong(song, p.part, p.mode)
      this.falling = p.mode !== 'free' && p.falling
      if (p.loop && p.loop[1] <= this.line.totalMeasures) this.line.setLoop(p.loop)
      if (p.beat < this.line.totalBeats) this.line.seek(p.beat)
      if (this.challenge || p.mode === 'wait') this.line.seek(this.note.startBeat)
    }
    this.line.speed = p.speed
    this.line.strict = p.strict
    this.metronome = p.metronome && this.line.mode !== 'free'
    this.keyboard.velocity = p.velocity
    this.volume = p.volume
    this.unmutedVolume = p.unmutedVolume
    this.audio.setVolume(this.volume)
    this.audio.setAmbience(p.ambience)
    this.midi.setTranspose(p.transpose)
    this.transpose = p.transpose
    this.labels = p.labels
    this.scrollSpeed = p.scrollSpeed
    this.edgeEffects = p.edgeEffects
    this.view = p.view
    this.resetRun()
  }

  private attempt() {
    const a: Attempt = this.log.active ?? {
      title: this.score.title,
      importId: this.score.importId,
      part: this.part,
      mode: this.challenge ? 'rhythm' : 'wait',
      time: Date.now(),
      speed: this.line.speed,
      loop: this.line.loop,
      complete: false,
      correct: 0,
      wrong: 0,
      miss: 0,
      score: 0,
      maxCombo: 0,
      trouble: [],
    }
    this.log.update(a)
    return a
  }

  private problem(a: Attempt, start: number, expected: number, actual?: number) {
    const { loop, start: first, end } = this.line
    const position = loop ? first + ((start - first) % (end - first)) : start
    const bar = Math.floor(position / this.beatsPerBar) + 1
    const last = { bar, beat: (position % this.beatsPerBar) + 1, expected, actual }
    let row = a.trouble.find((entry) => entry.bar === bar)
    if (!row) {
      row = { ...last, wrong: 0, miss: 0 }
      a.trouble.push(row)
    }
    Object.assign(row, last)
    const field = actual === undefined ? 'miss' : 'wrong'
    a[field]++
    row[field]++
  }

  private syncStats() {
    const a = this.log.active
    if (!a) return
    a.score = this.judge.stats.score
    a.maxCombo = this.judge.stats.maxCombo
    if (this.line.ended && this.runStart === 0 && !this.line.loop && !a.complete) {
      a.complete = true
      this.log.update(a)
      this.log.save()
    }
  }

  private persist = () => {
    const { line } = this
    const prefs = savePreferences({
      title: this.score.title,
      importId: this.score.importId,
      part: this.part,
      mode: line.mode,
      falling: this.falling,
      scrollSpeed: this.scrollSpeed,
      edgeEffects: this.edgeEffects,
      beat: line.ended ? line.start : line.beat,
      loop: line.loop,
      speed: line.speed,
      volume: this.volume,
      unmutedVolume: this.unmutedVolume,
      ambience: this.audio.ambience,
      velocity: this.keyboard.velocity,
      strict: line.strict,
      transpose: this.transpose,
      labels: this.labels,
      view: this.view,
      metronome: this.metronome,
    })
    this.saved = this.log.save() && prefs
  }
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
    this.log.active = undefined
    this.wrong = false
    this.countIn = this.challenge && !this.line.ended ? 2 : 0
    this.runStart = this.line.beat
    this.feedback = undefined
    this.judge.reset(this.runStart)
  }

  toggleRoll() {
    this.falling = !this.falling
    this.publish()
  }

  restart() {
    this.seek(this.line.start)
    if (!this.line.playing) this.toggle()
  }

  private demoPitches: number[] = []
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
    if (this.keyboard.velocity !== 90) this.audio.bank.prepareTouch(this.keyboard.velocity)
    // Coalesce notifications. Never serialize the history on each piano attack.
    let timer = 0
    const stopSaving = this.subscribe(() => {
      if (!timer)
        timer = window.setTimeout(() => {
          timer = 0
          this.persist()
        }, 800)
    })
    window.addEventListener('pagehide', this.persist)
    this.keyboard.start()
    this.midi.start()
    const hide = () => {
      if (!document.hidden) return
      this.bus.clear()
      if (this.line.mode === 'free') this.metronome = false
      this.pause()
      this.persist()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      stopSaving()
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', this.persist)
      this.persist()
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
    if (this.line.waiting) {
      const remaining = pitchesOf(this.note).filter((midi) => !this.line.hasHit(midi))
      this.wrong = !this.line.hit(note.midi)
      if (this.wrong)
        this.problem(this.attempt(), this.note.startBeat, nearestPitch(remaining, note.midi), note.midi)
      else if (remaining.some((midi) => this.line.hasHit(midi))) this.attempt().correct++
    }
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
      this.syncStats()
    }
    this.publish()
  }

  private syncDemo() {
    for (const pitch of this.demoPitches) this.audio.noteOff(pitch, 'demo')
    this.demoPitches = []
    if (this.line.mode === 'demo' && this.line.playing && !this.note.isRest) {
      this.demoPitches = pitchesOf(this.note)
      // Shape the phrase without changing the timing used by the score.
      const beat = this.note.startBeat % this.beatsPerBar
      const velocity = beat === 0 ? 90 : beat % 1 ? 67 : this.note.durationBeat >= 2 ? 84 : 77
      const level = Math.round(velocity / this.demoPitches.length ** 0.3)
      for (const pitch of this.demoPitches) this.audio.noteOn(pitch, level, 'demo')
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
    if (this.feedback && this.now - this.feedback.time >= feedbackDuration) this.feedback = undefined
    if (line.mode === 'free' && this.metronome) this.freeBeat += dt / this.secondsPerBeat
    const before = this.rollBeat
    const prep = line.playing ? Math.min(this.countIn, dt / this.secondsPerBeat) : 0
    this.countIn -= prep
    line.advance(Math.max(0, dt - prep * this.secondsPerBeat), this.challenge ? goodMs : 0)
    if (this.challenge && (this.rollBeat > before || (playing && line.ended))) {
      const notes = notesBetween(line, before - 1, this.rollBeat + 1)
      this.report(this.judge.tick(this.rollBeat, this.bpm, notes, line.ended))
    }
    if (playing) this.syncStats()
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

  private loadSong(song: Song, part: Part, mode: Mode) {
    this.score = song
    this.parts = availableParts(song)
    this.part = this.parts.includes(part) ? part : 'both'
    const next = new Timeline(partScore(song, this.part))
    next.strict = this.line.strict
    next.speed = this.line.speed
    next.mode = mode
    this.line = next
  }

  selectSong(song: Song) {
    this.loadSong(song, 'both', this.line.mode)
    this.resetRun()
    this.pause()
    if (this.line.mode === 'wait') this.toggle()
  }

  setPart(part: Part) {
    if (part === this.part || !this.parts.includes(part)) return
    const { loop, mode } = this.line
    this.loadSong(this.score, part, mode)
    this.line.setLoop(loop)
    this.resetRun()
    this.pause()
    if (mode === 'wait') this.toggle()
  }

  repeat(song: Song, attempt: Attempt, bar?: number) {
    this.loadSong(song, attempt.part, attempt.mode)
    this.falling = this.challenge
    this.line.speed = attempt.speed
    this.line.setLoop(bar ? [bar, bar] : null)
    this.resetRun()
    this.toggle()
  }

  seek(beat: number) {
    const loop = this.line.loop
    if (loop && (beat < (loop[0] - 1) * this.beatsPerBar || beat >= loop[1] * this.beatsPerBar))
      this.line.setLoop(null)
    // A manual jump cannot complete a challenge with zero judged notes.
    if (this.challenge && beat >= this.line.totalBeats)
      beat = [...this.line.song.notes].reverse().find((n) => !n.isRest)!.startBeat
    this.line.seek(beat)
    if ((this.challenge || this.line.mode === 'wait') && !this.line.ended)
      this.line.seek(this.note.startBeat)
    this.resetRun()
    this.now = performance.now()
    this.syncDemo()
    this.publish()
  }

  setLoop(range: MeasureLoop | null) {
    this.line.setLoop(range)
    if (range || this.challenge || this.line.mode === 'wait') this.seek(this.line.beat)
    else this.publish()
  }

  setSpeed(speed: number) {
    this.advanceTo(performance.now())
    if (this.challenge) this.judge.changeTempo(this.rollBeat, this.bpm)
    this.line.speed = speed
    this.publish()
  }

  setScrollSpeed(value: number) {
    const { min, max } = scrollSpeedRange
    const speed = Math.min(max, Math.max(min, Math.round(value * 10) / 10))
    if (!Number.isFinite(speed) || speed === this.scrollSpeed) return
    this.scrollSpeed = speed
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
    if (volume > 0) this.unmutedVolume = volume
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
