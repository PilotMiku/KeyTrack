import { codeToMidi } from './music'

export type Source = 'keyboard' | 'pointer' | `midi:${string}`
export type NoteOff = { midi: number; source: Source }
export type NoteOn = NoteOff & { velocity: number }
export type ActiveNote = NoteOn & { startTime: number }

export interface InputAdapter {
  start(): void
  stop(): void
}

export interface InputSink {
  noteOn(event: ActiveNote): void
  noteOff(event: NoteOff): void
  pedal(source: Source, down: boolean): void
}

/** Keep physical presses separate from voices still ringing under the sustain pedal. */
export class InputBus {
  readonly activeNotes = new Map<number, ActiveNote>()
  private readonly held = new Map<number, Map<Source, ActiveNote>>()
  private readonly pedals = new Set<Source>()
  private readonly sink: InputSink

  constructor(sink: InputSink) {
    this.sink = sink
  }

  noteOn(event: NoteOn) {
    const { midi, source, velocity } = event
    if (!Number.isInteger(midi) || midi < 0 || midi > 127) return
    if (velocity === 0) return this.noteOff({ midi, source })
    if (!Number.isInteger(velocity) || velocity < 1 || velocity > 127) return
    // A device may retrigger a pitch before sending its release.
    if (this.held.get(midi)?.has(source)) this.noteOff({ midi, source })
    const note = { ...event, startTime: performance.now() }
    const owners = this.held.get(midi) ?? new Map<Source, ActiveNote>()
    owners.set(source, note)
    this.held.set(midi, owners)
    this.activeNotes.set(midi, note)
    this.sink.noteOn(note)
  }

  noteOff(event: NoteOff) {
    const { midi, source } = event
    const owners = this.held.get(midi)
    if (!owners?.delete(source)) return
    // Restore the most recent other input still holding this pitch, if any.
    if (owners.size) {
      for (const other of owners.values()) this.activeNotes.set(midi, other)
    } else {
      this.held.delete(midi)
      this.activeNotes.delete(midi)
    }
    this.sink.noteOff(event)
  }

  pedal(source: Source, down: boolean) {
    if (this.pedals.has(source) === down) return
    if (down) this.pedals.add(source)
    else this.pedals.delete(source)
    this.sink.pedal(source, down)
  }

  releaseSource(source: Source) {
    this.pedal(source, false)
    for (const midi of this.held.keys()) this.noteOff({ midi, source })
  }

  clear() {
    for (const source of this.pedals) this.pedal(source, false)
    for (const [midi, owners] of this.held) {
      for (const source of owners.keys()) this.noteOff({ midi, source })
    }
  }
}

export class KeyboardInputAdapter implements InputAdapter {
  velocity = 90
  onEscape?: () => void
  onScrollStep?: (direction: -1 | 1) => void
  private readonly bus: InputBus
  private readonly onSpace: () => void
  private readonly notesByCode = new Map<string, number>()
  private navigating = false

  constructor(bus: InputBus, onSpace: () => void) {
    this.bus = bus
    this.onSpace = onSpace
  }

  private keyDown = (event: KeyboardEvent) => {
    if (event.code === 'Tab') this.navigating = true
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey)
      return
    if (event.code === 'Escape' && !event.repeat) {
      this.onEscape?.()
      return
    }
    const target = event.target as HTMLElement | null
    if (target?.isContentEditable || target?.closest?.('input, select, textarea, [role="textbox"]'))
      return
    if (this.onScrollStep && (event.code === 'BracketLeft' || event.code === 'BracketRight')) {
      event.preventDefault()
      this.onScrollStep(event.code === 'BracketLeft' ? -1 : 1)
      return
    }
    const virtualPitch = target?.dataset?.pitch
    if (virtualPitch && (event.code === 'Enter' || (event.code === 'Space' && this.navigating))) {
      event.preventDefault()
      if (!event.repeat && !this.notesByCode.has(event.code)) {
        const midi = Number(virtualPitch)
        this.notesByCode.set(event.code, midi)
        this.bus.noteOn({ midi, source: 'keyboard', velocity: this.velocity })
      }
      return
    }
    if (event.code === 'Space') {
      // Space activates a tabbed-to control, but still toggles after a mouse click.
      if (this.navigating && target?.closest?.('button, [role="button"]')) return
      event.preventDefault()
      if (!event.repeat) this.onSpace()
      return
    }
    const midi = codeToMidi(event.code, event.shiftKey)
    if (midi === undefined) return
    event.preventDefault()
    if (event.repeat || this.notesByCode.has(event.code)) return
    this.navigating = false
    this.notesByCode.set(event.code, midi)
    this.bus.noteOn({ midi, source: 'keyboard', velocity: this.velocity })
  }

  private keyUp = (event: KeyboardEvent) => {
    // Focus or modifier keys may have changed since keydown.
    const midi = this.notesByCode.get(event.code)
    if (midi === undefined) return
    this.notesByCode.delete(event.code)
    this.bus.noteOff({ midi, source: 'keyboard' })
  }

  private pointerDown = () => {
    this.navigating = false
  }

  private blur = () => {
    this.notesByCode.clear()
    this.bus.clear()
  }

  start() {
    window.addEventListener('keydown', this.keyDown)
    window.addEventListener('keyup', this.keyUp)
    window.addEventListener('pointerdown', this.pointerDown, true)
    window.addEventListener('blur', this.blur)
  }

  stop() {
    window.removeEventListener('keydown', this.keyDown)
    window.removeEventListener('keyup', this.keyUp)
    window.removeEventListener('pointerdown', this.pointerDown, true)
    window.removeEventListener('blur', this.blur)
    this.notesByCode.clear()
    this.bus.releaseSource('keyboard')
  }
}

