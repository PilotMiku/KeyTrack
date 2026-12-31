const barLimit = 256
const malformed = () => new Error('MIDI 文件损坏或数据不完整')
const tooLong = () => new Error('MIDI 最多支持 256 小节')

// Each chunk has its own bounds. A malformed length cannot consume the next track.
class Reader {
  private offset = 0
  constructor(private bytes: Uint8Array) {}

  get done() {
    return this.offset === this.bytes.length
  }

  number(size = 1) {
    if (this.offset + size > this.bytes.length) throw malformed()
    let value = 0
    for (let i = 0; i < size; i++) value = value * 256 + this.bytes[this.offset++]
    return value
  }

  variable() {
    let value = 0
    for (let i = 0; i < 4; i++) {
      const byte = this.number()
      value = value * 128 + (byte & 127)
      if (byte < 128) return value
    }
    throw malformed()
  }

  skip(size: number) {
    this.offset += size
    if (this.offset > this.bytes.length) throw malformed()
  }

  text(size: number) {
    const start = this.offset
    this.skip(size)
    return new TextDecoder().decode(this.bytes.subarray(start, start + Math.min(size, 192))).trim()
  }

  chunk(tag: string) {
    for (const char of tag) if (this.number() !== char.charCodeAt(0)) throw malformed()
    const size = this.number(4)
    const start = this.offset
    this.skip(size)
    return new Reader(this.bytes.subarray(start, this.offset))
  }
}

export type MidiMode = 'melody' | 'chords' | 'hands'
export type MidiSelection = { mode: MidiMode; track?: number; left?: number; right?: number }
type Track = {
  id: number
  name: string
  // (half-beat slot * 128 + pitch) -> release slot. Collapse repeated attacks
  // quantized to the same time, without retaining the raw file or its events.
  notes: Map<number, number>
  meanPitch: number
}
export type MidiFile = {
  tracks: Track[]
  tempo: number
  beats: number
  lastSlot: number
  preferred: MidiMode
}

export function parseMidi(bytes: Uint8Array): MidiFile {
  if (bytes.byteLength > 2 * 1024 * 1024) throw new Error('MIDI 文件不能超过 2 MB')
  const file = new Reader(bytes)
  const header = file.chunk('MThd')
  const format = header.number(2)
  const tracks = header.number(2)
  const ppq = header.number(2)
  if (format > 1) throw new Error('仅支持格式 0 或 1 的标准 MIDI 文件')
  if (!tracks || (format === 0 && tracks !== 1) || !ppq) throw malformed()
  if (ppq & 0x8000) throw new Error('暂不支持 SMPTE 时间码的 MIDI 文件')

  let meter = 0
  let tempo = 120
  let tempoTick = Infinity
  let lastTick = 0
  const playable: Track[] = []
  let preferred: MidiMode = 'melody'
  const slot = (tick: number) => Math.round((tick * 2) / ppq)
  for (let i = 0; i < tracks; i++) {
    const track = file.chunk('MTrk')
    const held = new Map<number, number>()
    const notes = new Map<number, number>()
    let name = ''
    let pitchSum = 0
    let tick = 0
    let running = 0
    function release(id: number) {
      const start = held.get(id)
      if (start === undefined) return
      held.delete(id)
      const pitch = id % 128
      const end = Math.max(start + 1, slot(tick))
      const idAtBeat = start * 128 + pitch
      const old = notes.get(idAtBeat)
      if (old === undefined) pitchSum += pitch
      if (old === undefined || end > old) notes.set(idAtBeat, end)
    }

    // Every event starts with a bounded delta, and every track must end with FF 2F 00.
    while (true) {
      tick += track.variable()
      if (tick > barLimit * 4 * ppq) throw tooLong()
      const byte = track.number()
      if (byte === 0xff) {
        running = 0
        const type = track.number()
        const size = track.variable()
        if (type > 127) throw malformed()
        if (type === 0x2f) {
          if (size || !track.done) throw malformed()
          break
        }
        if (type === 0x03 && !name) {
          name = track.text(size).replace(/\s+/g, ' ').slice(0, 48)
        } else if (type === 0x01 && i === 0 && tick === 0 && size < 32) {
          const value = track.text(size)
          if (value === 'KeyTrack chords') preferred = 'chords'
          if (value === 'KeyTrack hands') preferred = 'hands'
        } else if (type === 0x51) {
          if (size !== 3) throw malformed()
          const micros = track.number(3)
          if (!micros) throw malformed()
          if (tick < tempoTick) {
            tempoTick = tick
            tempo = Math.round(60_000_000 / micros)
          }
        } else if (type === 0x58) {
          if (size !== 4) throw malformed()
          const beats = track.number()
          if (track.number() !== 2 || beats < 2 || beats > 4 || (meter && meter !== beats))
            throw new Error('仅支持固定的 2/4、3/4 或 4/4 拍')
          meter = beats
          track.skip(2)
        } else track.skip(size)
        continue
      }
      if (byte === 0xf0 || byte === 0xf7) {
        running = 0
        track.skip(track.variable())
        continue
      }
      if (byte >= 0xf0) throw malformed()
      if (byte >= 128) running = byte
      if (!running) throw malformed()
      const kind = running >> 4
      const channel = running & 15
      const key = byte < 128 ? byte : track.number()
      const value = kind === 12 || kind === 13 ? 0 : track.number()
      if (key > 127 || value > 127) throw malformed()
      if (channel === 9 || (kind !== 8 && kind !== 9)) continue
      const id = channel * 128 + key
      release(id)
      if (kind === 9 && value > 0) held.set(id, slot(tick))
    }
    for (const id of held.keys()) release(id)
    if (notes.size) playable.push({ id: i, name, notes, meanPitch: pitchSum / notes.size })
    lastTick = Math.max(lastTick, tick)
  }
  if (!file.done) throw malformed()
  const beats = meter || 4
  if (lastTick > barLimit * beats * ppq) throw tooLong()
  if (!playable.length) throw new Error('未找到可弹奏的非打击乐音符')
  return { tracks: playable, tempo, beats, lastSlot: slot(lastTick), preferred }
}

