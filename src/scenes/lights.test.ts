import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveFigureLight } from '@myriad-you/figure-player'
import type { Film, Segment } from '../animate/document.ts'
import { between, LIT, lightAt, lights, litBy, litOf, mostOf } from './lights.ts'

const film = (segments: Partial<Segment>[]) => ({ scenes: { a: { name: 'a', code: 'a' }, b: { name: 'b', code: 'b' }, none: { name: 'n', code: 'n' } }, segments: segments.map((each, index) => ({ id: `s${index}`, kind: 'code', row: 'backdrop', scene: 'a', start: 0, duration: 10, ...each })) }) as unknown as Film
const told = (each: number[]) => litOf(new Float32Array(Array.from({ length: 601 }, () => each).flat()))
/** Strong and red from the right; weak and blue from the left. */
const [red, blue] = [told([1, 0.5, 0.5, 0.5, 0.2, 1, 0, 1, 0, 0, 0, 0, 0]), told([1, 0, 0.5, 0, 0.2, -1, 0, 0, 0, 1, 0, 0, 0])]

test('no scene lights her before it told how, and what it told is no more than numbers', () => {
  assert.equal(lightAt(film([{}]), 1), null)
  const wild = litOf(new Float32Array([9, Number.NaN, -1, 0.5, 7, -9, 9, 2, 0, 0, 0, 0, Infinity]))
  assert.deepEqual([...wild.told], [1, 0, 0, 0.5, 1, -1, 1, 1, 0, 0, 0, 0, 0])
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
  // Half way between two from opposite sides there is no side, and all round her a light.
  assert.deepEqual([lightAt(two, 5)!.key!.strength, lightAt(two, 5)!.rim!.wrap, lightAt(two, 5)!.rim!.strength], [0, 1, 0.5])
  assert.equal(lightAt(two, 6)!.angle, 180)
  const picture = film([{}, { start: 4, duration: 6, fadeIn: 2, kind: 'image' }])
  lights.put(picture.segments[0], picture.scenes!.a, red)
  assert.ok(Math.abs(lightAt(picture, 5)!.rim!.strength - 0.25) < 1e-6)
  assert.equal(lightAt(picture, 6), null)
  // Before her one that lights nothing leaves what does.
  const front = film([{}, { row: 'front', scene: 'none' }])
  lights.put(front.segments[0], front.scenes!.a, red)
  assert.equal(lightAt(front, 5)!.angle, 0)
  // So does one that has none just now.
  const flash = film([{}, { row: 'front', scene: 'b' }])
  lights.put(flash.segments[0], flash.scenes!.a, red)
  lights.put(flash.segments[1], flash.scenes!.b, litOf(new Float32Array(Array.from({ length: 601 }, (_, at) => [at > 300 ? 1 : 0, 0, 0, 0, 0.2, -1, 0, 0, 0, 1, 0, 0, 0]).flat())))
  assert.equal(lightAt(flash, 2)!.key!.strength, 0.8)
  assert.equal(lightAt(flash, 2)!.angle, 0)
  assert.equal(lightAt(flash, 8)!.angle, 180)
})

test('what the light goes by is another when a moment of it may be', () => {
  lights.clear()
  const one = film([{ start: 2, duration: 4 }])
  assert.equal(litBy(one), '')
  lights.put(one.segments[0], one.scenes!.a, red)
  const by = litBy(one)
  assert.notEqual(by, '')
  assert.equal(litBy({ ...one }), by)
  assert.equal(litBy({ ...one, segments: [] }), '')
  assert.notEqual(litBy({ ...one, segments: [...one.segments, { id: 'p', kind: 'image', row: 'backdrop', start: 3, duration: 1 } as Segment] }), by)
  lights.put(one.segments[0], one.scenes!.a, blue)
  assert.notEqual(litBy(one), by)
})

test('from one light to another by shares, and what is not there has no colour', () => {
  const [a, b] = [resolveFigureLight({ angle: 180, key: { strength: 1, color: [1, 0, 0] } }), resolveFigureLight({ angle: 90, key: { strength: 0.5, color: [0, 0, 1] }, rim: { strength: 1, color: [0, 1, 0] } })]
  const half = between(a, b, 0.5)
  assert.deepEqual([half.keyStrength, half.keyColor, half.rimStrength, half.rimColor], [0.75, [0.5, 0, 0.5], 0.5, [0, 1, 0]])
  assert.ok(Math.abs(half.towardX + Math.SQRT1_2) < 1e-6 && Math.abs(half.towardY + Math.SQRT1_2) < 1e-6)
  assert.deepEqual({ ...between(a, b, 0), towardX: 0 }, b)
})
