import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Added } from './edits.ts'
import { boundsOf, shaped, shapeOf } from './shape.ts'

const piece: Added = {
  target: 'headwear:bow', label: 'bow', image: 'a', width: 100, height: 40, x: 200, y: 300, mount: 'face', place: { above: 'face' },
  motion: { motion: 'sway', anchor: [250, 300], bone: 'head', material: 'cloth', stiffness: 0.5, weight: 0.5 },
}

test('the canvas holds the picture however it is turned', () => {
  const shape = shapeOf(piece)
  assert.deepEqual(boundsOf(shape), { width: 100, height: 40 })
  assert.deepEqual(boundsOf({ ...shape, turn: 90 }), { width: 40, height: 100 })
  assert.deepEqual(boundsOf({ ...shape, scale: 200, turn: 180, flip: true }), { width: 200, height: 80 })
})

test('a piece keeps its middle, and hangs from the same place on it', () => {
  const turned = shaped(piece, { shape: { ...shapeOf(piece), turn: 90 }, image: { hash: 'b', width: 40, height: 100 }, middle: [20, 50] })
  assert.deepEqual([turned.x, turned.y, turned.width, turned.height], [230, 270, 40, 100])
  // The middle of its top edge is now the middle of its right edge.
  assert.deepEqual(turned.motion?.anchor, [270, 320])
  const back = shaped(turned, { shape: { ...shapeOf(turned), turn: 0 }, image: { hash: 'a', width: 100, height: 40 }, middle: [50, 20] })
  assert.deepEqual(back, { ...piece, shape: undefined })
})

test('what the drawing was cut by does not move it', () => {
  const small = shaped(piece, { shape: { ...shapeOf(piece), scale: 50 }, image: { hash: 'c', width: 40, height: 20 }, middle: [20, 10] })
  assert.deepEqual([small.x, small.y], [230, 310])
  const again = shaped({ ...small, x: small.x + 7 }, { shape: { ...shapeOf(small), scale: 100 }, image: { hash: 'a', width: 100, height: 40 }, middle: [50, 20] })
  assert.deepEqual([again.x, again.y, again.image], [207, 300, 'a'])
})

test('a piece read back from a package, its size not known yet, keeps its middle too', () => {
  const unknown = { ...piece, width: 0, height: 0 }
  const small = shaped(unknown, { shape: { ...shapeOf(piece), scale: 50 }, image: { hash: 'c', width: 50, height: 20 }, middle: [25, 10] })
  assert.deepEqual([small.x, small.y, small.width], [225, 310, 50])
})

test('a drawing of another picture is not put on a piece that took its id', () => {
  const other = { ...piece, image: 'other' }
  assert.equal(shaped(other, { shape: { ...shapeOf(piece), turn: 9 }, image: { hash: 'b', width: 1, height: 1 }, middle: [0, 0] }), other)
})