export function initialSelection(file: MidiFile, mode = file.preferred): MidiSelection {
  if (mode !== 'hands') return { mode }
  const tracks = [...file.tracks].sort((a, b) => b.meanPitch - a.meanPitch)
  const namedLeft = tracks.find((t) => /左手|\b(left|lh)\b/i.test(t.name))
  const right =
    tracks.find((t) => t !== namedLeft && /右手|\b(right|rh)\b/i.test(t.name)) ??
    tracks.find((t) => t !== namedLeft)
  const left = namedLeft ?? tracks.reverse().find((t) => t !== right)
  return { mode, left: left?.id, right: right?.id }
}

type Tone = { pitch: number; end: number; hand: string }

// Keep selection separate from parsing. A file spanning more than three octaves
// can still be used if the player chooses a suitable subset of its tracks.
export function arrangeMidi(file: MidiFile, selection = initialSelection(file)) {
  const { mode, track, left, right } = selection
  if (mode === 'hands' && left !== undefined && left === right)
    throw new Error('左右手请选择不同音轨')
  const slots = new Map<number, Map<number, Tone>>()
  for (const { id, notes } of file.tracks) {
    const hand = mode !== 'hands' ? '' : id === left ? 'L' : id === right ? 'R' : ''
    if (mode === 'hands' ? !hand : track !== undefined && track !== id) continue
    for (const [key, end] of notes) {
      const start = Math.floor(key / 128)
      const pitch = key % 128
      let tones = slots.get(start)
      if (!tones) {
        tones = new Map()
        slots.set(start, tones)
      }
      const current = tones.get(pitch)
      if (current && current.end >= end) continue
      if (mode === 'melody') {
        const melody = tones.values().next().value
        if (melody && melody.pitch > pitch) continue
        if (melody) tones.clear()
      }
      tones.set(pitch, { pitch, end, hand })
      if (tones.size > 10) throw new Error('同拍超过 10 个音，请减少音轨或选择单声部')
    }
  }
  if (!slots.size) throw new Error('请至少选择一条有音符的音轨')
  const { beats, tempo, lastSlot } = file
  const notes = [...slots].sort(([a], [b]) => a - b)
  const pitches = notes.flatMap(([, tones]) => [...tones.keys()])
  const lower = Math.ceil((48 - Math.min(...pitches)) / 12)
  const upper = Math.floor((83 - Math.max(...pitches)) / 12)
  if (lower > upper) throw new Error('旋律音域过宽，无法整体移入 C3–B5')
  const octaves = Math.max(lower, Math.min(0, upper))
  const names = ['1', '♯1', '2', '♯2', '3', '4', '♯4', '5', '♯5', '6', '♯6', '7']
  const width = beats * 2
  const bars: string[] = []
  let tokens: string[] = []
  let cursor = 0
  function emit(until: number, symbol = '0') {
    if (until > barLimit * width) throw tooLong()
    while (cursor < until) {
      const length = Math.min(until - cursor, width - (cursor % width))
      tokens.push(length === 2 ? symbol : symbol + ':' + length / 2)
      cursor += length
      if (cursor % width === 0) {
        bars.push(tokens.join(' '))
        tokens = []
      }
    }
  }
  for (const [i, [start, group]] of notes.entries()) {
    const tones = [...group.values()].sort((a, b) => a.pitch - b.pitch)
    const labels = tones.map((tone) => {
      const pitch = tone.pitch + octaves * 12
      return tone.hand + names[pitch % 12] + (pitch < 60 ? '-' : pitch >= 72 ? '+' : '')
    })
    const symbol = labels.length > 1 ? '[' + labels.join(',') + ']' : labels[0]
    const end = Math.max(...tones.map((tone) => tone.end))
    emit(start)
    emit(Math.min(end, notes[i + 1]?.[0] ?? end), symbol)
  }
  emit(Math.ceil(Math.max(cursor, lastSlot) / width) * width)

  const bpm = Math.min(240, Math.max(30, tempo))
  let info = '已简化为单声部，同拍取最高音。'
  if (mode !== 'melody') {
    info = mode === 'hands' ? '左右手按音轨区分。' : 'C4 以下为左手，其余为右手。'
    info += '和弦共用时值，长音在下一组音起奏时截断。'
  }
  info += '按半拍量化并沿用首个速度。'
  if (octaves) info += '整体' + (octaves > 0 ? '升' : '降') + Math.abs(octaves) + '个八度。'
  if (tempo !== bpm) info += '速度已限制为 ' + bpm + ' BPM。'
  return { bpm, beats, bars, info }
}

export function readMidi(bytes: Uint8Array, selection?: MidiSelection) {
  return arrangeMidi(parseMidi(bytes), selection)
}
