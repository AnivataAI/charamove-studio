import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draftFrom, recordFrom } from './edits.ts'
import { bendOf, bentBy, between, FARTHEST, handsOf, heldOff, isReach, isReachKey, placeOf, reachTo, withReach } from './reach.ts'

const points = (wrist: [number, number], knuckle: [number, number]) => Array.from({ length: 21 }, (_, at) => (at === 9 ? knuckle : wrist))
// Her elbow hangs beside her and her hand is before her shoulder, as a waving one is drawn.
const joints = (out: number) => ({
  rest: { shoulder: [0, 0, 0], elbow: [0, 500, 0], wrist: [0, 1000, 0] },
  raised: { shoulder: [0, 0, 0], elbow: [100 * out, 480, 0], wrist: [120 * out, 0, 140] },
})
const arm = (side: 'L' | 'R', gesture: string, modelled = true) => ({
  name: `${gesture}-${side}`, role: 'arm-variant', side, x: 100, y: 200,
  armVariant: { gesture, ...(modelled ? { model: { upper: 500, fore: 500, ...joints(side === 'L' ? -1 : 1), hand: points([10, 40], [30, 20]) } } : {}) },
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
    const reach = reachTo(hand, [...to])
    assert.ok(isReach(reach))
    assert.ok(Math.hypot(reach.out, reach.up) > FARTHEST - 0.003)
  }
  assert.deepEqual(reachTo(hand, [120.4, 229.7]), { out: 0, up: 0 })
})

test('moves are kept by gesture and hand; the last one put back leaves none', () => {
  const one = withReach(undefined, 'wave@l', { out: 0.05, up: 0 })
  const two = withReach(one, 'point@r', { out: 0, up: 0.02 })
  assert.deepEqual(two, { 'wave@l': { out: 0.05, up: 0 }, 'point@r': { out: 0, up: 0.02 } })
  assert.deepEqual(withReach(two, 'wave@l', undefined), { 'point@r': { out: 0, up: 0.02 } })
  assert.equal(withReach(one, 'wave@l', undefined), undefined)
  assert.equal(withReach(one, 'wave@l', { out: 0, up: 0 }), undefined)
  assert.deepEqual(withReach({ 'wave@l': { out: 0, up: 0.1, forward: 0.1 } }, 'wave@l', { out: 0.05, up: 0 }), { 'wave@l': { out: 0.05, up: 0, forward: 0.1 } })
  assert.deepEqual(['wave@l', 'chest@r', 'chin@l', 'wave@L', 'wave'].map(isReachKey), [true, true, true, false, false])
  assert.deepEqual([{ out: 0.1, up: 0 }, { out: 0.3, up: 0 }, { out: 'a', up: 0 }, null].map(isReach), [true, false, false, false])
})

test('an arm bent stays so as its hand is dragged, back to where it was drawn too, until it is put back', () => {
  const [hand] = handsOf(playback, { gesture: 'wave', hand: 'L' })
  const bent = withReach(undefined, hand.key, bentBy(hand, { elbow: 40 }))
  assert.deepEqual(bent, { 'wave@l': { out: 0, up: 0, swivel: 0.2 } })
  const both = withReach(withReach(bent, hand.key, bentBy(hand, { forward: -60 })), hand.key, { out: 0.1, up: 0 })
  assert.deepEqual(both, { 'wave@l': { out: 0.1, up: 0, forward: -0.15, swivel: 0.2 } })
  assert.deepEqual(withReach(both, hand.key, { out: 0, up: 0 }), { 'wave@l': { out: 0, up: 0, forward: -0.15, swivel: 0.2 } })
  assert.equal(withReach(bent, hand.key, bentBy(hand, { elbow: 0 })), undefined)
  assert.equal(withReach(both, hand.key, undefined), undefined)
})

test('an elbow opens away from her body on either side, and every share of a bend is read back as it was put', () => {
  const hands = handsOf(playback, { gesture: 'wave', hand: 'both' })
  assert.deepEqual(hands.map(hand => bentBy(hand, { elbow: 100 })), [{ swivel: 0.5 }, { swivel: -0.5 }])
  for (const hand of hands) {
    assert.deepEqual(bendOf(hand, undefined), { elbow: 0, forward: 0 })
    for (let share = -100; share <= 100; share += 1) {
      const reach = { out: 0, up: 0, ...bentBy(hand, { elbow: share, forward: -share || 0 }) }
      assert.ok(isReach(reach))
      assert.deepEqual(bendOf(hand, reach), { elbow: share, forward: -share || 0 })
    }
  }
})

test('an elbow that hardly goes across the picture opens upward', () => {
  const across = { ...arm('R', 'chest') }
  // Her hand is before her, her elbow straight out and a little down.
  across.armVariant.model = { ...across.armVariant.model!, raised: { shoulder: [0, 0, 0], elbow: [499, 30, 0], wrist: [0, 60, 0] } }
  const [hand] = handsOf({ layers: [across] }, { gesture: 'chest', hand: 'R' })
  const turned = Math.sign(bentBy(hand, { elbow: 100 }).swivel!)
  const [e, h] = [[499, 30, 9], [0, 60, 9]]
  const up = -(h[2] * e[0] - h[0] * e[2]) * turned
  assert.ok(up > 0)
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
