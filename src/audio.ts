import { SampleBank, layerFor, rootFor, type Sample } from './samples'

interface Voice {
  source: string
  held: boolean
  midi: number
  velocity: number
  started: number
  damp: GainNode
  strings: AudioScheduledSourceNode[]
  sampled: boolean
}

// A short stereo room response. The dry hammer transient always bypasses it.
function room(ctx: AudioContext, input: AudioNode, output: AudioNode) {
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const channel = impulse.getChannelData(c)
    let tail = 0
    for (let i = 0; i < channel.length; i++) {
      const t = i / ctx.sampleRate
      if (t < 0.018) continue
      tail = 0.68 * tail + 0.32 * (Math.random() * 2 - 1)
      channel[i] = tail * Math.exp(-4.9 * t)
    }
    for (const t of [0.019, 0.028, 0.043, 0.059])
      channel[Math.floor(ctx.sampleRate * (t + c * 0.002))] = 0.72
  }
  const reverb = ctx.createConvolver()
  reverb.buffer = impulse
  const wet = ctx.createGain()
  input.connect(reverb).connect(wet).connect(output)
  return wet
}

export class PianoAudio {
  private context?: AudioContext
  private master?: GainNode
  private instrument?: GainNode
  private wet?: GainNode
  private volume = 0.75
  ambience = 0.18
  private voices = new Set<Voice>()
  private pedals = new Set<string>()
  readonly bank = new SampleBank()
  private pedalVariant = 1
  private pedalNoise = new Map<string, GainNode>()
  status: 'loading' | 'ready' | 'fallback' = 'loading'

  async preload() {
    this.status = (await this.bank.preload()) ? 'ready' : 'fallback'
    if (this.status === 'ready') {
      const release = Array.from({ length: 25 }, (_, i) => 'rel' + (i + 34))
      void this.bank.warm([
        'pedalD1',
        'pedalU1',
        'pedalD2',
        'pedalU2',
        ...release,
        ...[54, 57, 60, 63, 66, 69, 72, 75].map((root) => 'harmL' + root),
      ])
    }
  }

  unlock(): void {
    if (typeof AudioContext === 'undefined') return
    try {
      if (!this.context || this.context.state === 'closed') {
        const ctx = (this.context = new AudioContext({ latencyHint: 'interactive' }))
        this.master = ctx.createGain()
        this.master.gain.value = this.volume
        this.master.connect(ctx.destination)
        this.instrument = ctx.createGain()
        this.instrument.connect(this.master)
        this.wet = room(ctx, this.instrument, this.master)
        this.wet.gain.value = this.ambience
      }
      if (this.context.state !== 'running') void this.context.resume().catch(() => {})
    } catch {
      void this.context?.close().catch(() => {})
      this.context = undefined
      this.master = undefined
      this.instrument = undefined
    }
  }

