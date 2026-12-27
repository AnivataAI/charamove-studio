// Where a place of the picture is seen, and what to set for one that is seen there.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from '../animate/document.ts'
import { done } from '../animate/commands.ts'
import { newFilm } from '../animate/document.ts'
import { onScreen, type View } from '../animate/lens.ts'
import { groundAt, behindIn, goingWith, type Ground, placeFor, placeNow, type PlaceParam, seenAt, shotOf } from './placed.ts'
import { isPlace, isWithin, placeOn } from './places.js'
import { wrongValue, wrongValues } from './params.ts'

const frame = { width: 1920, height: 1080, fps: 30 } as Film['frame']
const near = (one: number, other: number, within: number) => assert.ok(Math.abs(one - other) <= within, `${one} is not ${other}`)
const VIEWS: View[] = [
  { x: 0, y: 0, width: 1920, height: 1080 },
  { x: 700, y: 120, width: 640, height: 360 },
  { x: 500, y: 200, width: 960, height: 540, roll: 12, behind: { x: 300, y: 150, width: 1300, height: 731.25 } },
]
const spot: PlaceParam = { key: 'spot', name: 'spot', kind: 'point', value: { x: 0.5, y: 0.5 } }
const face = { x: 800, y: 300, width: 200, height: 240 }
const grounds = VIEWS.flatMap((view): Ground[] => [
  { front: true, frame, view, shot: shotOf(view, frame), faces: { c1: face } },
  { front: false, frame, view: behindIn(view), shot: null, faces: { c1: face } },
])

test('what is filmed is seen as the camera shows it, however it is near or leans', () => {
  for (const view of VIEWS) {
    const [value, size] = [{ x: 0.4, y: 0.35, width: 0.1, height: 0.2 }, { x: 0.4 * 1920, y: 0.35 * 1080, width: 192, height: 216 }]
    const [on, seen] = [placeOn(value, frame, shotOf(view, frame))!, onScreen(view, size, frame)]
    for (const name of ['x', 'y', 'width', 'height'] as const) near(on[name]!, seen[name], 1e-6)
  }
})

test('put where it is seen, it is seen there: of the picture or beside a face, before the camera or behind', () => {
  for (const ground of grounds) for (const whom of [undefined, 'c1']) for (const on of [{ x: 1200, y: 300 }, { x: 300, y: 500, width: 400, height: 250 }]) {
    const seen = seenAt(placeFor(on, ground, whom)!, ground)!
    // Kept to so many digits, it is there by less than a pixel.
    for (const [name, value] of Object.entries(on)) near(seen[name as 'x'], value, 0.6)
  }
  assert.equal(placeFor({ x: 1, y: 1 }, grounds[0], 'c2'), null)
  assert.equal(seenAt({ x: 0, y: 0, with: 'c2' }, grounds[0]), null)
})

test('what changes is set on from where it is seen, and goes with whom it went; one can begin to go with someone', () => {
  const [ground] = grounds
  const keys = [{ at: 0, value: { x: 0.2, y: 0.5 }, ease: 'even' as const }, { at: 2, value: { x: 0.6, y: 0.5 } }]
  assert.deepEqual(placeNow(spot, keys, 1, ground).value, { x: 0.4, y: 0.5 })
  const from = placeNow(spot, { x: 0.4, y: 0.5 }, 0, ground)
  const with_ = goingWith(spot, from, 'c1', ground)
  assert.equal(with_.with, 'c1')
  near(seenAt(with_, ground)!.x, 768, 0.6)
  assert.deepEqual(goingWith(spot, from, 'c2', ground), { x: 0, y: 0, with: 'c2' })
  // On the way from a face to a place of the picture it goes on with the face.
  const both = placeNow(spot, [{ at: 0, value: { x: 0, y: 0, with: 'c1' } }, { at: 2, value: { x: 0.6, y: 0.5 } }], 1, ground)
  assert.equal(both.value.with, 'c1')
  near(both.on!.x, (900 + 1152) / 2, 1e-6)
  // What is no place, as another param may have left it, is as the code has it.
  assert.deepEqual(placeNow(spot, 3, 0, ground).value, spot.value)
})

