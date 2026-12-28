import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readMidi } from '../src/midi-file'

// Tiny synthetic events only. One quarter note is 96 ticks.
const end = [0, 0xff, 0x2f, 0]
const meter = (n: number, exponent = 2) => [0, 0xff, 0x58, 4, n, exponent, 24, 8]
const tempo = (us: number) => [0, 0xff, 0x51, 3, us >> 16, (us >> 8) & 255, us & 255]
const note = (pitch: number) => [0, 0x90, pitch, 80, 96, 0x80, pitch, 0]
function delta(ticks: number) {
  const bytes = [ticks & 127]
  while ((ticks >>= 7)) bytes.unshift(128 | (ticks & 127))
  return bytes
}
function file(...tracks: number[][]) {
  const bytes = [77, 84, 104, 100, 0, 0, 0, 6, 0, Number(tracks.length > 1), 0, tracks.length, 0, 96]
  for (const track of tracks) {
    const size = track.length + end.length
    bytes.push(77, 84, 114, 107, 0, 0, size >> 8, size & 255, ...track, ...end)
  }
  return Uint8Array.from(bytes)
}

test('format 0 handles running status, note-on zero, sharp spelling and half-beat rests', () => {
  const bytes = file([
    0, 0xc0, 1, 0, 2, 0, 0xf0, 2, 1, 0xf7, 46, 0x90, 50, 90, 98, 50, 0, 48, 61, 80, 43, 0x80, 61, 10,
  ])
  const { bpm, beats, bars, info } = readMidi(bytes)
  assert.equal(bpm, 120)
  assert.equal(beats, 4)
  assert.deepEqual(bars, ['0:0.5 2- 0:0.5 ♯1:0.5 0:1.5'])
  assert.match(info, /半拍/)
})

test('format 1 merges tracks by quantized onset, ignores drums and truncates overlaps', () => {
  const { bpm, beats, bars } = readMidi(
    file(
      [...meter(3), 96, ...tempo(500000).slice(1)],
      [0, 0x99, 110, 60, 0, 0x90, 36, 80, 96, 36, 0],
      [...tempo(600000), 4, 0x91, 72, 80, 92, 62, 60, 96, 62, 0, 96, 72, 0],
    ),
  )
  assert.equal(bpm, 100)
  assert.equal(beats, 3)
  assert.deepEqual(bars, ['1+ 2 0'])
})

test('crossing bar lines splits notes; one octave shift applies to the entire melody', () => {
  const low = readMidi(file([...meter(2), ...note(36), 0, 0x90, 60, 100, ...delta(192), 60, 0]))
  assert.deepEqual(low.bars, ['1- 1+', '1+ 0'])
  assert.match(low.info, /升1个八度/)
  const high = readMidi(file([...tempo(100000), ...note(96)]))
  assert.deepEqual(high.bars, ['1+ 0:3'])
  assert.equal(high.bpm, 240)
  assert.match(high.info, /240 BPM/)
  assert.throws(() => readMidi(file([...note(47), ...note(72)])), /音域/)
})

test('bad lengths, missing end of track, invalid status, timebase and meters are rejected', () => {
  const valid = file(note(60))
  for (const bytes of [
    valid.slice(1),
    valid.slice(0, -1),
    file([0, 60, 90]),
    file([0, 0x90, 60, 255]),
    file([0x80, 0x80, 0x80, 0x80]),
    file([0, 0xff, 1, 127]),
    file([...end, 0]),
    file([0, 0x99, 60, 100]),
    file([...meter(6, 3), ...note(60)]),
    file([...meter(2), ...meter(3), ...note(60)]),
  ])
    assert.throws(() => readMidi(bytes))
  for (const [index, value] of [
    [9, 2],
    [12, 128],
    [13, 0],
    [19, 255],
    [valid.length - 2, 0],
  ]) {
    const broken = valid.slice()
    broken[index] = value
    assert.throws(() => readMidi(broken))
  }
})

test('2 MiB and 256-measure limits are checked before expanding large rests', () => {
  assert.throws(() => readMidi(new Uint8Array(2 * 1024 * 1024 + 1)), /2 MB/)
  const sustained = (ticks: number) => file([...meter(2), 0, 0x90, 60, 1, ...delta(ticks), 60, 0])
  assert.equal(readMidi(sustained(256 * 2 * 96)).bars.length, 256)
  assert.throws(() => readMidi(sustained(256 * 2 * 96 + 1)), /256/)
  assert.throws(() => readMidi(sustained(0x0fffffff)), /256/)
})
