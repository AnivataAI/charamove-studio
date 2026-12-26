// How what is drawn lies over each other: on which row of the timeline, and what it takes to have it lie elsewhere.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Asked } from './commands.ts'
import type { Film, Segment } from './document.ts'
import type { Onto } from './layers.ts'
import { done } from './commands.ts'
import { newFilm, readFilm, wrongWith } from './document.ts'
import { fitsOn, laidOnto, lanesOf, layerOver, rowsFor } from './layers.ts'
import { behindAt, frontAt, onSide } from './sides.ts'
import { roomFor } from './room.ts'

const DRAWS = 'export function draw() {}'
const uses = (what: string) => `export const uses = ['${what}']\n${DRAWS}`
const plain: Film = { ...newFilm('f', ''), seconds: 20, media: { m1: { hash: 'a'.repeat(64), ext: 'png', name: 'p', kind: 'picture', bytes: 1 }, m2: { hash: 'b'.repeat(64), ext: 'wav', name: 's', kind: 'sound', bytes: 1 } }, scenes: { x1: { name: 'a', code: DRAWS }, look: { name: 'l', code: uses('picture') }, cut: { name: 'c', code: uses('before') }, anew: { name: 'n', code: uses('behind') } } }
const film = (...segments: (Partial<Asked> & { id: string })[]) => done(plain, segments.map(segment => ({ do: 'add', segment: { row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 10, ...segment } as Asked })), 'agent')
const of = (film: Film, id: string) => film.segments.find(each => each.id === id)!
const rows = (film: Film, row: 'front' | 'backdrop' = 'front') => lanesOf(film, row).map(lane => lane.map(({ id }) => id).join(' '))
const put = (film: Film, id: string, onto: Onto, now: Partial<Segment> = {}) => done(film, laidOnto(film, { ...of(film, id), ...now }, onto), 'hand')

test('those beside each other are on one row, those over each other on several', () => {
  assert.deepEqual(rows(film({ id: 'a' }, { id: 'b', start: 10 })), ['a b'])
  assert.deepEqual(rows(film({ id: 'a' }, { id: 'b', start: 2 }, { id: 'c', start: 12, duration: 8 })), ['a c', 'b'])
  // One that goes over into the next is beside it, however many there are.
  assert.deepEqual(rows(film({ id: 'a', row: 'backdrop' }, { id: 'b', row: 'backdrop', start: 9, fadeIn: 1 }, { id: 'c', row: 'backdrop', start: 18, duration: 2, fadeIn: 1 }), 'backdrop'), ['a b c'])
  // On layers of their own they are on rows of their own; one that is not used is none.
  assert.deepEqual(rows(film({ id: 'a', layer: 7 }, { id: 'b', start: 12 })), ['b', 'a'])
})

test('what lies over what: by layers, and where none is said as it always was', () => {
  const all = film({ id: 'look', scene: 'look' }, { id: 'draws', start: 1 }, { id: 'cut', scene: 'cut', start: 2 }, { id: 'anew', scene: 'anew', start: 3 })
  assert.deepEqual(frontAt(all, 5).map(({ id }) => id), ['anew', 'cut', 'look', 'draws'])
  assert.deepEqual(onSide(all, { over: of(all, 'cut'), at: 5 }).map(({ id }) => id), ['anew'])
  // Below the one that goes over the cut, it is on both its sides; above it, on neither.
  const set = done(all, [{ do: 'change', id: 'cut', set: { layer: 1 } }, { do: 'change', id: 'look', set: { layer: 2 } }], 'agent')
  assert.deepEqual(frontAt(set, 5).map(({ id }) => id), ['anew', 'draws', 'cut', 'look'])
  assert.deepEqual(onSide(set, { over: of(set, 'cut'), at: 5 }).map(({ id }) => id), ['anew', 'draws'])
  assert.deepEqual(behindAt(film({ id: 'a', row: 'backdrop', layer: 1 }, { id: 'b', row: 'backdrop', start: 3 }), 5).map(({ id }) => id), ['b', 'a'])
})

