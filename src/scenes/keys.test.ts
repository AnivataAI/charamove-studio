// What of a scene changes as it goes on: worked out, checked, and set by hand.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from '../animate/document.ts'
import { done } from '../animate/commands.ts'
import { newFilm, readFilm } from '../animate/document.ts'
import { intoAfter } from '../animate/document.ts'
import { keysOf, momentsOf, movedKeys, ownAt, setAt, withKey, withoutKey } from './keyed.ts'
import { keyedAt, keyedSum, stepped } from './keys.js'
import { isSame, readKept, written } from './kept.ts'
import { wrongValue, wrongValues } from './params.ts'

const near = (one: number, other: number, within = 1e-9) => assert.ok(Math.abs(one - other) < within, `${one} is not ${other}`)

test('it is as set at each moment, passes between them as each says, and stays before the first and after the last', () => {
  const keys = [{ at: 1, value: 0, ease: 'even' as const }, { at: 3, value: 10, ease: 'hold' as const }, { at: 4, value: 2 }, { at: 6, value: 4 }]
  assert.deepEqual([0, 1, 2, 3, 3.9, 4, 5, 6, 9].map(time => keyedAt(keys, time)), [0, 0, 5, 10, 10, 2, 3, 4, 4])
  assert.equal(keyedAt([{ at: 0, value: '#000000', ease: 'even' }, { at: 1, value: '#ff8000' }], 0.5), '#804000')
})

test('what it adds up to is the same for one value as time times that, and goes by every ease', () => {
  near(keyedSum([{ at: 2, value: 3 }], 5), 15)
  assert.equal(keyedSum([{ at: 0, value: 3 }], 0), 0)
  const eased = (ease: 'soft' | 'crisp' | 'even' | 'hold') => keyedSum([{ at: 1, value: 1, ease }, { at: 3, value: 5 }], 4)
  // One second of 1, two between 1 and 5, one of 5: half way on the whole, further soon, or not at all until then.
  for (const [ease, between] of [['soft', 6], ['even', 6], ['crisp', 8], ['hold', 2]] as const) near(eased(ease), 1 + between + 5)
  // It never leaps, and never goes back.
  const keys = [{ at: 0.5, value: 0, ease: 'hold' as const }, { at: 1, value: 4, ease: 'crisp' as const }, { at: 2, value: 1 }]
  const all = Array.from({ length: 181 }, (_, index) => keyedSum(keys, index / 60))
  assert.ok(all.every((value, index) => index === 0 || (value >= all[index - 1] - 1e-9 && value - all[index - 1] <= 4 / 60 + 1e-9)))
  near(keyedSum([{ at: 0, value: 2, ease: 'even' }, { at: 2, value: 4 }], 2, value => 1 / value), Math.log(2), 1e-6)
})

test('a list of moments is refused where it is not one, in words that say how', () => {
  const [much, on] = [{ key: 'much', name: 'much', kind: 'number', value: 1, min: 0, max: 4, step: 1 }, { key: 'on', name: 'on', kind: 'toggle', value: true }] as const
  const wrong = (value: unknown) => wrongValue(much, value, () => false)
  assert.equal(wrong([{ at: 0, value: 1 }, { at: 1.5, value: 4, ease: 'hold' }]), null)
  assert.match(wrong([{ at: 0, value: 9 }])!, /number from 0 to 4/)
  assert.match(wrong([{ at: 0, value: '#ffffff' }])!, /number from 0 to 4/)
  assert.match(wrong([{ at: 2, value: 1 }, { at: 1, value: 1 }])!, /order of at/)
  assert.match(wrong([{ at: 0, value: 1, ease: 'bounce' }])!, /soft, crisp, even, hold/)
  assert.match(wrong([])!, /1 to 200/)
  assert.match(wrongValue(on, [{ at: 0, value: true }], () => false)!, /only a number, a colour, a point or an area/)
  assert.deepEqual([wrongValues({ much: [{ at: 0, value: 1 }] }), wrongValues({ much: 2, on: true })], [null, null])
  for (const bad of [[null], [{ at: -1, value: 1 }], [{ at: 0, value: true }], [{ at: 0, value: 'red' }], [{ at: 0, value: '#ffffff' }, { at: 5, value: 3 }], [{ at: 0, value: 1 }, { at: 0, value: 2 }], Array.from({ length: 201 }, (_, at) => ({ at, value: 1 }))]) assert.notEqual(wrongValues({ much: bad }), null)
})

