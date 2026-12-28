// A figure that goes somewhere while it is seen: where it stands, how a shot goes after it, and what is turned with it.

import type { Drawn } from './camera.ts'
import type { Changes } from './changing.ts'
import type { Film, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { faceIn, halvesOf, highAt, viewAt } from './camera.ts'
import { filmOf, plainOf, seenOf, standing } from './cast.ts'
import { changedFrom } from './changes.ts'
import { done } from './commands.ts'
import { endOf, newFilm, readFilm } from './document.ts'
import { swung } from './entrances.ts'
import { boundsOf, turnedBack, turnedTo } from './turned.ts'

const figure = { key: 'k', package: 'p', name: 'n' }
const her: Drawn = { size: { width: 1000, height: 1000 }, face: { x: 400, y: 100, width: 200, height: 200 } }
const walk: Changes = { x: [{ at: 0, value: 0.2, ease: 'even' }, { at: 10, value: 0.8 }] }
const plain: Film = { ...newFilm('f', ''), figure, seconds: 10, stand: { x: 0.5, y: 1, size: 1 } }
const seen = (more: Partial<Segment> = {}, film = plain): Film => done(film, [{ do: 'add', segment: { id: 'v', row: 'show', kind: 'on', start: 0, duration: 10, ...more } }], 'hand')
const near = (value: number, wanted: number, by = 0.002) => assert.ok(Math.abs(value - wanted) <= by, `${value} is not ${wanted}`)

test('they stand where that is set at moments, and else as in the film', () => {
  const film = seen({ keys: walk })
  assert.deepEqual([0, 5, 10].map(time => standing(film, time).stand), [0.2, 0.5, 0.8].map(x => ({ x, y: 1, size: 1 })))
  assert.equal(plainOf(standing(film, 5)), film)
  assert.equal(standing(film, 5), standing(film, 5))
  assert.equal(standing(standing(film, 2), 5).stand.x, 0.5)
  assert.deepEqual([film.version, seen({ stand: { x: 0.1, y: 1, size: 1 } }).version < 25, readFilm(structuredClone(film))!.film.segments[0].keys], [25, true, walk])
  // As in the film again, they go nowhere.
  const [again] = done(film, [{ do: 'change', id: 'v', set: { stand: undefined } }], 'hand').segments
  assert.equal(again.keys, undefined)
})

test('they are as much there as is set, and coming or going besides', () => {
  const film = seen({ fadeIn: 2, keys: { opacity: [{ at: 0, value: 0.5 }] } })
  assert.deepEqual([1, 5].map(time => seenOf(film, undefined, time)), [0.25, 0.5])
  assert.equal(seenOf(seen({ opacity: 0.3 }), undefined, 5), 0.3)
  assert.throws(() => seen({ keys: { gain: [{ at: 0, value: 1 }] } }), /what changes here is x, y, size, angle, opacity, dim$/)
  assert.throws(() => seen({ keys: { size: [{ at: 0, value: 9 }] } }), /0.05 to 5/)
})

test('a near shot goes after them, so that they stay where they are in it; the whole one stays', () => {
  const film = seen({ keys: { x: [{ at: 0, value: 0.35, ease: 'even' }, { at: 10, value: 0.65 }] } })
  const shot = (kind: string) => done(film, [{ do: 'add', segment: { id: 'c', row: 'camera', kind, start: 0, duration: 10 } }], 'hand')
  const [whole, close] = [shot('whole'), shot('bust')]
  assert.equal(viewAt(whole, 5, her).width, 1920)
  const across = (time: number) => {
    const [view, face] = [viewAt(close, time, her), faceIn(standing(close, time), her)!]
    return (face.x + face.width / 2 - view.x) / view.width
  }
  near(viewAt(close, 2, her).width, viewAt(close, 8, her).width, 0.01)
  for (const time of [0, 2, 5, 8, 10]) near(across(time), 0.5, 0.03)
  // Cut in two, what is seen there goes on from where it was.
  const halves = halvesOf(close, her, close.segments[1], 0.5)
  const cut = done(close, [{ do: 'split', id: 'c', at: 5, her }], 'hand')
  assert.ok(halves.length === 2)
  for (const time of [4.999, 5.001, 7]) near(viewAt(cut, time, her).x, viewAt(close, time, her).x, 2)
})

test('one who comes on from outside is in a near shot once they are there, and cut at the picture’s side it goes on as it did', () => {
  const close = (keys: Changes, kind = 'bust', more = {}) => done(seen({ keys }), [{ do: 'add', segment: { id: 'c', row: 'camera', kind, start: 0, duration: 10, ...more } }], 'hand')
  const face = (film: Film, time: number) => { const [view, face] = [viewAt(film, time, her), faceIn(standing(film, time), her)!]; return (face.x + face.width / 2 - view.x) / view.width }
  for (const from of [-0.2, 1.2]) for (const kind of ['waist', 'bust', 'close']) near(face(close({ x: [{ at: 0, value: from }, { at: 5, value: 0.5 }] }, kind), 9), 0.5, 0.01)
  for (const more of [{}, { move: 'in', amount: 0.4 }, { move: 'out', amount: 0.4 }]) {
    const film = close({ x: [{ at: 0, value: 0.5 }, { at: 5, value: 0.95 }, { at: 10, value: 0.5 }], size: [{ at: 0, value: 1 }, { at: 10, value: 1.2 }] }, 'bust', more)
    const cut = done(film, [{ do: 'split', id: 'c', at: 3, her }], 'hand')
    for (const time of [2.9, 3.1, 5, 9]) for (const name of ['x', 'width'] as const) near(viewAt(cut, time, her)[name], viewAt(film, time, her)[name], 40)
  }
})

test('cut while they go fast, a shot and the time they are seen go on as they were', () => {
  const film = seen({ keys: { x: [{ at: 4, value: 0.35, ease: 'even' }, { at: 6, value: 0.65 }] } })
  const close = done(film, [{ do: 'add', segment: { id: 'c', row: 'camera', kind: 'bust', start: 0, duration: 10 } }], 'hand')
  for (const id of ['c', 'v']) {
    const cut = done(close, [{ do: 'split', id, at: 5, her }], 'hand')
    for (const time of [4, 4.6, 4.999, 5.001, 5.4, 8]) near(viewAt(cut, time, her).x, viewAt(close, time, her).x, 2)
  }
})

test('growing, they are drawn as large as they get in the shot, once', () => {
  const film = seen({ keys: { size: [{ at: 0, value: 0.5 }, { at: 5, value: 1.5 }, { at: 10, value: 1 }] } })
  assert.deepEqual([1, 5, 9].map(time => highAt(film, time, her, 100)), [150, 150, 150])
})

test('turned and mirrored, a place on them is found and found back, and their face is there', () => {
  const film = { ...plain, stand: { x: 0.5, y: 1, size: 1, angle: 90, flip: true } }
  const at = turnedTo(film, { x: 860, y: 340 })
  near(at.x, 960 + 200)
  near(at.y, 540 + 100)
  const back = turnedBack(film, at)
  near(back.x, 860)
  near(back.y, 340)
  const face = faceIn(film, her)!
  near(face.x + face.width / 2, 960 + 540 - 216)
  near(face.y + face.height / 2, 540)
  const box = boundsOf(film, { x: 760, y: 140, width: 400, height: 800 })
  near(box.width, 800)
  near(box.height, 400)
  const there = { x: 1, y: 2, width: 3, height: 4 }
  assert.equal(boundsOf(plain, there), there)
})

test('mirrored, they come in the way they go, and what lit them from one side does from the other', () => {
  const [way, mirrored] = [{}, { stand: { ...plain.stand, flip: true } }].map(more => filmOf(seen({ enter: 'left', ...more }), undefined))
  const [a, b] = [way, mirrored].map(film => swung(film, 0.2)!)
  assert.ok(a.headYaw! > 0)
  assert.equal(b.headYaw, -a.headYaw!)
  assert.equal(b.bodyLift ?? 0, a.bodyLift ?? 0)
  assert.equal(changedFrom(way, mirrored), 0)
  // Looked at at another time it is the same film.
  const twice = done(seen({ duration: 5 }), [{ do: 'add', segment: { id: 'w', row: 'show', kind: 'on', start: 5, duration: 5, stand: { ...plain.stand, flip: true } } }], 'hand')
  assert.equal(changedFrom(standing(twice, 4), standing(twice, 6)), Infinity)
  const all = { ...plain, stand: { ...plain.stand, flip: true } }
  assert.equal(changedFrom(all, seen({ stand: plain.stand }, all)), 0)
  const [still, moved] = [seen(), seen({ keys: walk })]
  assert.equal(changedFrom(still, moved), Infinity)
})

test('seen in two, they go on as they went', () => {
  const film = done(seen({ keys: walk }), [{ do: 'split', id: 'v', at: 4 }], 'hand')
  assert.deepEqual(film.segments.map(segment => [segment.start, endOf(segment)]), [[0, 4], [4, 10]])
  for (const time of [1, 3.99, 4.01, 7]) near(standing(film, time).stand.x, 0.2 + 0.06 * time)
})

test('time put in or taken out moves what comes after it, and what is there by then stays so', () => {
  const walk = { x: [{ at: 0, value: 0.2 }, { at: 2, value: 0.4 }, { at: 8, value: 0.8 }], y: [{ at: 9, value: 1.2 }] }
  const film = seen({ keys: walk })
  const visit = (film: Film) => film.segments.find(({ row }) => row === 'show')!
  const longer = done(film, [{ do: 'insert', at: 5, seconds: 3 }], 'hand')
  assert.deepEqual([visit(longer).duration, visit(longer).keys!.x!.map(({ at }) => at), visit(longer).keys!.y![0].at], [13, [0, 2, 5, 8, 11], 12])
  // As it was until then, waiting there, and on from there; without it again as it was all along.
  for (const [at, was] of [[1, 1], [2, 2], [5.5, 5], [7.9, 5], [11, 8]]) near(standing(longer, at).stand.x, standing(film, was).stand.x, 0.001)
  const even = seen({ keys: { x: [{ at: 0, value: 0.2, ease: 'even' }, { at: 8, value: 0.8 }] } })
  const back = done(even, [{ do: 'insert', at: 5, seconds: 3 }, { do: 'excise', from: 5, to: 8 }], 'hand')
  for (const at of [1, 4.9, 5, 5.1, 7, 9]) near(standing(back, at).stand.x, standing(even, at).stand.x, 0.001)
  const most = seen({ keys: { x: Array.from({ length: 500 }, (_, index) => ({ at: index * 0.02, value: index % 2 })) } })
  assert.ok(visit(done(most, [{ do: 'excise', from: 7, to: 7.5 }], 'hand')).keys!.x!.length > 470)
  const shorter = done(film, [{ do: 'excise', from: 3, to: 6 }], 'hand')
  for (const [at, was] of [[1, 1], [2.9, 2.9], [3.01, 6.01], [6, 9]]) near(standing(shorter, at).stand.x, standing(film, was).stand.x, 0.02)
  // Cut there, each half has its own.
  const cut = done(film, [{ do: 'split', id: visit(film).id, at: 4 }, { do: 'insert', at: 4, seconds: 1 }], 'hand')
  near(standing(cut, 5.5).stand.x, standing(film, 4.5).stand.x, 0.001)
})