test('one taken elsewhere lies there, and the others stay as they lay', () => {
  const three = film({ id: 'a' }, { id: 'b', start: 1 }, { id: 'c', start: 2 })
  assert.deepEqual(rows(three), ['a', 'b', 'c'])
  assert.deepEqual(rows(put(three, 'a', { row: 'front', lane: 2, how: 'above' })), ['b', 'c', 'a'])
  assert.deepEqual(rows(put(three, 'c', { row: 'front', lane: 0, how: 'below' })), ['c', 'a', 'b'])
  assert.deepEqual(rows(put(three, 'c', { row: 'front', lane: 0, how: 'above' })), ['a', 'c', 'b'])
  // Where it is already nothing changes, and nothing is written.
  assert.deepEqual([laidOnto(three, of(three, 'b'), { row: 'front', lane: 0, how: 'above' }), laidOnto(three, of(three, 'b'), { row: 'front', lane: 1, how: 'on' })], [[], []])
  // The others are still whose they were, and as free.
  const moved = done(three, laidOnto(three, of(three, 'a'), { row: 'front', lane: 2, how: 'above' }), 'hand')
  assert.deepEqual([of(moved, 'a').source, of(moved, 'c').source, of(moved, 'c').locked, of(moved, 'c').layer], ['hand', 'agent', undefined, 1])
  // Beside one there is.
  const two = film({ id: 'a', duration: 5 }, { id: 'b' }, { id: 'c', start: 11 })
  assert.deepEqual([fitsOn(two, of(two, 'c'), 'front', 1), fitsOn(two, { ...of(two, 'a'), start: 3 }, 'front', 1)], [true, false])
  assert.deepEqual(rows(put(two, 'c', { row: 'front', lane: 1, how: 'on' })), ['a', 'b c'])
})

test('one goes behind everyone and before them, with what can be there', () => {
  const both = film({ id: 'a', mask: 'figures' }, { id: 'b', row: 'backdrop' })
  const behind = put(both, 'a', { row: 'backdrop', lane: 0, how: 'above' })
  assert.deepEqual([rows(behind), rows(behind, 'backdrop'), of(behind, 'a').mask], [[], ['b', 'a'], undefined])
  const front = put(behind, 'b', { row: 'front', lane: 0, how: 'on' })
  assert.deepEqual([rows(front), rows(front, 'backdrop')], [['b'], ['a']])
  const picture = { kind: 'picture', row: 'backdrop' } as Segment
  assert.deepEqual([rowsFor(plain, picture), rowsFor(plain, of(both, 'b')), rowsFor(plain, { ...of(both, 'b'), scene: 'look' })], [['backdrop'], ['front', 'backdrop'], ['front']])
})

test('what is put in lies over what is there, and a backdrop makes room only where that is asked for', () => {
  const layers = film({ id: 'a', layer: 3, duration: 5 }, { id: 'b' })
  assert.deepEqual([layerOver(layers, 'front', 2, 8), layerOver(layers, 'front', 5, 8), layerOver(layers, 'backdrop', 0, 20)], [{ layer: 3 }, {}, {}])
  const back = film({ id: 'a', row: 'backdrop' }, { id: 'b', row: 'backdrop', layer: 1 })
  const over = { ...of(back, 'a'), id: 'c', start: 5 }
  assert.deepEqual([roomFor(back, over), roomFor(back, over, [], true).map(step => 'id' in step && step.id), roomFor(back, { ...over, layer: 1 }, [], true).map(step => 'id' in step && step.id)], [[], ['a'], ['b']])
})

test('how one is laid is said only where it is not as usual, and is refused where it cannot be', () => {
  const one = film({ id: 'a', layer: 0, opacity: 1, blend: 'normal' as never, mask: 'none' })
  assert.deepEqual(Object.keys(of(one, 'a')).sort(), ['amount', 'duration', 'id', 'kind', 'row', 'scene', 'source', 'start'])
  assert.equal(film({ id: 'a', opacity: 0.5 }).version, 16)
  const set = film({ id: 'a', layer: 2, opacity: 0.4, blend: 'multiply', mask: 'm1' })
  assert.deepEqual(readFilm(structuredClone(set))!.film.segments, set.segments)
  const wrong = (more: Partial<Segment>) => wrongWith({ ...of(set, 'a'), ...more }, set)
  for (const more of [{ layer: 1.5 }, { layer: -1 }, { opacity: 1.1 }, { blend: 'burn' as never }, { mask: 'm2' }, { mask: 'x' }, { mask: '__proto__' }, { row: 'backdrop' as const, mask: 'around' }]) assert.notEqual(wrong(more), null, JSON.stringify(more))
  assert.equal(wrong({ row: 'backdrop', mask: 'm1' }), null)
  assert.match(wrongWith({ id: 's', row: 'camera', kind: 'whole', start: 0, duration: 1, amount: 1, source: 'hand', opacity: 0.5 }, set)!, /rows backdrop and front/)
  // A picture one is masked by is not taken out from under it.
  assert.throws(() => done(set, [{ do: 'media', id: 'm1', media: null }], 'hand'))
})
