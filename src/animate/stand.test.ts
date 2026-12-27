import assert from 'node:assert/strict'
import { test } from 'node:test'
import { standCut } from './bench.ts'

const body = (end: number) => [{ role: 'topwear', y: 600, h: end - 600 }, { role: 'back-hair', y: 100, h: 700 }]

test('one in a short top ends where the skirt does', () => {
  assert.equal(standCut(1500, [...body(1194), { role: 'bottomwear', y: 1100, h: 363 }]).size, 1.1)
})

test('the cut edge of one cut off at the waist is under the frame, wherever on its canvas it ends', () => {
  assert.deepEqual(standCut(1500), { x: 0.5, y: 1.14, size: 1.1 })
  assert.deepEqual(standCut(1500, body(1464)), { x: 0.5, y: 1.14, size: 1.1 })
  for (const end of [1000, 1200, 1290, 1400, 1500]) {
    const { y, size } = standCut(1500, body(end))
    assert.ok(y - size * (1 - end / 1500) > 1.08, String(end))
    assert.ok(Math.abs(y - size - 0.04) < 0.002)
  }
})
