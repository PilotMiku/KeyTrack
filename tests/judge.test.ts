import test from 'node:test'
import assert from 'node:assert/strict'
import { RhythmJudge, type Feedback } from '../src/judge'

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

test('tempo changes retain real elapsed time on both sides of the new tempo', () => {
  for (const rate of [0.5, 1, 1.5]) {
    const judge = new RhythmJudge()
    const changeAt = (100 * 88) / 60000
    judge.changeTempo(changeAt, 88)
    const bpm = rate * 88
    const pressAt = changeAt + (10 * bpm) / 60000
    const hit = judge.press(key, pressAt, bpm, [target(0)])
    assert.equal(hit?.kind, 'good')
    assert.equal(hit.offsetMs, 110)
  }
  const judge = new RhythmJudge()
  judge.changeTempo(0.06, 60) // 60 ms
  judge.changeTempo(0.18, 120) // another 60 ms
  judge.changeTempo(0.18, 180) // no playing time elapsed while paused
  assert.equal(judge.tick(0.2, 30, [target(0)]), null) // exactly 160 ms
  const missed = judge.tick(0.2005, 30, [target(0)])
  assert.equal(missed?.offsetMs, 161)
  assert.equal(missed.kind, 'miss')
  judge.reset()
  assert.equal(judge.press(key, 0.2, 240, [target(0)])?.offsetMs, 50)
})

test('overlap selects the closest onset in milliseconds across a tempo change', () => {
  const judge = new RhythmJudge()
  judge.changeTempo(0.4, 360)
  const hit = judge.press(key, 0.41, 60, [target(0, 0.5), target(0.5)])
  // Beat zero was 77 ms ago. The next note is still 90 ms away.
  assert.equal(hit?.startBeat, 0)
  assert.equal(hit.offsetMs, 77)
})

test('chord notes resolve independently, reporting each hit, error and missed key once', () => {
  const events: Feedback[] = []
  const errors: number[][] = []
  const judge = new RhythmJudge((event) => events.push(event), (...args) => errors.push(args))
  const notes = [
    { ...target(0, 0.5, 67), pitches: [60, 64, 67] },
    target(0.5, 0.5, 62),
  ]
  assert.equal(judge.press(key, 0, 180, notes)?.kind, 'perfect')
  assert.equal(judge.press(key, 0.1, 180, notes), null)
  assert.equal(judge.press({ ...key, midi: 63 }, 0.1, 180, notes), null)
  assert.equal(judge.press({ ...key, midi: 64 }, 0.3, 180, notes)?.kind, 'good')
  assert.equal(judge.status(0, 60), 'perfect')
  assert.equal(judge.status(0, 64), 'good')
  assert.equal(judge.status(0, 67), undefined)
  judge.tick(1.1, 180, notes)
  judge.tick(1.2, 180, notes)
  assert.deepEqual(errors, [[0, 64, 63]])
  assert.deepEqual(
    events.map((e) => [e.kind, e.midi]),
    [
      ['perfect', 60],
      ['good', 64],
      ['miss', 67],
      ['miss', 62],
    ],
  )
  assert.deepEqual(judge.stats, { score: 165, combo: 0, maxCombo: 2, perfect: 1, good: 1, miss: 2 })
})

test('pitch-class chord matching prefers the exact octave and requires separate attacks', () => {
  const judge = new RhythmJudge()
  const notes = [{ ...target(0, 1, 72), pitches: [60, 72] }]
  assert.equal(judge.press({ ...key, midi: 72 }, 0, 60, notes, false)?.midi, 72)
  assert.equal(judge.status(0, 60), undefined)
  assert.equal(judge.press({ ...key, midi: 48 }, 0.05, 60, notes, false)?.midi, 60)
  assert.equal(judge.press(key, 0.06, 60, notes, false), null)
  assert.equal(judge.stats.score, 200)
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
