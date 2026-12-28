// Where the cut under a transition is, and when each of its sides is looked at.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from './document.ts'
import { usesOf } from '../scenes/uses.ts'
import { done } from './commands.ts'
import { newFilm, readFilm } from './document.ts'
import { sceneIn } from './sceneSteps.ts'
import { alsoAt, cutNear, cutOf, cutUnder, drawnOn, frontAt, isOnThem, maskFor, onlyOf, seenAt, sidesOf } from './sides.ts'

const plain = { ...newFilm('f', ''), seconds: 20 } as Film
const code = (uses: string) => `export const uses = ${uses}\nexport function draw() {}`

test('what a scene works on is read from its one line', () => {
  assert.deepEqual(usesOf(code("['after', 'before']")), ['before', 'after'])
  assert.deepEqual(usesOf(code("'picture'")), ['picture'])
  assert.deepEqual(usesOf(code("[\n  'behind', // so\n  \"people\",\n]")), ['behind', 'people'])
  for (const none of ['export function draw() {}', "// export const uses = ['picture']", code('[]'), "const uses = ['picture']"]) assert.deepEqual(usesOf(none), [])
})

test('a transition put in goes over the cut near by, and each side is looked at next to it', () => {
  const backdrop = (film: Film, name: string, at: number) => done(film, sceneIn(film, { name, code: 'export function draw() {}' }, 'backdrop', at).steps, 'hand')
  const two = backdrop(backdrop(plain, 'one', 0), 'two', 8)
  assert.deepEqual([cutNear(two, 7, 1.5), cutNear(two, 5, 1.5), cutNear(two, 0.2, 1.5)], [8, null, null])
  const over = sceneIn(two, { name: 'over', code: code("['before', 'after']") }, 'front', 7, true)
  const film = done(two, over.steps, 'hand')
  const segment = film.segments.find(({ id }) => id === over.id)!
  assert.deepEqual([segment.start, segment.duration, cutOf(film, segment)], [7.5, 1, 8])
  assert.deepEqual(sidesOf(film, segment, 7.7), { before: 7.7, after: 8 })
  assert.deepEqual(sidesOf(film, segment, 8.2), { before: 7.999, after: 8.2 })
  assert.deepEqual([alsoAt(film, 7.7), alsoAt(film, 8.2), alsoAt(film, 9)], [[8], [7.999], []])
  // A look that was on before it lies over it all the same.
  const look = sceneIn(film, { name: 'look', code: code("['picture']") }, 'front', 0)
  assert.deepEqual(frontAt(done(film, look.steps, 'hand'), 7.7).map(({ id }) => id), [over.id, look.id])
  // With nothing under it, its middle.
  const alone = done(plain, sceneIn(plain, { name: 'x', code: code("['before']") }, 'front', 5, true).steps, 'hand')
  assert.deepEqual([cutUnder(alone, alone.segments[0]), cutOf(alone, alone.segments[0])], [null, 5])
  // One film has such a scene, and one does not: only the first is new.
  assert.deepEqual([film.version, two.version, readFilm(structuredClone(film))!.film.version], [16, 15, 16])
})

