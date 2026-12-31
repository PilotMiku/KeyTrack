import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { defineSong, pitchesOf } from '../src/music'
import {
  accuracy,
  availableParts,
  loadPreferences,
  partScore,
  PracticeLog,
  savePreferences,
  type Attempt,
} from '../src/practice-data'

function localData(t: TestContext) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const data = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  return data
}

function attempt(overrides: Partial<Attempt> = {}): Attempt {
  return {
    title: '练习',
    part: 'both',
    mode: 'rhythm',
    time: 1,
    speed: 1,
    complete: true,
    loop: null,
    correct: 3,
    miss: 1,
    wrong: 2,
    score: 300,
    maxCombo: 2,
    trouble: [],
    ...overrides,
  }
}

test('hand isolation preserves time, rests and explicit crossings without editing the score', () => {
  const song = defineSong('分手', 80, [4, 4], ['[R1-,L3] 1 0 L1-'])
  const original = structuredClone(song)
  assert.deepEqual(availableParts(song), ['both', 'left', 'right'])
  const left = partScore(song, 'left')
  const right = partScore(song, 'right')
  assert.deepEqual(left.notes.map(pitchesOf), [[64], [], [], [48]])
  assert.deepEqual(right.notes.map(pitchesOf), [[48], [60], [], []])
  assert.deepEqual(
    left.notes.map((n) => n.startBeat),
    [0, 1, 2, 3],
  )
  assert.deepEqual(
    right.notes.map((n) => n.key),
    ['Z', 'A', '—', '—'],
  )
  assert.deepEqual(partScore(song, 'both').notes[1].hands, ['right'])
  assert.deepEqual(song, original)
  const melody = defineSong('独奏', 80, [2, 4], ['1- 1'])
  assert.deepEqual(availableParts(melody), ['both'])
  assert.equal(partScore(melody, 'both'), melody)
})

test('waiting counts wrong keys, timing counts misses and imperfect runs never display 100%', () => {
  assert.equal(accuracy(attempt()), 75)
  assert.equal(accuracy(attempt({ mode: 'wait' })), 60)
  assert.equal(accuracy(attempt({ correct: 0, miss: 0 })), 0)
  assert.equal(accuracy(attempt({ correct: 1000 })), 99)
  assert.equal(accuracy(attempt({ miss: 0 })), 100)
})

test('only full attempts qualify for best and bests are independent of mode, part and history retention', (t) => {
  localData(t)
  const log = new PracticeLog()
  log.update(attempt())
  log.update(attempt({ score: 400, loop: [1, 1] }))
  log.update(attempt({ score: 500, complete: false }))
  log.update(attempt({ score: 200, part: 'left' }))
  log.update(attempt({ mode: 'wait', correct: 990, wrong: 10 }))
  log.update(attempt({ mode: 'wait', correct: 990, wrong: 9 }))
  const active = attempt({ complete: false })
  log.update(active)
  active.correct++
  log.update(active)
  assert.equal(log.entries.length, 7)
  for (let i = 0; i < 52; i++) log.update(attempt({ complete: false, time: i }))
  assert.equal(log.save(), true)
  const reloaded = new PracticeLog()
  assert.equal(reloaded.entries.length, 50)
  assert.equal(reloaded.entries.at(-1)?.time, 2)
  const song = { title: '练习' }
  assert.equal(reloaded.personalBest(song, 'both', 'rhythm')?.score, 300)
  assert.equal(reloaded.personalBest(song, 'left', 'rhythm')?.score, 200)
  assert.equal(reloaded.personalBest(song, 'right', 'rhythm'), undefined)
  assert.equal(reloaded.personalBest(song, 'both', 'wait')?.wrong, 9)
})

test('re-importing a title keeps the two versions and their records separate', (t) => {
  localData(t)
  const log = new PracticeLog()
  const title = '练习'
  log.update(attempt({ importId: 'old' }))
  log.update(attempt({ importId: 'new', score: 100 }))
  assert.ok(log.save())
  const saved = new PracticeLog()
  assert.equal(saved.personalBest({ title, importId: 'old' }, 'both', 'rhythm')?.score, 300)
  assert.equal(saved.personalBest({ title, importId: 'new' }, 'both', 'rhythm')?.score, 100)
  assert.equal(saved.personalBest({ title }, 'both', 'rhythm'), undefined)
})

test('the last eighth note of a 4/4 bar survives reload alongside malformed stored entries', (t) => {
  const data = localData(t)
  const entry = attempt({
    trouble: [{ bar: 256, beat: 4.5, wrong: 1, miss: 0, expected: 64, actual: 62 }],
  })
  data.set('keytrack.history.v1', JSON.stringify({ entries: [null, entry, attempt({ loop: [-1, 3] })] }))
  assert.deepEqual(new PracticeLog().entries, [entry])
  const defaults = loadPreferences()
  data.set(
    'keytrack.preferences.v1',
    JSON.stringify({ speed: 2, volume: -1, loop: [9, 3], part: 'unknown' }),
  )
  assert.deepEqual(loadPreferences(), defaults)
  data.set('keytrack.preferences.v1', '{')
  assert.deepEqual(loadPreferences(), defaults)
})

test('visual scroll rate is independent of tempo and validates restored settings', (t) => {
  const data = localData(t)
  for (const scrollSpeed of [0.5, 1.1, 2.3, 4]) {
    data.set('keytrack.preferences.v1', JSON.stringify({ speed: 0.75, scrollSpeed }))
    const prefs = loadPreferences()
    assert.equal(prefs.speed, 0.75)
    assert.equal(prefs.scrollSpeed, scrollSpeed)
  }
  for (const scrollSpeed of [undefined, null, -1, 0, 4.1, '2', 0.55]) {
    data.set('keytrack.preferences.v1', JSON.stringify({ scrollSpeed }))
    assert.equal(loadPreferences().scrollSpeed, 1)
  }
})

test('disabled storage preserves practice for the current tab and reports failed writes', (t) => {
  localData(t)
  Object.defineProperty(globalThis, 'localStorage', {
    get() {
      throw Error('blocked')
    },
  })
  assert.equal(savePreferences(loadPreferences()), false)
  const log = new PracticeLog()
  log.update(attempt())
  assert.equal(log.save(), false)
  assert.equal(log.entries.length, 1)
})
