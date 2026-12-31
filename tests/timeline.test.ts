import assert from 'node:assert/strict'
import test from 'node:test'
import type { Song } from '../src/music'
import { Timeline } from '../src/timeline'

function fixture(): Timeline {
  const song: Song = {
    title: '时值测试',
    bpm: 120,
    timeSignature: [4, 4],
    notes: [
      { pitch: 60, jianpu: '1', key: 'A', startBeat: 0, durationBeat: 0.5, isRest: false },
      { pitch: -1, jianpu: '0', key: '', startBeat: 0.5, durationBeat: 1, isRest: true },
      { pitch: 60, jianpu: '1', key: 'A', startBeat: 1.5, durationBeat: 2.5, isRest: false },
      { pitch: 62, jianpu: '2', key: 'S', startBeat: 4, durationBeat: 4, isRest: false },
      { pitch: -1, jianpu: '0', key: '', startBeat: 8, durationBeat: 2, isRest: true },
    ],
  }
  return new Timeline(song)
}

test('tempo changes and pauses preserve fractional note and rest progress', () => {
  const time = fixture()
  assert.equal(time.totalBeats, 10)
  assert.equal(time.totalMeasures, 3)
  time.play()
  time.advance(0.125)
  assert.equal(time.progress, 0.5)
  time.pause()
  time.advance(2)
  assert.equal(time.beat, 0.25)
  time.speed = 0.5
  time.play()
  time.advance(0.75)
  assert.equal(time.index, 1)
  assert.equal(time.progress, 0.5)
  time.advance(20)
  assert.equal(time.ended, true)
  assert.equal(time.playing, false)
  assert.equal(time.index, 4)
  assert.equal(time.progress, 1)
  time.play()
  assert.equal(time.beat, 0)
  assert.equal(time.index, 0)
})

test('wait requires a new attack at each pitched event and automatically plays rests', () => {
  const time = fixture()
  time.setMode('wait')
  assert.equal(time.hit(60), false)
  time.play()
  assert.equal(time.hit(72), false)
  time.advance(1)
  assert.equal(time.beat, 0)
  time.strict = false
  assert.equal(time.hit(72), true)
  assert.equal(time.hit(60), false)
  time.advance(0.25)
  assert.equal(time.waiting, false)
  assert.equal(time.hit(60), false)
  time.advance(3)
  assert.equal(time.waiting, true)
  assert.equal(time.beat, 1.5)
  assert.equal(time.hit(48), true)
  time.advance(0.5)
  time.pause()
  time.play()
  assert.equal(time.waiting, false)
  time.advance(1)
  assert.equal(time.beat, 4)
  assert.equal(time.waiting, true)
})

test('wait chords retain correct tones across pauses, clearing them on a new slot, seek or loop', () => {
  const song = fixture().song
  const chord = { ...song.notes[0], pitch: 72, pitches: [60, 64, 72], durationBeat: 2 }
  const time = new Timeline({ ...song, notes: [chord, { ...chord, startBeat: 2 }] })
  time.setMode('wait')
  time.setLoop([1, 1])
  time.play()
  assert.equal(time.hit(72), true)
  assert.equal(time.hit(72), true)
  assert.equal(time.hit(48), false)
  assert.equal(time.hit(64), true)
  time.advance(4)
  assert.equal(time.beat, 0)
  time.pause()
  time.play()
  assert.equal(time.hasHit(72), true)
  assert.equal(time.hasHit(60), false)
  time.strict = false
  assert.equal(time.hit(48), true)
  assert.equal(time.hasHit(60), true)
  assert.equal(time.waiting, false)
  time.advance(6)
  assert.equal(time.beat, 2)
  assert.equal(time.hasHit(60), false)
  time.hit(60)
  time.seek(2)
  assert.equal(time.hasHit(60), false)
  for (const midi of [60, 64, 60]) assert.equal(time.hit(midi), true)
  time.advance(4)
  assert.equal(time.beat, 0)
  assert.equal(time.waiting, true)
  assert.equal(time.hasHit(72), false)
})

test('loop endpoints include the full B measure and require a fresh hit after wrapping', () => {
  const time = fixture()
  time.setLoop([2, 2])
  time.play()
  time.advance(4.125)
  assert.equal(time.beat, 4.25)
  time.setMode('wait')
  time.play()
  assert.equal(time.hit(62), true)
  time.advance(2.5)
  assert.equal(time.beat, 4)
  assert.equal(time.waiting, true)
  time.setLoop([3, 3])
  time.advance(100.25)
  assert.equal(time.beat, 8.5)
  time.setLoop(null)
  time.advance(1)
  assert.equal(time.ended, true)
})

test('free play does not advance and seek clears wait acceptance', () => {
  const time = fixture()
  time.setMode('free')
  time.play()
  time.advance(3)
  assert.equal(time.playing, false)
  assert.equal(time.beat, 0)
  time.setMode('wait')
  time.play()
  time.hit(60)
  time.seek(4)
  assert.equal(time.waiting, true)
  assert.equal(time.index, 3)
  time.seek(0.75)
  assert.equal(time.waiting, false)
  assert.equal(time.progress, 0.25)
})

test('a short last note still gets its full late window without advancing the playhead past the end', () => {
  const song = fixture().song
  const time = new Timeline({ ...song, bpm: 240, notes: song.notes.slice(0, 1) })
  time.setMode('rhythm')
  time.play()
  time.advance(0.125, 160)
  assert.equal(time.beat, time.totalBeats)
  assert.equal(time.ended, false)
  time.advance(0.035, 160)
  assert.equal(time.continuousBeat, 0.64)
  assert.equal(time.playing, true)
  time.advance(0.001, 160)
  assert.equal(time.ended, true)
  assert.equal(time.playing, false)
  time.play()
  assert.equal(time.continuousBeat, 0)
})

test('last-note grace counts elapsed playing time across tempo changes and pauses', () => {
  const song = fixture().song
  const onset = song.notes[0]
  const time = new Timeline({ ...song, bpm: 240, notes: [onset, { ...onset, startBeat: 0.5 }] })
  time.setMode('rhythm')
  time.play()
  time.advance(0.175, 160) // 50 ms after the second onset
  time.speed = 1.5
  time.advance(0.05, 160) // 100 ms, at the end of the score
  assert.equal(time.beat, 1)
  time.pause()
  time.advance(4, 160)
  time.speed = 0.5
  time.play()
  time.advance(0.06, 160) // 160 ms inclusive
  assert.equal(time.playing, true)
  assert.equal(time.ended, false)
  assert.equal(time.beat, 1)
  time.advance(0.001, 160)
  assert.equal(time.ended, true)
  assert.equal(time.playing, false)
  time.seek(0.5)
  time.play()
  time.advance(0.1, 160)
  time.speed = 1.5
  time.advance(0.061, 160)
  assert.equal(time.ended, true)
})
