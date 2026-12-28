import type { Film, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changesAfter, easedAt, fillsAt, isOver, movedChanges, opacityAt, placeAt, setOf, setTo, sizeTo, turnedAt, valueAt } from './changing.ts'
import { done } from './commands.ts'
import { intoAfter, madeLonger, newFilm, readFilm, wrongWith } from './document.ts'
import { momentsOf, movedMoment } from '../scenes/keyed.ts'

const picture = { hash: 'a'.repeat(64), ext: 'png', name: 'a', kind: 'picture', bytes: 1, width: 400, height: 200 } as const
const film: Film = { ...newFilm('f', 'f'), seconds: 20, media: { m1: picture } }
const one = (more: Partial<Segment> = {}): Segment => ({ id: 's1', row: 'front', kind: 'picture', media: 'm1', start: 2, duration: 6, amount: 1, source: 'hand', place: { x: 0.5, y: 0.5, size: 0.5 }, ...more })
const NEAR = 0.5 / 30

test('what changes passes from moment to moment, and stays before the first and after the last', () => {
  const segment = one({ keys: { x: [{ at: 1, value: 0, ease: 'even' }, { at: 3, value: 1 }], opacity: [{ at: 0, value: 0.5 }] } })
  assert.deepEqual([0, 3, 4, 5, 8].map(time => valueAt(segment, 'x', time)), [0, 0, 0.5, 1, 1])
  assert.equal(opacityAt(segment, 4), 0.5)
  assert.deepEqual(placeAt(segment, 4), { x: 0.5, y: 0.5, size: 0.5, angle: 0 })
  assert.equal(placeAt(one({ place: undefined }), 4), null)
})

test('set at a moment where it changes, else all along; the last moment gone, it is that all along', () => {
  const segment = one()
  assert.deepEqual(setTo(segment, { x: 0.2, y: 9 }, 4, NEAR), { place: { x: 0.2, y: 5, size: 0.5 } })
  const keyed = { ...segment, ...turnedAt(segment, ['x', 'y'], 4, NEAR) }
  assert.deepEqual(keyed.keys, { x: [{ at: 2, value: 0.5 }], y: [{ at: 2, value: 0.5 }] })
  assert.deepEqual(setTo(keyed, { x: 0.9, size: 1 }, 5, NEAR), { keys: { x: [{ at: 2, value: 0.5 }, { at: 3, value: 0.9 }] }, place: { x: 0.5, y: 0.5, size: 1 } })
  assert.deepEqual(setOf(keyed, 'x', 4.01, NEAR), { any: true, on: true, last: true, ease: 'soft' })
  assert.deepEqual(easedAt(keyed, 'x', 4, 'hold', NEAR), { keys: { x: [{ at: 2, value: 0.5, ease: 'hold' }] } })
  const moved = { ...keyed, keys: { ...keyed.keys, x: [{ at: 2, value: 0.8 }] } }
  assert.deepEqual(turnedAt(moved, ['x', 'y'], 4, NEAR), { place: { x: 0.8, y: 0.5, size: 0.5 }, keys: { x: null, y: null } })
})

test('of what changes only that is changed which is given, and a film that has it says so', () => {
  let now = done(film, [{ do: 'add', segment: { ...one(), keys: { x: [{ at: 3, value: 1 }, { at: 0, value: 0 }], gain: null } as never } }], 'hand')
  assert.equal(now.version, 25)
  assert.deepEqual(now.segments[0].keys, { x: [{ at: 0, value: 0 }, { at: 3, value: 1 }] })
  now = done(now, [{ do: 'change', id: 's1', set: { keys: { opacity: [{ at: 1, value: 0 }] } } }], 'hand')
  assert.deepEqual(Object.keys(now.segments[0].keys!), ['x', 'opacity'])
  // Filling the frame again, nothing of where it lay is left.
  now = done(now, [{ do: 'change', id: 's1', set: { place: undefined } }], 'hand')
  assert.deepEqual(now.segments[0].keys, { opacity: [{ at: 1, value: 0 }] })
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(now)))?.film.segments, now.segments)
  assert.equal(done(now, [{ do: 'change', id: 's1', set: { keys: { opacity: [] } } }], 'hand').segments[0].keys, undefined)
  assert.throws(() => done(now, [{ do: 'change', id: 's1', set: { keys: { x: [{ at: 0, value: 0 }] } } }], 'hand'), /with place also x/)
})

