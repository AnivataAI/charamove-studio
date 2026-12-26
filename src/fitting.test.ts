import assert from 'node:assert/strict'
import { test } from 'node:test'
import { containing, covering, cutOf, movedBy, scaledTo, scalesOf, stepsDown } from './fitting.ts'

const size = { width: 1536, height: 1536 }
const needs = { width: 94, height: 209 }
const whole = { left: 0, top: 0, ...size }
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`)
const box = (cut: ReturnType<typeof cutOf>, side: 'from' | 'to', wanted: [number, number, number, number]) => {
  const { x, y, w, h } = cut![side]
  ;[x, y, w, h].forEach((value, index) => near(value, wanted[index]))
}

test('it fills the layer’s box, its middle cut out of it', () => {
  const placed = covering(size, needs)
  near(placed.scale, 209 / 1536)
  near(placed.x, (94 - 209) / 2)
  const cut = cutOf(placed, whole, needs)
  box(cut, 'to', [0, 0, 94, 209])
  const wide = 94 / placed.scale
  box(cut, 'from', [(1536 - wide) / 2, 0, wide, 1536])
})

test('all of it goes in, clear above and below', () => {
  const placed = containing(size, needs)
  near(placed.scale, 94 / 1536)
  const cut = cutOf(placed, whole, needs)
  box(cut, 'from', [0, 0, 1536, 1536])
  box(cut, 'to', [0, (209 - 94) / 2, 94, 94])
})

test('of the same shape it goes in whole, whichever way', () => {
  for (const each of [covering, containing]) {
    const cut = cutOf(each({ width: 188, height: 418 }, needs), { left: 0, top: 0, width: 188, height: 418 }, needs)
    box(cut, 'from', [0, 0, 188, 418])
    box(cut, 'to', [0, 0, 94, 209])
  }
})

test('a picture with a clear edge lies as its whole does', () => {
  const placed = { x: 10, y: 20, scale: 0.1 }
  const cut = cutOf(placed, { left: 100, top: 200, width: 300, height: 400 }, needs)
  box(cut, 'from', [0, 0, 300, 400])
  box(cut, 'to', [20, 40, 30, 40])
  // Only its clear edge is in the box.
  assert.equal(cutOf({ x: 0, y: 0, scale: 1 }, { left: 100, top: 0, width: 300, height: 400 }, needs), null)
})

test('moved, it is never lost off the box', () => {
  const placed = containing(size, needs)
  const [left, right] = [movedBy(placed, -1e6, 0, size, needs), movedBy(placed, 1e6, 0, size, needs)]
  near(left.x + 94, 94 / 8)
  near(right.x, 94 - 94 / 8)
  near(movedBy(placed, 3, 4, size, needs).x, placed.x + 3)
  near(movedBy(placed, 3, 4, size, needs).y, placed.y + 4)
})

test('scaled, what is under the pointer stays there, as far as it goes', () => {
  const placed = covering(size, needs)
  const at = { x: 30, y: 50 }
  const next = scaledTo(placed, placed.scale * 2, at, size, needs)
  near((at.x - next.x) / next.scale, (at.x - placed.x) / placed.scale)
  near((at.y - next.y) / next.scale, (at.y - placed.y) / placed.scale)
  const [least, most] = scalesOf(size, needs)
  assert.equal(scaledTo(placed, 1e9, at, size, needs).scale, most)
  assert.equal(scaledTo(placed, 0, at, size, needs).scale, least)
  assert.ok(least < containing(size, needs).scale && most > covering(size, needs).scale)
})

test('it is scaled down by no more than half at a time', () => {
  const of = (w: number, h: number) => ({ x: 0, y: 0, w, h })
  assert.deepEqual(stepsDown(of(100, 100), of(100, 100)), [])
  assert.deepEqual(stepsDown(of(50, 50), of(100, 100)), [])
  assert.deepEqual(stepsDown(of(200, 200), of(100, 100)), [])
  assert.deepEqual(stepsDown(of(300, 300), of(100, 100)), [[200, 200]])
  const [from, to] = [of(1536, 1536), of(94, 94)]
  const sizes = [1536, ...stepsDown(from, to).map(([wide]) => wide), 94]
  assert.deepEqual(sizes, [1536, 1504, 752, 376, 188, 94])
  sizes.slice(1).forEach((wide, index) => assert.ok(sizes[index] / wide <= 2))
  // Thinner than a pixel, it is still drawn.
  assert.deepEqual(stepsDown(of(4000, 4), of(100, 0.1)).at(-1), [200, 1])
})
