import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from '../animate/document.ts'
import { LIT, lightAt, lights, litOf, mostOf } from './lights.ts'

const film = (segments: Partial<Segment>[]) => ({ scenes: { a: { name: 'a', code: 'a' }, b: { name: 'b', code: 'b' }, none: { name: 'n', code: 'n' } }, segments: segments.map((each, index) => ({ id: `s${index}`, kind: 'code', row: 'backdrop', scene: 'a', start: 0, duration: 10, ...each })) }) as unknown as Film
const told = (each: number[]) => litOf(new Float32Array(Array.from({ length: 601 }, () => each).flat()))
/** Strong and red from the right; weak and blue from the left. */
const [red, blue] = [told([1, 0.5, 0.5, 0.5, 1, 0, 1, 0, 0, 0, 0, 0]), told([0.5, 0, 0.5, 0, -1, 0, 0, 0, 1, 0, 0, 0])]

test('no scene lights her before it told how, and what it told is no more than numbers', () => {
  assert.equal(lightAt(film([{}]), 1), null)
  const wild = litOf(new Float32Array([9, Number.NaN, -1, 0.5, -9, 9, 2, 0, 0, 0, 0, Infinity]))
  assert.deepEqual([...wild.told], [1, 0, 0, 0.5, -1, 1, 1, 0, 0, 0, 0, 0])
  assert.equal(wild.told.length, LIT)
  assert.deepEqual(mostOf(red), { strength: 1, shade: 0.5, rim: 0.5, tint: 0.5 })
})

test('she is lit from where it says, while it is on', () => {
  const one = film([{ start: 2, duration: 4 }])
  lights.put(one.segments[0], one.scenes!.a, red)
  assert.equal(lightAt(one, 1.9), null)
  assert.equal(lightAt(one, 6), null)
  const light = lightAt(one, 3)!
  assert.deepEqual([light.angle, light.rim!.strength, light.rim!.color], [0, 0.5, [1, 0, 0]])
})

test('a backdrop that comes over another brings its light with it, or none', () => {
  const two = film([{}, { start: 4, duration: 6, fadeIn: 2, scene: 'b' }])
  lights.put(two.segments[0], two.scenes!.a, red)
  lights.put(two.segments[1], two.scenes!.b, blue)
  assert.ok(Math.abs(lightAt(two, 5)!.key!.strength! - 0.6) < 1e-6)
  assert.equal(lightAt(two, 6)!.angle, 180)
  const picture = film([{}, { start: 4, duration: 6, fadeIn: 2, kind: 'image' }])
  lights.put(picture.segments[0], picture.scenes!.a, red)
  assert.ok(Math.abs(lightAt(picture, 5)!.rim!.strength - 0.25) < 1e-6)
  assert.equal(lightAt(picture, 6), null)
  // Before her one that lights nothing leaves what does.
  const front = film([{}, { row: 'front', scene: 'none' }])
  lights.put(front.segments[0], front.scenes!.a, red)
  assert.equal(lightAt(front, 5)!.angle, 0)
})