test('cut in two, or begun later, it goes on as it did in the film', () => {
  const [first, second] = done({ ...film, segments: [one({ keys: { x: [{ at: 0, value: 0, ease: 'even' }, { at: 6, value: 1 }] } })] }, [{ do: 'split', id: 's1', at: 5, as: 's2' }], 'hand').segments
  for (const time of [2, 3.5, 5]) assert.ok(Math.abs(valueAt(first, 'x', time) - (time - 2) / 6) < 1e-9)
  for (const time of [5, 6.5, 8]) assert.ok(Math.abs(valueAt(second, 'x', time) - (time - 2) / 6) < 1e-9)
  assert.deepEqual(changesAfter({ x: [{ at: 1, value: 0 }] }, 3), { x: [{ at: -2, value: 0 }] })
})

test('its moments are on the timeline with those of the scene, and are moved with them', () => {
  const segment = one({ kind: 'code', place: undefined, into: 1, values: { much: [{ at: 2, value: 1 }] }, keys: { opacity: [{ at: 1, value: 0 }, { at: 4, value: 1 }] } })
  assert.deepEqual(momentsOf(segment), [2, 5])
  assert.deepEqual(movedMoment(segment, 2, 3), { values: { much: [{ at: 3, value: 1 }] }, keys: { opacity: [{ at: 2, value: 0 }, { at: 4, value: 1 }] } })
  assert.deepEqual(movedChanges({ x: [{ at: 1, value: 0 }, { at: 2, value: 1 }] }, 1, 2), { x: [{ at: 2, value: 0 }] })
})

test('a picture that lies somewhere is over what it covers, and fills the frame only where it does', () => {
  const frame = { width: 1600, height: 900 }
  const place = { x: 0.5, y: 0.5, size: 0.5, angle: 90 }
  assert.ok(isOver(place, picture, frame, { x: 800, y: 450 + 440 }))
  assert.ok(!isOver(place, picture, frame, { x: 800 + 440, y: 450 }))
  assert.deepEqual([sizeTo(picture, frame), sizeTo(picture, frame, true)].map(size => Math.round(size * 1000) / 1000), [1, 0.889])
  const wide = { ...film, frame: { ...film.frame, ...frame } }
  assert.deepEqual([undefined, { x: 0.5, y: 0.5, size: 1 }, { x: 0.6, y: 0.5, size: 1 }, { x: 0.6, y: 0.5, size: 1.4 }].map(place => fillsAt(wide, one({ place }), 3)), [true, true, false, true])
})

test('what cannot be is refused', () => {
  const wrong = (more: Partial<Segment>) => wrongWith(one(more), film)
  assert.equal(wrong({}), null)
  assert.equal(wrong({ place: undefined }), null)
  assert.match(wrong({ place: { x: 0, y: 0, size: 0 } })!, /place must be/)
  assert.match(wrong({ keys: { x: [{ at: 1, value: 0 }, { at: 1, value: 1 }] } })!, /in the order of at/)
  assert.match(wrong({ keys: { x: [{ at: 1, value: 9 }] } })!, /value must be -5 to 5/)
  assert.match(wrong({ keys: { gain: [{ at: 1, value: 1 }] } })!, /what changes here is/)
  assert.match(wrong({ media: 'm2' })!, /media must name/)
  assert.match(wrongWith({ ...one({ keys: { x: [{ at: 0, value: 0 }] } }), row: 'her', part: 'head', kind: 'nod', media: undefined, place: undefined }, film)!, /nothing changes/)
})

test('trimmed at its start, it is at each time of the film as it was', () => {
  const was = one({ keys: { x: [{ at: 2, value: 0 }, { at: 4, value: 1 }] } })
  const set = madeLonger(was, { ...was, start: 3, duration: 5, ...intoAfter(was, 1, film) })
  assert.deepEqual(set, { start: 3, duration: 5, keys: { x: [{ at: 1, value: 0 }, { at: 3, value: 1 }] } })
  assert.equal(valueAt(done({ ...film, segments: [was] }, [{ do: 'change', id: 's1', set }], 'hand').segments[0], 'x', 5), 0.5)
  assert.deepEqual(madeLonger(was, was), {})
})