test('by hand a moment is put in, set otherwise, taken out and moved', () => {
  const segment = { start: 10, duration: 4, into: 1, values: {} } as Segment
  assert.deepEqual([8, 10, 12.5, 20].map(time => ownAt(segment, time)), [1, 1, 3.5, 5])
  // Set at its very end it is set there; elsewhere in the film where it is seen first or last, and stays so.
  assert.deepEqual([8, 10, 14, 20].map(time => setAt(segment, time, 0.5)), [10, 10, 14, 13.5])
  for (const time of [8, 10, 14, 20]) assert.equal(setAt(segment, setAt(segment, time, 0.5), 0.5), setAt(segment, time, 0.5))
  assert.equal(setAt({ start: 0.1, duration: 0.7 } as Segment, 0.8, 1 / 30), 0.8)
  let keys = withKey([], 1, 5, 0.01)
  keys = withKey([{ ...keys[0], ease: 'hold' }], 3, 7, 0.01)
  keys = withKey(keys, 2, 6, 0.01)
  assert.deepEqual(keys, [{ at: 1, value: 5, ease: 'hold' }, { at: 2, value: 6, ease: 'hold' }, { at: 3, value: 7, ease: 'hold' }])
  assert.equal(withKey(keys, 2.005, 9, 0.01)[1].value, 9)
  assert.deepEqual(withoutKey(keys, 2, 0.01), [keys[0], keys[2]])
  assert.equal(withoutKey([{ at: 1, value: 5 }], 1, 0.01), 5)
  const values = { much: keys, tint: [{ at: 2, value: '#ffffff' }], on: true }
  // As far as the segment goes, each once.
  assert.deepEqual(momentsOf({ ...segment, duration: 1.5, values }), [1, 2])
  assert.deepEqual(movedKeys(values, 2, 3), { much: [keys[0], { ...keys[1], at: 3 }], tint: [{ at: 3, value: '#ffffff' }] })
})

test('a film is of the newest for it alone, keeps it when it is opened again or cut in two, and so does a kept scene', () => {
  const values = { much: [{ at: 0, value: 0 }, { at: 2, value: 4 }] }
  const base = { ...newFilm('f', ''), seconds: 10 } as Film
  const put = (values: Segment['values']) => done(base, [{ do: 'scene', id: 'x1', scene: { name: 's', code: 'export const draw = () => {}' } }, { do: 'add', segment: { id: 'a', row: 'backdrop', kind: 'code', scene: 'x1', start: 0, duration: 4, values } }], 'hand')
  assert.deepEqual([put({ much: 1 }).version, put(values).version], [15, 19])
  assert.deepEqual(readFilm(structuredClone(put(values)))!.film.segments[0].values, values)
  // One that asks for what is new with it is of that version by itself: an older studio could not run it.
  const by = (code: string) => done(base, [{ do: 'scene', id: 'x1', scene: { name: 's', code } }], 'hand').version
  assert.deepEqual(['export const draw = f => f.sum("a")', 'export const draw = f => { const s = f.sum; s("a") }', 'export const draw = ({ time, sum }) => sum("a")', 'let a, sum = 0; const S = `float sum = 0.; vec2 b = vec2(a, sum);`; Math.min(1, sum)', 'export const draw = () => { let sum = 0; for (const a of [1]) sum += a }'].map(by), [19, 19, 19, 15, 15])
  // Its time goes on in the second half: the same moments are the same there.
  const cut = done(put(values), [{ do: 'split', id: 'a', at: 1 }], 'hand').segments
  assert.deepEqual(cut.map(({ into = 0, values }) => [into, values]), [[0, values], [1, values]])
  assert.equal(done(put(values), [{ do: 'change', id: 'a', set: { values: { much: null } as never } }], 'hand').segments[0].values, undefined)
  const kept = { name: 's', code: 'export const draw = () => {}', group: 'behind' as const }
  assert.deepEqual([written({ ...kept, values: { much: 1 } }).version, written({ ...kept, values }).version, written({ ...kept, code: 'export const draw = f => f.sum("a")' }).version], [1, 2, 2])
  assert.deepEqual(readKept(written({ ...kept, values })).values, values)
  // The shell keeps the fields of what it writes in an order of its own.
  const eased = (keys: object[]) => ({ ...kept, values: { much: keys } }) as never
  assert.ok(isSame(eased([{ at: 0, value: 1, ease: 'hold' }, { at: 1, value: 2 }]), eased([{ at: 0, ease: 'hold', value: 1 }, { at: 1, value: 2 }])))
  assert.ok(!isSame(eased([{ at: 0, value: 1, ease: 'hold' }]), eased([{ at: 0, value: 1, ease: 'even' }])))
})

test('begun earlier than ever before, what is set of a scene stays where it is in the film', () => {
  const values = { much: [{ at: 1, value: 0 }, { at: 2, value: 4 }], on: true }
  const segment = { row: 'backdrop', kind: 'code', into: 0.5, values } as unknown as Segment
  assert.deepEqual(intoAfter(segment, 1, { media: {} }), { into: 1.5 })
  assert.deepEqual(intoAfter(segment, -0.5, { media: {} }), { into: 0 })
  assert.deepEqual(intoAfter(segment, -2, { media: {} }), { into: 0, values: { much: [{ at: 2.5, value: 0 }, { at: 3.5, value: 4 }], on: true } })
})

test('what was set of something that is another kind by now does no harm, and so many of a thing are whole ones', () => {
  const [much, tint] = [{ key: 'a', name: 'a', kind: 'number', value: 1, min: 0, max: 4, step: 0.1 }, { key: 'a', name: 'a', kind: 'colour', value: '#00ff00' }] as const
  const keys = [{ at: 0, value: 9 }, { at: 2, value: 3 }]
  assert.deepEqual(keysOf(much, keys)!.map(({ value }) => value), [4, 3])
  assert.equal(keyedAt(keysOf(tint, keys)!, 1), '#00ff00')
  assert.equal(keysOf({ ...tint, kind: 'text' }, keys), null)
  assert.deepEqual([stepped(2.5, true), stepped(2.4, true), stepped(2.4, false), stepped('#ffffff', true)], [3, 2, 2.4, '#ffffff'])
})
