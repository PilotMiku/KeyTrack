import { test } from 'node:test'
import assert from 'node:assert/strict'
import { songs, defineSong, codeToMidi, midiToJianpu, midiToKeyLabel } from '../src/music'

test('All three octaves map reversibly, rests and octave dots are distinct', () => {
  for (let midi = 48; midi <= 83; midi++) {
    const label = midiToKeyLabel(midi)
    assert.equal(codeToMidi('Key' + label.at(-1), label.startsWith('⇧')), midi)
  }
  assert.equal(midiToJianpu(48), '1\u0323')
  assert.equal(midiToJianpu(72), '1\u0307')
  assert.equal(midiToJianpu(-1), '0')
  assert.equal(codeToMidi('KeyA'), 60)
  assert.equal(codeToMidi('KeyK'), undefined)
})

test('Scores are contiguous, have playable keys and contain complete measures', () => {
  for (const song of songs) {
    let beat = 0
    for (const note of song.notes) {
      assert.equal(note.startBeat, beat)
      if (!note.isRest)
        assert.equal(codeToMidi('Key' + note.key.at(-1), note.key.startsWith('⇧')), note.pitch)
      beat += note.durationBeat
    }
    assert.equal(beat % song.timeSignature[0], 0)
  }
  assert.throws(() => defineSong('invalid', 90, [4, 4], ['1 2']))
})
