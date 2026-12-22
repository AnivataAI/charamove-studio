import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draftFrom, recordFrom } from './edits.ts'
import { between, FARTHEST, handsOf, heldOff, isReach, isReachKey, placeOf, reachTo, withReach } from './reach.ts'

const points = (wrist: [number, number], knuckle: [number, number]) => Array.from({ length: 21 }, (_, at) => (at === 9 ? knuckle : wrist))
const arm = (side: 'L' | 'R', gesture: string, modelled = true) => ({
  name: `${gesture}-${side}`, role: 'arm-variant', side, x: 100, y: 200,
  armVariant: { gesture, ...(modelled ? { model: { upper: 500, fore: 500, hand: points([10, 40], [30, 20]) } } : {}) },
})
const playback = { layers: [arm('L', 'wave'), arm('R', 'wave'), arm('L', 'chin'), arm('R', 'point', false)] }

test('a hand up can be moved when its arm is modelled, and is taken by the middle of its palm', () => {
  const [left, right, ...more] = handsOf(playback, { gesture: 'wave', hand: 'both' })
  assert.deepEqual([left.key, right.key, more.length], ['wave@l', 'wave@r', 0])
  assert.deepEqual([left.at, left.arm], [[120, 230], 1000])
  assert.deepEqual(handsOf(playback, { gesture: 'wave', hand: 'R' }).map(hand => hand.key), ['wave@r'])
  assert.deepEqual(handsOf(playback, { gesture: 'point', hand: 'R' }), [], 'raised in flat')
  assert.deepEqual(handsOf(playback, { gesture: 'chin', hand: 'L' }).map(hand => hand.key), ['chin@l'])
  assert.deepEqual(handsOf(playback, { gesture: 'rest', hand: 'both' }), [])
})

test('out is away from the body on either side, up is up, and where it is put is where it is drawn', () => {
  const [left, right] = handsOf(playback, { gesture: 'wave', hand: 'both' })
  assert.deepEqual(reachTo(left, [70, 200]), { out: 0.05, up: 0.03 })
  assert.deepEqual(reachTo(right, [170, 200]), { out: 0.05, up: 0.03 })
  for (const hand of [left, right]) assert.deepEqual(placeOf(hand, reachTo(hand, [90, 260])), [90, 260])
  assert.deepEqual(placeOf(left, undefined), left.at)
})

test('a hand goes no farther than it is drawn well, and one put back is not moved', () => {
  const [hand] = handsOf(playback, { gesture: 'wave', hand: 'L' })
  for (const to of [[-900, 230], [120, 4000], [-777, 913], [1200, -333]] as const) {
    const reach = reachTo(hand, [...to])!
    assert.ok(isReach(reach))
    assert.ok(Math.hypot(reach.out, reach.up) > FARTHEST - 0.003)
  }
  assert.equal(reachTo(hand, [120.4, 229.7]), undefined)
})

test('moves are kept by gesture and hand; the last one put back leaves none', () => {
  const one = withReach(undefined, 'wave@l', { out: 0.05, up: 0 })
  const two = withReach(one, 'point@r', { out: 0, up: 0.02 })
  assert.deepEqual(two, { 'wave@l': { out: 0.05, up: 0 }, 'point@r': { out: 0, up: 0.02 } })
  assert.deepEqual(withReach(two, 'wave@l', undefined), { 'point@r': { out: 0, up: 0.02 } })
  assert.equal(withReach(one, 'wave@l', undefined), undefined)
  assert.deepEqual(withReach({ 'wave@l': { out: 0, up: 0.1, forward: 0.1 } }, 'wave@l', { out: 0.05, up: 0 }), { 'wave@l': { out: 0.05, up: 0, forward: 0.1 } })
  assert.deepEqual(['wave@l', 'chest@r', 'chin@l', 'wave@L', 'wave'].map(isReachKey), [true, true, true, false, false])
  assert.deepEqual([{ out: 0.1, up: 0 }, { out: 0.3, up: 0 }, { out: 'a', up: 0 }, null].map(isReach), [true, false, false, false])
})

test('a moved hand is a hold step, read back the same with what is not asked for here; a wrong one is left as it was', () => {
  const draft = { changes: {}, reaches: { 'wave@l': { out: 0.05, up: -0.03 }, 'chin@r': { out: 0.2, up: 0, forward: 0.1, swivel: -0.4 } }, unmatched: [] }
  const record = recordFrom(draft, [], 'm')
  assert.deepEqual(record.steps, [
    { op: 'hold', target: 'wave', side: 'L', out: 0.05, up: -0.03 },
    { op: 'hold', target: 'chin', side: 'R', out: 0.2, up: 0, forward: 0.1, swivel: -0.4 },
  ])
  assert.deepEqual(draftFrom(record, []), draft)
  const odd = { op: 'hold' as const, target: 'bow', side: 'L' as const, out: 0, up: 0 }
  assert.deepEqual(draftFrom({ ...record, steps: [odd] }, []), { changes: {}, unmatched: [odd] })
})

test('a package that holds a hand off itself is asked only for what is more than that', () => {
  const held = { out: 0.05, up: 0, swivel: 0.2 }
  const saved = { layers: playback.layers.map(layer => (layer.name === 'wave-L' ? { ...layer, armVariant: { ...layer.armVariant, held } } : layer)) }
  assert.deepEqual(heldOff(saved, 'wave@l'), held)
  assert.equal(heldOff(saved, 'wave@r'), undefined)
  assert.equal(between(held, { ...held }), undefined)
  assert.deepEqual(between(undefined, { out: 0.1, up: 0 }), { out: 0.1, up: 0, forward: 0, swivel: 0 })
  assert.deepEqual(between(held, undefined), { out: -0.05, up: 0, forward: 0, swivel: -0.2 })
})