  setVolume(value: number) {
    this.volume = Math.max(0, Math.min(1, value))
    if (this.context) this.master?.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.01)
  }

  setAmbience(value: number) {
    this.ambience = Math.min(0.5, Math.max(0, value))
    if (this.context) this.wet?.gain.setTargetAtTime(this.ambience, this.context.currentTime, 0.03)
  }

  private sample(sample: Sample, output: AudioNode, gain: number, rate = 1) {
    const ctx = this.context!
    const player = ctx.createBufferSource()
    player.buffer = sample.buffer
    player.playbackRate.value = rate
    const level = ctx.createGain()
    const t = ctx.currentTime
    level.gain.setValueAtTime(0, t)
    level.gain.linearRampToValueAtTime(gain, t + 0.0015)
    player.connect(level).connect(output)
    player.start(t, sample.start)
    return player
  }

  noteOn(midi: number, velocity: number, source: string): void {
    if (velocity <= 0) return this.noteOff(midi, source)
    this.unlock()
    const ctx = this.context
    if (!ctx || !this.instrument) return
    for (const old of this.voices) {
      if (old.source === source && old.midi === midi) {
        // Re-striking a resonating string damps its old vibration only partially.
        this.release(old, this.pedals.has(source) ? 0.19 : 0.027)
      }
    }
    if (this.voices.size >= 48) {
      const oldest = [...this.voices].find((v) => !v.held) ?? this.voices.values().next().value
      if (oldest) this.release(oldest, 0.01)
    }
    const damp = ctx.createGain()
    damp.connect(this.instrument)
    const recording = this.bank.strike(midi, velocity)
    const voice: Voice = {
      source,
      midi,
      velocity,
      held: true,
      damp,
      strings: [],
      started: ctx.currentTime,
      sampled: !!recording,
    }
    if (recording) {
      if (this.status === 'fallback') this.status = 'ready'
      const force = Math.min(1, velocity / 127)
      const target = 0.106 * force ** 1.32 * 2 ** ((60 - midi) / 75)
      const gain = Math.min(2, target / Math.max(0.001, recording.rms))
      const rate = 2 ** ((midi - recording.root) / 12)
      // Match the attack colour even when we must borrow a nearby velocity.
      const shade = ctx.createBiquadFilter()
      shade.type = 'highshelf'
      shade.frequency.value = 2300
      shade.gain.value = Math.max(-12, Math.min(5, (layerFor(velocity) - recording.layer) * 1.25))
      shade.connect(damp)
      voice.strings.push(this.sample(recording, shade, gain, rate))
      if (this.pedals.has(source) && midi <= 88) {
        const root = Math.min(87, rootFor(midi))
        const resonance = this.bank.get('harmL' + root)
        if (resonance)
          voice.strings.push(this.sample(resonance, damp, 0.75 * force, 2 ** ((midi - root) / 12)))
      }
    } else {
      this.fallback(voice, ctx)
    }
    this.voices.add(voice)
    voice.strings[0].onended = () => this.voices.delete(voice)
  }

  private fallback(voice: Voice, ctx: AudioContext) {
    const f = 440 * 2 ** ((voice.midi - 69) / 12)
    const t = ctx.currentTime
    const force = voice.velocity / 127
    for (const [ratio, weight] of [
      [1, 1],
      [1.001, 0.3],
      [2, 0.38],
      [3, 0.18],
      [4, 0.09],
      [5, 0.06],
    ]) {
      if (f * ratio >= ctx.sampleRate / 2) continue
      const string = ctx.createOscillator()
      string.frequency.value = f * ratio
      const level = ctx.createGain()
      level.gain.setValueAtTime(0, t)
      level.gain.linearRampToValueAtTime(0.115 * weight * force, t + 0.006)
      level.gain.exponentialRampToValueAtTime(0.038 * weight * force, t + 0.28 / ratio)
      level.gain.exponentialRampToValueAtTime(0.00001, t + 14 / ratio)
      string.connect(level).connect(voice.damp)
      string.start(t)
      string.stop(t + 14 / ratio)
      voice.strings.push(string)
    }
  }

  noteOff(midi: number, source: string) {
    const ctx = this.context
    if (!ctx || !this.instrument) return
    for (const voice of this.voices) {
      if (!voice.held || voice.source !== source || voice.midi !== midi) continue
      voice.held = false
      if (voice.sampled && midi >= 21 && midi <= 108) {
        const hammer = this.bank.get('rel' + (midi - 20))
        if (hammer) this.sample(hammer, this.instrument, 0.018 * (voice.velocity / 100) ** 0.7)
      }
      if (!this.pedals.has(source)) this.release(voice)
    }
  }

  pedal(down: boolean, source: string) {
    if (this.pedals.has(source) === down) return
    if (down) this.pedals.add(source)
    else {
      this.pedals.delete(source)
      for (const voice of this.voices) if (voice.source === source && !voice.held) this.release(voice)
    }
    const noise = this.bank.get('pedal' + (down ? 'D' : 'U') + this.pedalVariant)
    if (this.context && this.instrument) {
      const t = this.context.currentTime
      // The down-pedal recording includes >6 seconds of undamped resonance.
      // Fade that bed when the physical dampers return, also on a quick tap.
      this.pedalNoise.get(source)?.gain.setTargetAtTime(0, t, 0.038)
      this.pedalNoise.delete(source)
      if (noise) {
        const gate = this.context.createGain()
        gate.connect(this.instrument)
        this.sample(noise, gate, 0.13)
        if (down) this.pedalNoise.set(source, gate)
      }
    }
    if (!down) this.pedalVariant = 3 - this.pedalVariant
  }

  private release(voice: Voice, timeConstant?: number) {
    if (!this.context || !this.voices.delete(voice)) return
    const t = this.context.currentTime
    const tau = timeConstant ?? (voice.midi >= 90 ? 0.38 : 0.058 * 2 ** ((60 - voice.midi) / 47))
    const start = timeConstant ? t : Math.max(t, voice.started + 0.035)
    voice.damp.gain.setTargetAtTime(0, start, tau)
    for (const string of voice.strings) string.stop(start + 7 * tau)
  }
  click(accent: boolean): void {
    this.unlock()
    const ctx = this.context
    if (!ctx || !this.master) return
    const t = ctx.currentTime
    const tick = ctx.createOscillator()
    const level = ctx.createGain()
    tick.frequency.value = accent ? 1450 : 960
    level.gain.setValueAtTime(accent ? 0.18 : 0.1, t)
    level.gain.exponentialRampToValueAtTime(0.0001, t + 0.055)
    tick.connect(level).connect(this.master)
    tick.start(t)
    tick.stop(t + 0.056)
  }

  stopAll(): void {
    this.pedals.clear()
    if (this.context)
      for (const gate of this.pedalNoise.values())
        gate.gain.setTargetAtTime(0, this.context.currentTime, 0.008)
    this.pedalNoise.clear()
    for (const voice of this.voices) this.release(voice, 0.008)
  }

  dispose() {
    this.stopAll()
    this.bank.clear()
    void this.context?.close().catch(() => {})
    this.context = undefined
    this.master = undefined
    this.instrument = undefined
    this.wet = undefined
  }
}
