import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defineSong, handsOf, pitchesOf, songs, type Song } from '../src/music'
import { MIDI_PPQ, encodeMidi, midiFileName } from '../src/midi-export'
import { parseMidi, readMidi } from '../src/midi-file'

type Event = { tick: number; status: number; data: number[] }

// Minimal reader for the subset of SMF that encodeMidi writes: explicit status bytes only.
function parse(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (at: number) => String.fromCharCode(...bytes.slice(at, at + 4))
  assert.equal(tag(0), 'MThd')
  assert.equal(view.getUint32(4), 6)
  const format = view.getUint16(8)
  const tracks = view.getUint16(10)
  const division = view.getUint16(12)
  assert.equal(tag(14), 'MTrk')
  assert.equal(view.getUint32(18), bytes.length - 22)
  const events: Event[] = []
  let at = 22
  let tick = 0
  const variable = () => {
    let value = 0
    for (;;) {
      const byte = bytes[at++]
      value = value * 128 + (byte & 127)
      if (byte < 128) return value
    }
  }
  while (at < bytes.length) {
    tick += variable()
    const status = bytes[at++]
    if (status === 0xff) {
      const type = bytes[at++]
      const size = variable()
      events.push({ tick, status: 0xff00 | type, data: [...bytes.slice(at, at + size)] })
      at += size
    } else if (status === 0xc0) events.push({ tick, status, data: [bytes[at++]] })
    else if (status === 0x90 || status === 0x80) {
      events.push({ tick, status, data: [bytes[at], bytes[at + 1]] })
      at += 2
    } else throw new Error('Unexpected status byte ' + status)
  }
  return { format, tracks, division, events }
}

const shape = (song: Song) =>
  song.notes.filter((note) => !note.isRest).map((n) => [
    pitchesOf(n), handsOf(n), n.startBeat, n.durationBeat,
  ])
const beats = (song: Song) => song.notes.reduce((sum, note) => sum + note.durationBeat, 0)

test('encodes a format 0 file with title, tempo, meter and piano program', () => {
  const song = defineSong('测试', 90, [4, 4], ['1 2 3 4', '5:2 0:2'])
  const { format, tracks, division, events } = parse(encodeMidi(song))
  assert.equal(format, 0)
  assert.equal(tracks, 1)
  assert.equal(division, MIDI_PPQ)
  assert.equal(division, 480)
  assert.deepEqual(events[0], { tick: 0, status: 0xff03, data: [...new TextEncoder().encode('测试')] })
  assert.deepEqual(events[1], { tick: 0, status: 0xff51, data: [0x0a, 0x2c, 0x2b] }) // 666667 µs
  assert.deepEqual(events[2], { tick: 0, status: 0xff58, data: [4, 2, 24, 8] })
  assert.deepEqual(events[3], { tick: 0, status: 0xc0, data: [0] })
  assert.deepEqual(events.at(-1), { tick: 8 * 480, status: 0xff2f, data: [] })
})

test('note on and off events follow beat positions and rests become gaps', () => {
  const song = defineSong('节奏', 80, [4, 4], ['1:1.5 2:0.5 3 0', '5:0.5 0:0.5 6:0.5 7:0.5 1+:2'])
  const notes = parse(encodeMidi(song)).events.filter((e) => e.status === 0x90 || e.status === 0x80)
  const expected = song.notes
    .filter((note) => !note.isRest)
    .flatMap((note) => [
      { tick: note.startBeat * 480, status: 0x90, data: [note.pitch, 92] },
      { tick: (note.startBeat + note.durationBeat) * 480, status: 0x80, data: [note.pitch, 0] },
    ])
  assert.deepEqual(notes, expected)
})

test('format 0 chords attack and release together and keep all pitches on re-import', () => {
  const song = defineSong('和弦', 80, [4, 4], ['0 [1,3,5]:2 0'])
  const bytes = encodeMidi(song)
  const { events, format } = parse(bytes)
  assert.equal(format, 0)
  for (const [status, tick] of [[0x90, 480], [0x80, 1440]]) {
    const group = events.filter((e) => e.status === status)
    assert.deepEqual(group.map((e) => e.data[0]), [60, 64, 67])
    assert.ok(group.every((e) => e.tick === tick))
  }
  assert.deepEqual(readMidi(bytes).bars, ['0 [1,3,5]:2 0'])
})

test('format 1 splits hands without changing rests, pitch order or crossed assignments', () => {
  const bars = ['0 [R1-,L3,R5]:2 L1+', 'R5:0.5 0:3.5']
  const bytes = encodeMidi(defineSong('分手', 88, [4, 4], bars))
  assert.equal(bytes[9], 1)
  assert.equal(bytes[11], 3)
  const file = parseMidi(bytes)
  assert.deepEqual(file.tracks.map((track) => track.name), ['Right Hand', 'Left Hand'])
  assert.deepEqual(readMidi(bytes).bars, bars)
  assert.deepEqual(readMidi(bytes, { mode: 'hands', left: 2 }).bars, ['0 L3:2 L1+', '0:4'])
})

test('every library score survives export and re-import through readMidi', () => {
  for (const song of songs) {
    const back = readMidi(encodeMidi(song))
    assert.equal(back.bpm, song.bpm, song.title)
    assert.equal(back.beats, song.timeSignature[0], song.title)
    assert.doesNotMatch(back.info, /八度/, song.title)
    const again = defineSong(song.title, back.bpm, [back.beats, 4], back.bars)
    assert.deepEqual(shape(again), shape(song), song.title)
    assert.equal(beats(again), beats(song), song.title)
  }
})

test('download names drop path and wildcard characters', () => {
  assert.equal(midiFileName({ title: '春日小径' }), '春日小径.mid')
  assert.equal(midiFileName({ title: 'A/B:C*D?' }), 'A_B_C_D_.mid')
})
