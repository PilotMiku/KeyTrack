import test from 'node:test'
import assert from 'node:assert/strict'
import { RhythmJudge } from '../src/judge'

const key = { source: 'keyboard' as const, midi: 60, velocity: 90 }
const target = (startBeat: number, durationBeat = 1, pitch = 60) => ({
  startBeat,
  durationBeat,
  pitch,
  isRest: pitch < 0,
})

test('attack windows use elapsed milliseconds, including early attacks and speed changes', () => {
  const judge = new RhythmJudge()
  const notes = [target(0), target(1)]
  assert.deepEqual(judge.press(key, -0.14, 120, notes), {
    kind: 'perfect',
    startBeat: 0,
    midi: 60,
    offsetMs: -70,
  })
  assert.equal(judge.status(0), 'holding')
  assert.equal(judge.tick(1, 120, notes)?.kind, 'held')
  assert.equal(judge.press(key, 1.18, 60, notes).kind, 'good')
  assert.equal(judge.release(key, 1.88, 60)?.kind, 'held')
  assert.equal(judge.stats.score, 170)
  assert.equal(judge.stats.combo, 2)
  assert.equal(judge.stats.maxCombo, 2)
})

test('wrong pitches can be corrected, pitch-class hits track the actual MIDI device and pitch', () => {
  const judge = new RhythmJudge()
  const notes = [target(0, 2)]
  const midi = { ...key, midi: 72, source: 'midi:port:0' as const }
  assert.equal(judge.press(midi, 0, 120, notes).kind, 'wrong')
  assert.equal(judge.press(midi, 0.04, 120, notes, false).kind, 'perfect')
  assert.equal(judge.release({ ...key, midi: 72 }, 0.5, 120), null)
  assert.equal(judge.release({ ...midi, midi: 60 }, 0.5, 120), null)
  assert.equal(judge.release(midi, 1.5, 120)?.kind, 'short')
  assert.equal(judge.release(midi, 2, 120), null)
  assert.equal(judge.stats.short, 1)
  assert.equal(judge.stats.combo, 0)
  assert.equal(judge.stats.score, 80)
})

test('same-key reattack closes the old hold and the next note needs its own release', () => {
  const judge = new RhythmJudge()
  const notes = [target(0, 0.5), target(0.5, 0.5)]
  judge.press(key, 0, 120, notes)
  judge.press(key, 0.42, 120, notes)
  assert.equal(judge.status(0), 'held')
  assert.equal(judge.status(0.5), 'holding')
  assert.equal(judge.release(key, 0.88, 120)?.kind, 'short')
  assert.equal(judge.status(0.5), 'short')
  assert.equal(judge.stats.maxCombo, 2)
  assert.equal(judge.stats.held, 1)
})

test('rest, seek and final frame skip irrelevant events and count each miss once', () => {
  const judge = new RhythmJudge()
  const notes = [target(0), target(1, 1, -1), target(2), target(3, 0.5)]
  judge.reset(1)
  assert.equal(judge.tick(2.18, 60, notes), null)
  assert.equal(judge.tick(2.181, 60, notes)?.kind, 'miss')
  assert.equal(judge.tick(2.5, 60, notes), null)
  assert.equal(judge.tick(3.5, 180, notes, true)?.kind, 'miss')
  assert.equal(judge.stats.miss, 2)
  judge.reset()
  assert.equal(judge.stats.miss, 0)
  assert.equal(judge.status(2), undefined)
})

test('unrolled loops score independently and expire old results without duplicate misses', () => {
  const judge = new RhythmJudge()
  const notes = Array.from({ length: 70 }, (_, i) => target(i))
  for (let beat = 0; beat < 70; beat++) {
    judge.press(key, beat, 120, notes)
    judge.tick(beat + 1, 120, notes)
  }
  assert.equal(judge.status(0), undefined)
  assert.equal(judge.status(69), 'held')
  assert.equal(judge.stats.score, 7000)
  assert.equal(judge.stats.miss, 0)
  assert.equal(judge.stats.combo, 70)
})
