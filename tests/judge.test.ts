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

test('Perfect and Good windows are symmetric and inclusive at every playback speed', () => {
  for (const bpm of [60, 88, 180]) {
    for (const ms of [-160, -80.1, -80, 0, 80, 80.1, 160]) {
      const judge = new RhythmJudge()
      const kind = Math.abs(ms) <= 80 ? 'perfect' : 'good'
      const hit = judge.press(key, 12 + (ms * bpm) / 60000, bpm, [target(12)])
      assert.deepEqual(hit, { kind, startBeat: 12, midi: 60, offsetMs: Math.round(ms) })
      assert.equal(judge.status(12), kind)
    }
  }
})

test('an early stray key can be corrected, a late key cannot count one miss twice', () => {
  const judge = new RhythmJudge()
  const notes = [target(0), target(1), target(2)]
  judge.press(key, 0, 60, notes)
  assert.equal(judge.press(key, 0.8399, 60, notes), null)
  assert.equal(judge.press({ ...key, midi: 62 }, 1, 60, notes), null)
  assert.equal(judge.status(1), undefined)
  assert.equal(judge.press(key, 1.12, 60, notes)?.kind, 'good')
  assert.equal(judge.stats.combo, 2)
  assert.equal(judge.press(key, 2.1601, 60, notes)?.kind, 'miss')
  assert.equal(judge.press(key, 2.2, 60, notes), null)
  assert.deepEqual(judge.stats, { score: 165, combo: 0, maxCombo: 2, perfect: 1, good: 1, miss: 1 })
})

test('pitch-class hits give immediate credit on the target lane, even on long notes', () => {
  const judge = new RhythmJudge()
  const notes = [target(0, 4)]
  const midi = { ...key, midi: 72, source: 'midi:port:0' as const }
  assert.equal(judge.press(midi, 0, 120, notes), null)
  assert.deepEqual(judge.press(midi, 0.04, 120, notes, false), {
    kind: 'perfect',
    startBeat: 0,
    midi: 60,
    offsetMs: 20,
  })
  assert.equal(judge.stats.score, 100)
  assert.equal(judge.press(key, 0.1, 120, notes), null)
  assert.equal(judge.tick(4, 120, notes, true), null)
  assert.equal(judge.status(0), 'perfect')
  assert.equal(judge.stats.combo, 1)
  assert.equal(judge.stats.score, 100)
})

test('one press resolves just the closest matching onset in overlapping windows', () => {
  const judge = new RhythmJudge()
  const notes = [target(0, 0.5), target(0.5, 0.5), target(1)]
  assert.equal(judge.press(key, 0.3, 120, notes)?.startBeat, 0.5)
  assert.equal(judge.status(0), undefined)
  assert.equal(judge.tick(0.33, 120, notes)?.kind, 'miss')
  assert.equal(judge.stats.combo, 0)
  assert.equal(judge.press(key, 1, 120, notes)?.kind, 'perfect')
  assert.equal(judge.stats.combo, 1)
  assert.equal(judge.stats.score, 165)
})

test('same-key reattacks chain and a dropped frame records every missed onset once', () => {
  const judge = new RhythmJudge()
  const notes = [target(0, 0.5), target(0.5, 0.5), target(1), target(2), target(3)]
  judge.press(key, 0, 120, notes)
  judge.press(key, 0.42, 120, notes)
  assert.equal(judge.stats.combo, 2)
  assert.equal(judge.press(key, 3, 120, notes)?.kind, 'perfect')
  assert.equal(judge.tick(3.5, 120, notes), null)
  assert.deepEqual(judge.stats, { score: 300, combo: 1, maxCombo: 2, perfect: 3, good: 0, miss: 2 })
})

test('rest, seek and final frame skip irrelevant events and count each miss once', () => {
  const judge = new RhythmJudge()
  const notes = [target(0), target(1, 1, -1), target(2), target(3, 0.5)]
  judge.reset(1)
  assert.equal(judge.tick(2.16, 60, notes), null)
  assert.equal(judge.tick(2.161, 60, notes)?.kind, 'miss')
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
  assert.equal(judge.status(69), 'perfect')
  assert.equal(judge.stats.score, 7000)
  assert.equal(judge.stats.miss, 0)
  assert.equal(judge.stats.combo, 70)
})
