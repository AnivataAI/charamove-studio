import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveFigureLight } from '@myriad-you/figure-player'
import type { Film, Segment } from '../animate/document.ts'
import { filmOf } from '../animate/cast.ts'
import { between, LIT, lightAt, lightingOf, lights, litApart, litOf, mostOf } from './lights.ts'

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

test('of several before her the light goes by layer and beginning, not by what they do to the picture', () => {
  const two = film([{ row: 'front' }, { row: 'front', scene: 'people', start: 1 }])
  two.scenes!.people = { name: 'p', code: "export const uses = ['people']" }
  lights.put(two.segments[0], two.scenes!.a, red)
  lights.put(two.segments[1], two.scenes!.people, blue)
  assert.equal(lightAt(two, 5)!.angle, 180)
  // Of two that begin at once the later in the film.
  const both = { ...two, segments: [two.segments[1], two.segments[0]].map(segment => ({ ...segment, start: 0 })) }
  lights.put(both.segments[1], two.scenes!.a, red)
  lights.put(both.segments[0], two.scenes!.people, blue)
  assert.deepEqual([lightAt(both, 5)!.angle, lightAt({ ...both, segments: [...both.segments].reverse() }, 5)!.angle], [0, 180])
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
  // One drawn by code that lights nothing leaves what does: it may be see-through. So does a picture that is only blended in.
  const clear = film([{}, { start: 4, duration: 6, scene: 'none' }])
  lights.put(clear.segments[0], clear.scenes!.a, red)
  assert.equal(lightAt(clear, 6)!.angle, 0)
  const blended = film([{}, { start: 4, duration: 6, kind: 'picture', blend: 'screen' }])
  lights.put(blended.segments[0], blended.scenes!.a, red)
  assert.equal(lightAt(blended, 6)!.angle, 0)
  // The higher layer counts, whichever begins first, by how much there is of it.
  const layers = film([{ layer: 1, opacity: 0.5 }, { start: 4, duration: 6, scene: 'b' }])
  lights.put(layers.segments[0], layers.scenes!.a, red)
  lights.put(layers.segments[1], layers.scenes!.b, blue)
  assert.deepEqual(lightAt(layers, 6)!.key!.strength, 0)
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
  // A backdrop's that is out just now is dark, and a weak one is as weak as it says.
  const strobe = film([{}, { scene: 'b' }])
  lights.put(strobe.segments[0], strobe.scenes!.a, red)
  lights.put(strobe.segments[1], strobe.scenes!.b, lights.of(flash, flash.segments[1])!)
  assert.equal(lightAt(strobe, 2)?.key?.strength ?? 0, 0)
  const weak = film([{}])
  lights.put(weak.segments[0], weak.scenes!.a, told([0.02, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0]))
  assert.ok(Math.abs(lightAt(weak, 5)!.key!.strength! - 0.016) < 1e-6)
})

test('where two films are lit otherwise', () => {
  lights.clear()
  const one = film([{ start: 2, duration: 4 }])
  const apart = (a: typeof one, b: typeof one) => litApart(lightingOf(a), lightingOf(b)).map(({ from, to }) => [from, to])
  const image = { id: 'p', kind: 'image', row: 'backdrop', start: 3, duration: 1 } as Segment
  // Nothing lights her in either.
  assert.deepEqual(apart(one, { ...one, segments: [...one.segments, image] }), [])
  const before = lightingOf(one)
  lights.put(one.segments[0], one.scenes!.a, red)
  assert.deepEqual(litApart(before, lightingOf(one)).map(({ from }) => from), [2])
  assert.deepEqual(apart(one, { ...one }), [])
  assert.deepEqual(apart(one, { ...one, segments: [] }), [[2, 6]])
  assert.deepEqual(apart(one, { ...one, segments: [...one.segments, image] }), [[3, 4]])
  // Told anew, but the same.
  const again = { ...one, segments: [{ ...one.segments[0] }] }
  lights.put(again.segments[0], again.scenes!.a, { told: red.told.slice() })
  assert.deepEqual(apart(one, again), [])
  lights.put(again.segments[0], again.scenes!.a, blue)
  assert.equal(apart(one, again).length, 2)
})

test('from one light to another by shares, and what is not there has no colour', () => {
  const [a, b] = [resolveFigureLight({ angle: 180, key: { strength: 1, color: [1, 0, 0] } }), resolveFigureLight({ angle: 90, key: { strength: 0.5, color: [0, 0, 1] }, rim: { strength: 1, color: [0, 1, 0] } })]
  const half = between(a, b, 0.5)
  // Twice as much of the one as of the other; a quarter turn apart, there is less of a side to it.
  const near = (one: number[], other: number[]) => assert.ok(one.every((value, at) => Math.abs(value - other[at]) < 1e-6), `${one} ${other}`)
  near([half.keyStrength, ...half.keyColor, half.rimStrength, ...half.rimColor], [0.75 * Math.SQRT1_2, 2 / 3, 0, 1 / 3, 0.5, 0, 1, 0])
  assert.ok(Math.abs(half.towardX + Math.SQRT1_2) < 1e-6 && Math.abs(half.towardY + Math.SQRT1_2) < 1e-6)
  near(Object.values(between(a, b, 0)).flat(), Object.values(b).flat())
})

test('a light for one figure alone is on that one', () => {
  const figure = { key: 'k', package: 'p', name: 'n' }
  const both = { ...film([{}, { row: 'front', scene: 'b', only: 'c2' }]), figure, others: [{ id: 'c2', figure, stand: { x: 0.5, y: 1, size: 1 }, seed: 1 }] } as unknown as Film
  lights.put(both.segments[0], both.scenes!.a, red)
  lights.put(both.segments[1], both.scenes!.b, blue)
  const [first, second] = [filmOf(both, undefined), filmOf(both, 'c2')]
  assert.deepEqual([lightAt(first, 5)!.angle, lightAt(second, 5)!.angle, lightingOf(first).size, lightingOf(second).size], [0, 180, 1, 2])
  // What goes over a cut is for everyone.
  const over = { ...both, scenes: { ...both.scenes, b: { name: 'b', code: "export const uses = ['before', 'after']" } } } as Film
  lights.put(over.segments[1], over.scenes!.b, blue)
  assert.equal(lightAt(filmOf(over, undefined), 5)!.angle, 180)
})
