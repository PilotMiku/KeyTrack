import assert from 'node:assert/strict'
import test from 'node:test'
import { scoreWindow } from '../src/score-window'
import { layerFor, rootFor } from '../src/samples'

test('score follows the cursor without a jump at measure boundaries or beyond the end', () => {
  for (const size of [1, 2, 4]) {
    let previous = 0
    for (let i = 0; i <= 1200; i++) {
      const bar = i / 100
      const window = scoreWindow(bar, 12, size, false)
      const left = window.start + (window.shift * size) / 100
      assert.ok(left >= previous && left - previous < 0.010001)
      assert.ok(left <= bar && bar <= left + size)
      assert.ok(window.end <= 12 && left + size <= window.end + 0.00001)
      previous = left
    }
  }
})
test('reduced motion pages remain stationary until the next group of bars', () => {
  assert.deepEqual(scoreWindow(1.5, 12, 4, true), scoreWindow(3.99, 12, 4, true))
  assert.equal(scoreWindow(4, 12, 4, true).start, 4)
  assert.equal(scoreWindow(1, 2, 4, true).size, 2)
})
test('the entire keyboard maps to a sampled key within a semitone and 16 dynamic levels', () => {
  for (let n = 21; n <= 108; n++) assert.ok(Math.abs(rootFor(n) - n) <= 1 && rootFor(n) % 3 === 0)
  const layers = new Set(Array.from({ length: 127 }, (_, index) => layerFor(index + 1)))
  assert.equal(layers.size, 16)
  assert.equal(layerFor(1), 1)
  assert.equal(layerFor(127), 16)
})