test('one for one figure goes with them, is on them where it has only the picture to go by, and is new', () => {
  const figure = { key: 'k', package: 'p', name: 'n' }
  const two = done({ ...plain, figure, stand: plain.stand }, [{ do: 'join', id: 'c2', figure, stand: plain.stand }, { do: 'join', id: 'c3', figure, stand: plain.stand }], 'hand')
  const put = (film: Film, uses: string, only?: string) => {
    const { id, steps } = sceneIn(film, { name: 'x', code: uses ? code(uses) : 'export function draw() {}' }, 'front', 0)
    return { id, film: done(film, [...steps, ...(only ? [{ do: 'change' as const, id, set: { only } }] : [])], 'hand') }
  }
  const of = ({ id, film }: ReturnType<typeof put>) => { const segment = film.segments.find(each => each.id === id)!; return [onlyOf(film, segment), maskFor(film, segment), film.version] }
  assert.deepEqual([put(two, "['picture']"), put(two, "['picture']", 'c2'), put(two, "['picture', 'people']", 'c1'), put(two, '', 'c3'), put(two, "['before']", 'c2')].map(of), [[undefined, undefined, 16], ['c2', 'figures', 18], ['c1', undefined, 18], ['c3', undefined, 18], [undefined, undefined, 18]])
  assert.equal(done(two, [{ do: 'scene', id: 'x9', scene: { name: 'e', code: code("['each']") } }], 'hand').version, 18)
  assert.throws(() => put(two, '', 'c4'), /only must be one of the film’s figures: c1, c2, c3/)
  const { id, film } = put(two, '', 'c2')
  assert.equal(readFilm(structuredClone(film))!.film.segments.find(each => each.id === id)!.only, 'c2')
  // One set for all of them lies where one that says nothing does, and what is seen on one is told from what is seen on all.
  const looks = put(two, "['picture']")
  const segment = looks.film.segments.find(each => each.id === looks.id)!
  assert.equal(onlyOf(looks.film, { ...segment, only: 'all' }), undefined)
  assert.deepEqual([undefined, 'm1', 'around'].map(mask => isOnThem(looks.film, { ...segment, only: 'c2', mask })), [true, true, false])
  const only = (film: Film) => film.segments.find(each => each.id === id)?.only
  assert.equal(only(done(film, [{ do: 'change', id, set: { only: 'all' } }], 'hand')), undefined)
  assert.equal(only(done(film, [{ do: 'change', id, set: { row: 'backdrop' } }], 'hand')), undefined)
  // They go out of the film, and it with them; the first gone, the second is the first.
  assert.deepEqual([film.segments.some(each => each.id === id), done(film, [{ do: 'leave', who: 'c2' }], 'hand').segments.some(each => each.id === id), only(done(film, [{ do: 'leave', who: 'c3' }], 'hand')), only(done(film, [{ do: 'leave', who: undefined }], 'hand'))], [true, false, 'c2', 'c1'])
})

test('a segment is seen at its end while a side of a cut shows it', () => {
  const one = { start: 2, duration: 3 } as Segment
  assert.deepEqual([seenAt(one, 3, []), seenAt(one, 6, []), seenAt(one, 6, [4.999]), seenAt(one, 1, [2])], [3, null, 4.999, 2])
})

test('where one backdrop ends and the next begins is one cut, with the next on after it', () => {
  // 0.111 + 0.7 is a hair less than 0.811.
  const film = { ...plain, segments: [{ row: 'backdrop', start: 0.111, duration: 0.7 }, { row: 'backdrop', start: 0.811, duration: 5 }] } as unknown as Film
  assert.ok(0.111 + 0.7 < 0.811)
  assert.equal(cutOf(film, { row: 'front', start: 0.111, duration: 1 } as Segment), 0.811)
})

test('a picture before everyone is no scene on a side of a cut, and a small one that comes or goes behind makes none', () => {
  const picture = { hash: 'a'.repeat(64), ext: 'png', name: 'a', kind: 'picture', bytes: 1, width: 100, height: 100 } as const
  const put = (film: Film, segment: object) => done(film, [{ do: 'add', segment: { kind: 'picture', media: 'm1', start: 0, duration: 20, ...segment } as never }], 'hand')
  const place = { x: 0.5, y: 0.5, size: 0.3 }
  const two = put(put(put({ ...plain, media: { m1: picture } }, { row: 'backdrop', duration: 8 }), { row: 'backdrop', start: 8, duration: 12 }), { row: 'backdrop', start: 7.8, duration: 3, layer: 1, place })
  const under = put(done(two, sceneIn(two, { name: 'look', code: code("['picture']") }, 'front', 0).steps, 'hand'), { row: 'front', place })
  const over = sceneIn(under, { name: 'over', code: code("['before', 'after']") }, 'front', 7.9, true)
  const film = done(done(under, over.steps, 'hand'), [{ do: 'change', id: over.id, set: { layer: 9 } }], 'hand')
  const segment = film.segments.find(({ id }) => id === over.id)!
  assert.equal(cutOf(film, segment), 8)
  assert.deepEqual(drawnOn(film, { over: segment, at: 8 }).map(({ kind }) => kind), ['code'])
})
