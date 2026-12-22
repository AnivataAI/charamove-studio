import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fillRings, sleeveOf } from './sleeves.ts'

const SKIN = [253, 235, 231] as const
const LILAC = [200, 180, 240] as const
const WHITE = [250, 250, 255] as const

/** An arm 40 × 100: the colour of each pixel, or null where nothing is drawn. */
function arm(colour: (x: number, y: number) => readonly [number, number, number] | null) {
  const [width, height] = [40, 100]
  const data = new Uint8ClampedArray(width * height * 4)
  for (let at = 0; at < width * height; at += 1) {
    const found = colour(at % width, Math.floor(at / width))
    if (found) data.set([...found, 255], at * 4)
  }
  return { width, height, data }
}
const rows = (mask: Uint8Array) => Array.from({ length: 100 }, (_, y) => mask.subarray(y * 40, y * 40 + 40).reduce((sum, each) => sum + each, 0))

test('rings fill by the even-odd rule, a hole left out', () => {
  const square = (from: number, to: number) => [[from, from], [to, from], [to, to], [from, to]]
  const mask = fillRings([square(1, 7), square(3, 5)], 8, 8)
  assert.equal(mask.reduce((sum, each) => sum + each, 0), 36 - 4)
  assert.deepEqual([mask[1 * 8 + 1], mask[3 * 8 + 3], mask[0]], [1, 0, 0])
})

test('the hand by its outline and the bare arm by its colour are not the sleeve; a white cuff is', () => {
  const picture = arm((x, y) => (x < 5 || x >= 35 ? null : y < 20 || y < 35 ? SKIN : y < 45 ? WHITE : LILAC))
  const mask = rows(sleeveOf(picture, SKIN, [[[0, 0], [40, 0], [40, 20], [0, 20]]]))
  assert.deepEqual([mask[10], mask[28], mask[36], mask[60]], [0, 0, 30, 30])
})

test('hanging, with no outline of a hand, skin is told by its colour; a flower of that colour stays', () => {
  const picture = arm((x, y) => (y >= 85 ? SKIN : x >= 10 && x < 16 && y >= 30 && y < 36 ? SKIN : LILAC))
  const mask = rows(sleeveOf(picture, SKIN))
  assert.deepEqual([mask[32], mask[84], mask[90]], [40, 40, 0])
  assert.equal(sleeveOf(arm(() => SKIN), SKIN).some(Boolean), false)
})

test('hanging, a skin-coloured band above the arm and a thin trim down the sleeve are the sleeve', () => {
  const banded = arm((x, y) => (y >= 60 ? (x >= 10 && x < 30 ? SKIN : null) : y >= 50 && y < 58 ? SKIN : LILAC))
  const mask = rows(sleeveOf(banded, SKIN))
  assert.deepEqual([mask[20], mask[54], mask[80]], [40, 40, 0])
  assert.equal(rows(sleeveOf(arm(x => (x < 2 ? SKIN : LILAC)), SKIN))[50], 40)
})

test('a scrap of something else between the fingers is not the sleeve', () => {
  const picture = arm((x, y) => (y < 30 ? (x >= 18 && x < 21 && y < 6 ? LILAC : y < 10 && x >= 15 && x < 24 ? null : SKIN) : LILAC))
  assert.deepEqual(rows(sleeveOf(picture, SKIN, [[[0, 0], [15, 0], [15, 10], [24, 10], [24, 0], [40, 0], [40, 30], [0, 30]]])).slice(0, 6), [0, 0, 0, 0, 0, 0])
})

test('what lies on her bare arm apart from the sleeve is not the sleeve; a hand paler than her face is a hand', () => {
  const lit = arm((x, y) => (y < 40 ? LILAC : y >= 60 && y < 72 && x >= 10 && x < 30 ? WHITE : SKIN))
  const mask = rows(sleeveOf(lit, SKIN))
  assert.deepEqual([mask[20], mask[65], mask[90]], [40, 0, 0])
  assert.deepEqual(rows(sleeveOf(arm((_, y) => (y < 60 ? LILAC : SKIN)), [253, 193, 196]))[80], 0)
})

test('a glove or a bracelet on a bare arm is no sleeve; a corner of the wrist by the hand is skin', () => {
  assert.equal(sleeveOf(arm((_, y) => (y < 60 ? SKIN : WHITE)), SKIN, [], true).some(Boolean), false)
  assert.equal(sleeveOf(arm((_, y) => (y >= 60 && y < 66 ? WHITE : SKIN)), SKIN, [], true).some(Boolean), false)
  const corner = arm((x, y) => (y < 30 || (y < 32 && x < 3) ? SKIN : LILAC))
  const mask = sleeveOf(corner, SKIN, [[[0, 0], [40, 0], [40, 26], [0, 26]]])
  assert.deepEqual([mask[31 * 40 + 1], mask[31 * 40 + 10]], [0, 1])
})

test('the soft edge of a sleeve goes with it', () => {
  const picture = arm(x => (x < 5 ? null : LILAC))
  for (let y = 0; y < 100; y += 1) picture.data.set([...LILAC, 60], (y * 40 + 4) * 4)
  assert.deepEqual([...sleeveOf(picture, SKIN).subarray(50 * 40 + 3, 50 * 40 + 6)], [0, 1, 1])
})

test('held up without a model, the hand is above its sleeve, and the sleeve stays', () => {
  const mask = rows(sleeveOf(arm((_, y) => (y < 40 ? SKIN : LILAC)), SKIN))
  assert.deepEqual([mask[20], mask[60]], [0, 40])
})
