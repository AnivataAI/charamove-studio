import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from '../animate/document.ts'
import { apart, nearestBy, steer, steeredBox, unsteered, wayOf } from './steer.ts'
import { EACH } from './told.ts'

const film = (segments: Partial<Segment>[], code = 'a') => ({ frame: { width: 1600, height: 900 }, seconds: 10, scenes: { x1: { name: 'x', code } }, segments: segments.map((each, index) => ({ id: `s${index}`, kind: 'code', row: 'front', scene: 'x1', start: 0, duration: 10, ...each })) }) as unknown as Film
const whole = { x: 0, y: 0, width: 1600, height: 900 }
const told = (at: (time: number) => [number, number, number], seconds = 10) => new Float32Array(Array.from({ length: seconds * EACH + 1 }, (_, index) => at(index / EACH)).flat())
const inside = ({ x, y, width, height }: typeof whole) => x >= -1e-6 && y >= -1e-6 && x + width <= 1600 + 1e-6 && y + height <= 900 + 1e-6

test('nothing is moved before a way was told', () => {
  assert.equal(steeredBox(film([{}]), 1, whole), whole)
  assert.equal(nearestBy(film([{}]), 0, 10), 1)
})

test('what is told is no more than so far, and nothing but numbers', () => {
  for (const wrong of [null, [0, 0, 1], new Float32Array(0), new Float32Array(4), 'x']) assert.equal(wayOf(wrong), null)
  const way = wayOf(new Float32Array([9, Number.NaN, 100, -9, 0, Number.NaN]))!
  assert.deepEqual([...way.told].map(value => Math.round(value * 100) / 100), [0.3, 0, 3, -0.3, 0, 1])
  assert.equal(way.nearest, 3)
})

test('it goes aside, never past the picture, as near all along', () => {
  const one = film([{ id: 'aside' }])
  steer(one.segments[0], one.scenes!.x1, wayOf(told(time => [Math.sin(time) * 0.05, Math.cos(time) * 0.03, 1]))!)
  const boxes = [0, 1.5, 3, 4.7, 9.999].map(time => steeredBox(one, time, whole))
  for (const box of boxes) assert.ok(inside(box) && Math.abs(box.width - 1600 / 1.1) < 1 && Math.abs(box.width / box.height - 1600 / 900) < 1e-6)
  assert.ok(boxes[1].x - boxes[3].x > 100)
  // Where the shot leaves room for it, it is no nearer than the shot.
  const near = { x: 600, y: 300, width: 400, height: 225 }
  assert.ok(Math.abs(steeredBox(one, 1.5, near).width - 400) < 1e-6)
  // In the very corner it stays in the picture.
  for (const time of [0, 1.5, 4.7]) assert.ok(inside(steeredBox(one, time, { x: 0, y: 0, width: 400, height: 225 })))
  // Another code has a way of its own.
  assert.equal(steeredBox(film([{ id: 'aside' }], 'b'), 1.5, whole), whole)
  // Set otherwise it goes on as it did until it is read again, and each film has its own.
  const other = film([{ id: 'aside' }])
  assert.deepEqual(steeredBox(other, 1.5, whole), boxes[1])
  steer(other.segments[0], other.scenes!.x1, wayOf(told(() => [0, 0, 2]))!)
  assert.equal(steeredBox(other, 1.5, whole).width, 800)
  assert.deepEqual(steeredBox(one, 1.5, whole), boxes[1])
  unsteered()
  assert.equal(steeredBox(one, 1.5, whole), whole)
})

test('it comes and goes softly, and nearer is nearer', () => {
  const one = film([{ id: 'near', start: 2, duration: 4 }])
  steer(one.segments[0], one.scenes!.x1, wayOf(told(() => [0, 0, 1.25], 4))!)
  const wide = (time: number) => Math.round(steeredBox(one, time, whole).width)
  assert.deepEqual([wide(1.9), wide(2), wide(4), wide(6)], [1600, 1600, 1280, 1600])
  assert.ok(wide(2.2) < 1600 && wide(2.2) > 1280)
  assert.equal(nearestBy(one, 0, 2), 1)
  assert.equal(nearestBy(one, 0, 3), 1.25)
})

test('it is of the code as it was read: without it there is none, and one looked at apart has its own', () => {
  const one = film([{ id: 'code' }])
  steer(one.segments[0], one.scenes!.x1, wayOf(told(() => [0, 0, 2]))!)
  // The code alone is another, the segment is the same.
  const without = { ...one, scenes: { x1: { name: 'x', code: 'no more' } } }
  assert.equal(steeredBox(without, 5, whole), whole)
  assert.equal(steeredBox(one, 5, whole).width, 800)
  assert.equal(steeredBox(apart(one, false), 5, whole), whole)
  const own = apart(one)
  steer(own.segments[0], own.scenes!.x1, wayOf(told(() => [0, 0, 1.6]))!)
  assert.deepEqual([Math.round(steeredBox(own, 5, whole).width), steeredBox(one, 5, whole).width], [1000, 800])
})

test('only those that are on together count together', () => {
  const five = film([0, 2, 4, 6, 8].map(start => ({ id: `row${start}`, start, duration: 2 })))
  for (const segment of five.segments) steer(segment, five.scenes!.x1, wayOf(told(() => [0, 0, 1.5], 2))!)
  assert.equal(nearestBy(five, 0, 10), 1.5)
  const two = film([{ id: 'long' }, { id: 'over', start: 4, duration: 2 }])
  for (const segment of two.segments) steer(segment, two.scenes!.x1, wayOf(told(() => [0, 0, 1.5], segment.duration))!)
  assert.deepEqual([nearestBy(two, 0, 10), nearestBy(two, 0, 3)], [2.25, 1.5])
})