test('a place that is none is refused, in words that say how', () => {
  const area: PlaceParam = { key: 'pane', name: 'pane', kind: 'area', value: { x: 0, y: 0, width: 1, height: 1 } }
  const wrong = (param: PlaceParam, value: unknown) => wrongValue(param, value, () => false, id => id === 'c1')
  assert.deepEqual([wrong(spot, { x: 0, y: 1 }), wrong(area, { x: 0, y: 0, width: 0.2, height: 0.2 }), wrong(spot, { x: -3, y: 2, with: 'c1' })], [null, null, null])
  assert.match(wrong(spot, { x: 0 })!, /a point, \{ x, y \}/)
  assert.match(wrong(spot, { x: 0, y: 0, width: 1, height: 1 })!, /a point/)
  assert.match(wrong(area, { x: 0, y: 0 })!, /an area/)
  assert.match(wrong(spot, { x: 640, y: 2 })!, /shares of the picture/)
  assert.match(wrong(spot, { x: 1.7, y: 0 })!, /at most 0.5 beside/)
  assert.match(wrong(spot, { x: 0, y: 0, with: 'c7' })!, /no figure c7/)
  for (const bad of [{ x: 1 }, { x: NaN, y: 0 }, { x: 1, y: 1, width: 0, height: 1 }, { x: 1, y: 1, width: 1 }, { x: 1, y: 1, with: 3 }, [], null]) assert.equal(isPlace(bad), false)
  assert.notEqual(wrongValues({ a: { x: 1 } }), null)
  assert.notEqual(wrongValues({ a: [{ at: 0, value: { x: 0, y: 0 } }, { at: 1, value: { x: 0, y: 0, width: 1, height: 1 } }] }), null)
  assert.equal(wrongValues({ a: [{ at: 0, value: { x: 0, y: 0 } }, { at: 1, value: { x: 1, y: 0, with: 'c1' } }] }), null)
})

test('only a film that has one is of the version that knows places', () => {
  const base = { ...newFilm('f', ''), seconds: 10 } as Film
  const of = (code: string, values?: Segment['values']) => done(base, [{ do: 'scene', id: 'x1', scene: { name: 's', code } }, { do: 'add', segment: { id: 'a', row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 4, values } }], 'hand').version
  const plain = 'export const draw = () => {}'
  assert.deepEqual([of(plain), of(`export const params = { a: { type: 'point', value: { x: 0, y: 0 } } }; ${plain}`), of(plain, { a: { x: 0, y: 0 } }), of(plain, { a: [{ at: 0, value: { x: 0, y: 0 } }] })], [15, 20, 20, 20])
})

test('what is seen through no shot is seen as the picture is', () => {
  const film = { ...newFilm('f', ''), seconds: 10 } as Film
  const { shot, front } = groundAt(film, { row: 'front' }, 1, null)
  assert.deepEqual([front, shot], [true, { x: 0, y: 0, cos: 1, sin: 0, by: 1 }])
})

test('beside the picture it goes no farther than it may, and by a small face as far as it is', () => {
  const [plain] = grounds
  assert.deepEqual(placeFor({ x: -9000, y: 9000 }, plain), { x: -0.5, y: 1.5 })
  for (const on of [{ x: -9000, y: 9000, width: 300, height: 300 }, { x: -4000, y: 0, width: 9000, height: 20 }]) assert.equal(wrongValue({ key: 'a', name: 'a', kind: 'area', value: { x: 0, y: 0, width: 1, height: 1 } }, placeFor(on, plain), () => false), null)
  const far = placeFor({ x: 1900, y: 20 }, { ...plain, faces: { c1: { x: 100, y: 1000, width: 20, height: 24 } } }, 'c1')!
  assert.ok(far.x > 40 && isPlace(far))
  assert.equal(seenAt({ x: 0, y: 0, with: 'constructor' }, plain), null)
})

test('pixels are no shares: neither set nor said by the code', () => {
  for (const value of [{ x: 640, y: 200 }, { x: 62, y: 30 }, { x: 0, y: 0, width: 300, height: 20 }]) assert.equal(isPlace(value), false)
  assert.deepEqual([isWithin({ x: 1.5, y: -0.5 }), isWithin({ x: 1.6, y: 0 }), isWithin({ x: 1, y: 0, width: 0.6, height: 0.1 }), isWithin({ x: 1.05, y: 0 }, 0)], [true, false, false, false])
})
