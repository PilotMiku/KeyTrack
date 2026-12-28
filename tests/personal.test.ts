import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseScore, personalSongs, removeScore, saveScore } from '../src/personal'
import { songs } from '../src/music'

const draft = { title: ' 试弹 ', bpm: 77, beats: 3, text: '| 5-:0.5 0:0.5 #4:2 ｜\n1+:3 |' }

test('local notation accepts bar dividers, whitespace, sharps and octave shifts', () => {
  const song = parseScore(draft)
  assert.equal(song.title, '试弹')
  assert.equal(song.category, '我的')
  assert.deepEqual(song.timeSignature, [3, 4])
  assert.deepEqual(
    song.notes.map((n) => n.pitch),
    [55, -1, 66, 72],
  )
  assert.deepEqual(
    song.notes.map((n) => n.startBeat),
    [0, 0.5, 1, 3],
  )
})

test('reject invalid or oversized notation and identify the broken bar', () => {
  for (const fields of [
    { title: '  ' },
    { bpm: 0 },
    { beats: 5 },
    { text: '0:3' },
    { text: '1:3|'.repeat(257) },
  ])
    assert.throws(() => parseScore({ ...draft, ...fields }))
  for (const text of ['1:3|2', '1:3\n7#:3', '2:3|1:0.25 2:2.75'])
    assert.throws(() => parseScore({ ...draft, text }), /第 2 小节/)
})

test('new repertoire is playable, uniquely titled and clearly marked', () => {
  assert.equal(new Set(songs.map((song) => song.title)).size, songs.length)
  const pop = songs.filter((song) => song.category === '流行')
  assert.ok(pop.length >= 5)
  assert.ok(pop.every((song) => song.focus?.startsWith('原创')))
  assert.ok(songs.filter((song) => song.category === '纯音乐' || song.genre === '纯音乐').length >= 6)
  assert.ok(songs.some((song) => song.genre === '流行' && song.title.includes('送别')))
  assert.ok(songs.some((song) => song.genre === '流行' && song.title === '友谊地久天长'))
  for (const song of songs) {
    const beats = song.timeSignature[0]
    for (const note of song.notes) assert.ok((note.startBeat % beats) + note.durationBeat <= beats)
  }
})

test('personal scores persist without replacing built-ins, duplicate names or other stored data', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const entries = new Map([
    ['keytrack.theme', 'dark'],
    ['keytrack.score.v1.corrupt', '{'],
  ])
  const local = {
    get length() {
      return entries.size
    },
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
    key: (index: number) => [...entries.keys()][index] ?? null,
  }
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: local })
  try {
    const song = saveScore(draft)
    assert.deepEqual(personalSongs(), [song])
    assert.throws(() => saveScore({ ...draft, title: '试 弹' }), /同名/)
    assert.throws(() => saveScore({ ...draft, title: songs[0].title }), /同名/)
    removeScore(song)
    assert.deepEqual(personalSongs(), [])
    assert.equal(entries.size, 2)
    assert.equal(entries.get('keytrack.theme'), 'dark')
    Object.defineProperty(globalThis, 'localStorage', {
      get() {
        throw Error('private')
      },
    })
    assert.deepEqual(personalSongs(), [])
    assert.throws(() => saveScore(draft), /保存失败/)
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
