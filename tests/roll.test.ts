import test from 'node:test'
import assert from 'node:assert/strict'
import { songs, type ScoreNote } from '../src/music'
import { Timeline } from '../src/timeline'
import { notesBetween } from '../src/roll'

test('roll previews the loop start before wrapping and keeps unique beat positions', () => {
  const line = new Timeline(songs[0])
  line.setMode('rhythm')
  line.setLoop([2, 2])
  line.play()
  line.advance((3.5 * 60) / 88)
  const notes = notesBetween(line, line.continuousBeat, line.continuousBeat + 6)
  assert.deepEqual(
    notes.map((n) => n.startBeat),
    [7, 8, 9, 10, 11, 12, 13],
  )
  assert.equal(notes[1].pitch, line.song.notes[3].pitch)
  line.advance((9 * 60) / 88)
  assert.equal(line.continuousBeat, 16.5)
  assert.equal(line.beat, 4.5)
  line.seek(5)
  assert.equal(line.continuousBeat, 5)
})

test('roll clips the completed note, leaves rests and never previews beyond the song', () => {
  const line = new Timeline(songs[0])
  assert.deepEqual(
    notesBetween(line, -2, 4).map((n) => n.key),
    ['A', 'D', 'G'],
  )
  assert.deepEqual(
    notesBetween(line, 47, 54).map((n) => n.isRest),
    [true],
  )
  assert.deepEqual(notesBetween(line, 48, 54), [])
})

test('projected chords keep their pitches and hands when wrapping a loop', () => {
  const chord: ScoreNote = {
    ...songs[0].notes[0],
    pitches: [48, 60],
    hands: ['left', 'right'],
    durationBeat: 4,
  }
  const line = new Timeline({ ...songs[0], notes: [chord] })
  line.setLoop([1, 1])
  const notes = notesBetween(line, 3.9, 5)
  assert.deepEqual(notes, [chord, { ...chord, startBeat: 4 }])
})
