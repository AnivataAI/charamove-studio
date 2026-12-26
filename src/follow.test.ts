import type { Seeing } from './follow.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxNow, drawnNow, pointNow } from './follow.ts'

/** A square of 10 at (`x`, `y`), drawn moved by `by` and as wide `wide` times. */
const square = (name: string, x: number, y: number, by = 0, wide = 1) => ({
  name,
  rest: new Float32Array([x, y, x + 10, y, x, y + 10, x + 10, y + 10]),
  placed: new Float32Array([x + by, y, x + by + 10 * wide, y, x + by, y + 10, x + by + 10 * wide, y + 10]),
  indices: new Uint16Array([0, 1, 2, 1, 3, 2]),
})
/** She leans: all of her is drawn 3 lower. */
const stage = (...layers: ReturnType<typeof square>[]) => ({ inspect: () => ({ layers, draw: ({ x, y }: { x: number, y: number }) => ({ x, y: y + 3 }) }) }) as unknown as Seeing

test('a frame goes where its piece is drawn, and is as wide', () => {
  const drawn = drawnNow(stage(square('skirt', 0, 0), square('bow', 20, 20, 5, 2)), ['bow'])!
  assert.deepEqual(boxNow(drawn, { x: 22, y: 21, w: 4, h: 5 }), { x: 29, y: 24, w: 8, h: 5 })
  assert.deepEqual(pointNow(drawn, [25, 25]), [35, 28])
})

test('a pair the player draws as two is found by the name of the one', () => {
  const pair = [square('clip-L', 0, 0, 4), square('clip-R', 40, 0, 4)]
  assert.deepEqual(boxNow(drawnNow(stage(...pair), ['clip'])!, { x: 0, y: 0, w: 50, h: 10 }), { x: 4, y: 3, w: 50, h: 10 })
  assert.deepEqual(pointNow(drawnNow(stage(...pair), ['clip'])!, [45, 5]), [49, 8])
  assert.equal(drawnNow(stage(square('sock', 0, 0), square('sock-L', 0, 0)), ['sock'])!.layers.length, 1)
})

test('a point off its piece keeps as far off; nothing drawn, nothing is said', () => {
  const [x, y] = pointNow(drawnNow(stage(square('bow', 20, 20, 5)), ['bow'])!, [25, 0])
  assert.deepEqual([Math.round(x), Math.round(y)], [30, 3])
  assert.equal(drawnNow(stage(square('bow', 0, 0)), ['hat']), null)
})