export type MidiStatus = {
  state: 'unsupported' | 'disconnected' | 'connecting' | 'connected' | 'denied' | 'error'
  names: string[]
}

function initialState(): MidiStatus['state'] {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function'
    ? 'disconnected'
    : 'unsupported'
}

export class MidiInputAdapter implements InputAdapter {
  status: MidiStatus = { state: initialState(), names: [] }
  private readonly bus: InputBus
  private readonly onStatus: (status: MidiStatus) => void
  private readonly ports = new Map<MIDIInput, (event: MIDIMessageEvent) => void>()
  private access?: MIDIAccess
  private generation = 0
  private transpose = 0

  constructor(bus: InputBus, onStatus: (status: MidiStatus) => void) {
    this.bus = bus
    this.onStatus = onStatus
  }

  private update(state: MidiStatus['state'], names: string[] = []) {
    this.status = { state, names }
    this.onStatus(this.status)
  }

  start() {
    this.onStatus(this.status)
  }

  /** Only invoke in response to the user's connect/refresh action. */
  async connect() {
    if (initialState() === 'unsupported') return this.update('unsupported')
    if (this.status.state === 'connecting') return
    const request = ++this.generation
    this.update('connecting')
    try {
      const access = await navigator.requestMIDIAccess()
      if (request !== this.generation) return
      this.access?.removeEventListener('statechange', this.syncPorts)
      this.access = access
      access.addEventListener('statechange', this.syncPorts)
      this.syncPorts()
    } catch (error) {
      if (request !== this.generation) return
      this.detach()
      const name = error instanceof Error ? error.name : ''
      if (name === 'SecurityError' || name === 'NotAllowedError') this.update('denied')
      else if (name === 'NotSupportedError') this.update('unsupported')
      else this.update('error')
    }
  }

  private syncPorts = () => {
    if (!this.access) return
    const inputs = Array.from(this.access.inputs.values()).filter((input) => input.state === 'connected')
    for (const port of this.ports.keys()) {
      if (!inputs.includes(port)) this.removePort(port)
    }
    for (const port of inputs) {
      if (this.ports.has(port)) continue
      const handle = (event: MIDIMessageEvent) => this.message(port.id, event.data)
      this.ports.set(port, handle)
      port.addEventListener('midimessage', handle)
    }
    this.update(
      inputs.length ? 'connected' : 'disconnected',
      inputs.map((p) => p.name || p.manufacturer || 'MIDI'),
    )
  }

  private message(portId: string, data: Uint8Array | null) {
    if (!data || data.length !== 3) return
    const [status, key, value] = data
    if (key > 127 || value > 127) return
    const kind = status & 0xf0
    const source: Source = `midi:${portId}:${status & 0x0f}`
    if (kind === 0xb0 && key === 64) {
      this.bus.pedal(source, value >= 64)
    } else if (kind === 0xb0 && (key === 120 || key === 123)) {
      this.bus.releaseSource(source)
    } else {
      const midi = key + this.transpose
      if (kind === 0x90 && value > 0) this.bus.noteOn({ midi, source, velocity: value })
      else if (kind === 0x80 || kind === 0x90) this.bus.noteOff({ midi, source })
    }
  }

  private releasePort(port: MIDIInput) {
    for (let channel = 0; channel < 16; channel++) {
      this.bus.releaseSource(`midi:${port.id}:${channel}`)
    }
  }

  setTranspose(semitones: number) {
    if (!Number.isFinite(semitones)) return
    const next = Math.max(-12, Math.min(12, Math.round(semitones)))
    if (next === this.transpose) return
    // An eventual note-off will use the new mapping, so release the old voices first.
    for (const port of this.ports.keys()) this.releasePort(port)
    this.transpose = next
  }

  private removePort(port: MIDIInput) {
    const handle = this.ports.get(port)
    if (!handle) return
    port.removeEventListener('midimessage', handle)
    this.ports.delete(port)
    this.releasePort(port)
    if (port.connection === 'open') void port.close().catch(() => {})
  }

  private detach() {
    this.access?.removeEventListener('statechange', this.syncPorts)
    this.access = undefined
    for (const port of this.ports.keys()) this.removePort(port)
  }

  stop() {
    this.generation++
    this.detach()
    this.status = { state: initialState(), names: [] }
  }
}
