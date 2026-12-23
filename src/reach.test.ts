import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draftFrom, recordFrom } from './edits.ts'
import { arm3DAimBones, arm3DAimOf } from '../player/src/arm3d/arm3dReach.ts'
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
  for (const [hand, x] of [[left, 70], [right, 170]] as const) {
    const { out, up } = reachTo(hand, [x, 200])
    assert.ok(out > 0.04 && out < 0.06 && up > 0.02 && up < 0.04, `${out} ${up}`)
  }
  const off = ([x, y]: readonly [number, number], to: readonly [number, number]) => Math.hypot(x - to[0], y - to[1])
  for (const hand of [left, right]) assert.ok(off(placeOf(hand, reachTo(hand, [90, 260])), [90, 260]) < 0.002 * hand.arm)
  // One already bent is brought from where it is now, and dragged nowhere it stays.
  const bent = { out: 0.05, up: 0, forward: 0.1, swivel: 0.3 }
  assert.deepEqual(reachTo(left, placeOf(left, bent), bent), { out: 0.05, up: 0 })
  assert.deepEqual(reachTo(left, left.at, { out: 0.12, up: -0.07 }), { out: 0, up: 0 })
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
  const both = withReach(withReach(bent, hand.key, bentBy(hand, { forward: 60 })), hand.key, { out: 0.1, up: 0 })
  assert.deepEqual(both, { 'wave@l': { out: 0.1, up: 0, forward: 0.15, swivel: 0.2 } })
  assert.deepEqual(withReach(both, hand.key, { out: 0, up: 0 }), { 'wave@l': { out: 0, up: 0, forward: 0.15, swivel: 0.2 } })
  assert.equal(withReach(bent, hand.key, bentBy(hand, { elbow: 0 })), undefined)
  assert.equal(withReach(both, hand.key, undefined), undefined)
})

test('every share of a bend is read back as it was put, and one from elsewhere stays on its slider', () => {
  for (const hand of handsOf(playback, { gesture: 'wave', hand: 'both' })) {
    assert.deepEqual(bendOf(hand, undefined), { elbow: 0, forward: 0 })
    for (let share = -100; share <= 100; share += 1) {
      const reach = { out: 0, up: 0, ...bentBy(hand, { elbow: share, forward: -share || 0 }) }
      assert.ok(isReach(reach))
      assert.deepEqual(bendOf(hand, reach), { elbow: share, forward: -share || 0 })
    }
    assert.equal(bendOf(hand, { out: 0, up: 0, forward: -0.25 }).forward, -100)
    assert.deepEqual([bentBy({ ...hand, back: 0 }, { forward: -50 }), bendOf({ ...hand, back: 0 }, { out: 0, up: 0, forward: -0.1 }).forward], [{ forward: 0 }, -100])
  }
})

/** Arms as a figure was drawn with: shoulder at rest, and elbow and wrist raised (each arm's own picture). */
const DRAWN = [
  ['L', 'wave', 505, 428, [278, 329], [117, 769, 174], [182, 346, 174]],
  ['R', 'point', 511, 413, [48, 284], [180, 770, 0], [142, 359, 0]],
  ['R', 'chest', 496, 387, [377, 98], [511, 556, 0], [224, 297, 0]],
  ['L', 'chin', 505, 481, [203, 253], [129, 709, 166], [346, 279, 166]],
  ['R', 'chin', 494, 489, [295, 263], [404, 707, 108], [185, 270, 108]],
] as const

test('the player opens and closes an elbow the way its slider says, all along the slider of its hand', () => {
  for (const [side, gesture, upper, fore, shoulder, elbow, wrist] of DRAWN) {
    const drawn = arm(side, gesture)
    const model = { ...drawn.armVariant.model!, upper, fore, rest: { shoulder: [...shoulder, 0], elbow: [], wrist: [] }, raised: { shoulder: [...shoulder, 0], elbow, wrist } }
    const [hand] = handsOf({ layers: [{ ...drawn, armVariant: { gesture, model } }] }, { gesture, hand: side })
    const way = side === 'L' ? -1 : 1
    const [x, y] = [elbow[0] - shoulder[0], elbow[1] - shoulder[1]]
    const unit = (v: number[]): [number, number, number] => [v[0] / Math.hypot(...v), v[1] / Math.hypot(...v), v[2] / Math.hypot(...v)]
    const at = arm3DAimOf(unit([x, y, Math.sqrt(upper ** 2 - x ** 2 - y ** 2)]), unit(wrist.map((value, i) => value - elbow[i])), way, upper, fore)
    const elbowAt = (bend: { elbow: number, forward: number }) => {
      const { forward = 0, swivel = 0 } = bentBy(hand, bend)
      return arm3DAimBones({ ...at, forward: at.forward + forward, swivel: at.swivel + swivel }, way, upper, fore).du
    }
    for (const forward of [-100, -50, 0, 50, 100]) {
      const from = elbowAt({ elbow: 0, forward })
      for (const share of [-100, -40, 40, 100]) {
        const to = elbowAt({ elbow: share, forward })
        const opened = (to[0] - from[0]) * way - (to[1] - from[1])
        assert.ok(opened * share > 0, `${gesture}@${side}: elbow ${share}, hand ${forward}: ${opened}`)
      }
    }
  }
})

test('hands moved in another order make the same record', () => {
  const [one, two] = [{ out: 0.1, up: 0 }, { out: 0, up: 0.1 }]
  const steps = (reaches: Record<string, typeof one>) => recordFrom({ changes: {}, reaches, unmatched: [] }, [], 'm').steps
  assert.deepEqual(steps({ 'wave@l': one, 'wave@r': two }), steps({ 'wave@r': two, 'wave@l': one }))
})

test('a moved hand is a hold step, read back the same with what is not asked for here; a wrong one is left as it was', () => {
  const draft = { changes: {}, reaches: { 'wave@l': { out: 0.05, up: -0.03 }, 'chin@r': { out: 0.2, up: 0, forward: 0.1, swivel: -0.4 } }, unmatched: [] }
  const record = recordFrom(draft, [], 'm')
  assert.deepEqual(record.steps, [
    { op: 'hold', target: 'chin', side: 'R', out: 0.2, up: 0, forward: 0.1, swivel: -0.4 },
    { op: 'hold', target: 'wave', side: 'L', out: 0.05, up: -0.03 },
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
