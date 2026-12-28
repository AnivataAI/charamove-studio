// How what is drawn lies over each other: on which row of the timeline, and what it takes to have it lie elsewhere.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Asked, Step } from './commands.ts'
import type { Film, Segment } from './document.ts'
import type { Onto } from './layers.ts'
import { done } from './commands.ts'
import { newFilm, readFilm, wrongWith } from './document.ts'
import { fitsOn, laidOnto, lanesOf, layerOver, ontoAt, rowsFor } from './layers.ts'
import { FilmStore } from './filmStore.ts'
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
  assert.deepEqual([rowsFor(plain, picture), rowsFor(plain, of(both, 'b')), rowsFor(plain, { ...of(both, 'b'), scene: 'look' })], [['front', 'backdrop'], ['front', 'backdrop'], ['front']])
})

test('what is put in lies over what is there, and a backdrop makes room only where that is asked for', () => {
  const layers = film({ id: 'a', layer: 3, duration: 5 }, { id: 'b' })
  const put = (row: 'front' | 'backdrop', start: number, end: number, id?: string) => layerOver(layers, { row, kind: 'code', scene: 'x1', start, duration: end - start, ...(id ? { id } : {}) })
  assert.deepEqual([put('front', 2, 8), put('front', 5, 8), put('backdrop', 0, 20)], [{ layer: 3 }, {}, {}])
  // One that begins later, or as soon and is after it, would be over it on its layer; one that is new is after all.
  assert.deepEqual([layerOver(layers, of(layers, 'a')), put('front', 6, 9)], [{ layer: 1 }, {}])
  const later = film({ id: 'a', start: 5 }, { id: 'b', start: 0 })
  assert.deepEqual([layerOver(later, { row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 20 }), layerOver(later, { row: 'front', kind: 'code', scene: 'cut', start: 0, duration: 20 })], [{ layer: 1 }, {}])
  // What makes the picture anew does not do away with what is there, wherever that is; and what draws nothing is over none.
  assert.deepEqual([layerOver(layers, { row: 'front', kind: 'code', scene: 'anew', start: 0, duration: 20 }), layerOver({ ...later, scenes: { ...later.scenes, x1: { name: 'way', code: 'export function camera() {}' } } }, { row: 'front', kind: 'code', scene: 'cut', start: 0, duration: 20 })], [{}, {}])
  const back = film({ id: 'a', row: 'backdrop' }, { id: 'b', row: 'backdrop', layer: 1 })
  const over = { ...of(back, 'a'), id: 'c', start: 5 }
  assert.deepEqual([roomFor(back, over), roomFor(back, over, [], true).map(step => 'id' in step && step.id), roomFor(back, { ...over, layer: 1 }, [], true).map(step => 'id' in step && step.id)], [[], ['a'], ['b']])
})

test('dragged aside it stays on its row wherever it was taken, and up or down it goes over, under or on another', () => {
  // Two on one row over another: rows are 26 high.
  const three = film({ id: 'a', layer: 1, duration: 5 }, { id: 'b', layer: 1, start: 10, duration: 5 }, { id: 'c', duration: 5 }, { id: 'back', row: 'backdrop' })
  const lanes = [{ row: 'front', lane: 1 }, { row: 'front', lane: 0 }, { row: 'backdrop', lane: 0 }].map((lane, index) => ({ ...lane, top: 100 + 26 * index, high: 26 }) as Parameters<typeof ontoAt>[2][number])
  const at = (id: string, y: number, now: Partial<Segment> = {}) => { const onto = ontoAt(three, { ...of(three, id), ...now }, lanes, y); return onto && `${onto.row} ${onto.lane} ${onto.how}` }
  assert.deepEqual([at('a', 113), at('a', 102), at('a', 124)], [undefined, 'front 1 above', 'front 1 below'])
  assert.deepEqual([at('a', 139), at('a', 139, { start: 6 }), at('c', 139), at('c', 127)], ['front 0 below', 'front 0 on', undefined, undefined])
  assert.deepEqual([at('a', 178), at('c', 60), at('back', 60)], ['backdrop 0 below', 'front 1 above', 'front 1 above'])
  // Taken out by another meanwhile it lies nowhere.
  assert.equal(ontoAt(three, { ...of(three, 'a'), id: 'gone' }, lanes, 102), undefined)
  // Only behind everyone: over them all there is a row for it.
  const behind = film({ id: 'back', row: 'backdrop' })
  assert.deepEqual(ontoAt(behind, of(behind, 'back'), [{ row: 'backdrop', lane: 0, top: 100, high: 26 }], 90), { row: 'front', lane: 0, how: 'on', by: -13 })
})

test('what is masked by the figures lies under what goes over a cut, which has each side by its own', () => {
  const one = film({ id: 'cut', scene: 'cut' }, { id: 'petals', start: 1, mask: 'around' }, { id: 'plain', start: 1 })
  assert.deepEqual([frontAt(one, 5).map(({ id }) => id), onSide(one, { over: of(one, 'cut'), at: 5 }).map(({ id }) => id)], [['petals', 'cut', 'plain'], ['petals']])
})

test('an AI takes back its own change and what lies over what is as it was', () => {
  const by = { source: 'agent', id: 1 } as const
  const store = new FilmStore(film({ id: 'under', row: 'backdrop' }, { id: 'over', row: 'backdrop' }, { id: 'last', row: 'backdrop' }))
  const seen = () => behindAt(store.film, 5).map(({ id }) => id)
  for (const steps of [[{ do: 'change', id: 'under', set: { opacity: 0.5 } }], [{ do: 'remove', id: 'over' }], [{ do: 'remove', id: 'under' }, { do: 'remove', id: 'over' }]] as Step[][]) {
    store.perform(steps, { by, label: 'x' })
    store.undoOwn(by)
    assert.deepEqual(seen(), ['under', 'over', 'last'])
  }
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
