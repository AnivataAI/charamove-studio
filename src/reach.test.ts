import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draftFrom, recordFrom } from './edits.ts'
import type { Posing, Reach } from './reach.ts'
import type { Point } from './skeleton.ts'
import { arm3DAimBones, arm3DAimHand, arm3DAimOf } from '../player/src/arm3d/arm3dReach.ts'
import { aimMoved, bendOf, bentBy, between, draggedBy, elbowTo, FARTHEST, handsOf, heldOff, isReach, isReachKey, NO_REACH, palmOf, posedAt, reachTo, withReach } from './reach.ts'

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

test('a hand up can be moved when its arm is modelled', () => {
  const [left, right, ...more] = handsOf(playback, { gesture: 'wave', hand: 'both' })
  assert.deepEqual([left.key, right.key, more.length], ['wave@l', 'wave@r', 0])
  assert.equal(left.arm, 1000)
  assert.deepEqual(handsOf(playback, { gesture: 'wave', hand: 'R' }).map(hand => hand.key), ['wave@r'])
  assert.deepEqual(handsOf(playback, { gesture: 'point', hand: 'R' }), [], 'raised in flat')
  assert.deepEqual(handsOf(playback, { gesture: 'chin', hand: 'L' }).map(hand => hand.key), ['chin@l'])
  assert.deepEqual(handsOf(playback, { gesture: 'rest', hand: 'both' }), [])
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

type V3 = [number, number, number]
type Aim = Parameters<typeof arm3DAimBones>[0]
const unit = (v: number[]): V3 => [v[0] / Math.hypot(...v), v[1] / Math.hypot(...v), v[2] / Math.hypot(...v)]

/** Each drawn arm, and where the player's own arm has its bones once it is moved. */
const arms = DRAWN.map(([side, gesture, upper, fore, shoulder, elbow, wrist]) => {
  const drawn = arm(side, gesture)
  const model = { ...drawn.armVariant.model!, upper, fore, rest: { shoulder: [...shoulder, 0], elbow: [], wrist: [] }, raised: { shoulder: [...shoulder, 0], elbow, wrist } }
  const [hand] = handsOf({ layers: [{ ...drawn, armVariant: { gesture, model } }] }, { gesture, hand: side })
  const way = side === 'L' ? -1 : 1
  const [x, y] = [elbow[0] - shoulder[0], elbow[1] - shoulder[1]]
  const df = unit(wrist.map((value, i) => value - elbow[i]))
  const own = { ...arm3DAimOf(unit([x, y, Math.sqrt(upper ** 2 - x ** 2 - y ** 2)]), df, way, upper, fore), hand: gesture }
  const wristOf = ({ du, df }: { du: V3, df: V3 }) => du.map((along, i) => along * upper + df[i] * fore)
  const depth = wristOf(arm3DAimBones(own, way, upper, fore))[2]
  const bonesOf = (aim: Aim) => {
    const bones = arm3DAimBones(aim, way, upper, fore)
    const at = wristOf(bones)
    const on = ([x, y]: readonly number[]): [number, number] => [shoulder[0] + x, shoulder[1] + y]
    const from: V3[] = Array.from({ length: 21 }, (_, i) => (i === 9 ? [20, -90, 0] : [4, -10, 0]))
    const palm = arm3DAimHand(from, df, bones.df, (at[2] - depth) / (upper + fore), 0).hand
    return { gesture, shoulder: on([0, 0]), elbow: on(bones.du.map(along => along * upper)), wrist: on(at), hand: palm.map(([x, y]) => on([at[0] + x, at[1] + y])) }
  }
  /** The stage with a package that itself holds the arm at `holds`, drawn as it waves: `waved` off where it is held. */
  const stage = (holds?: Reach, waved = NO_REACH) => {
    const held = aimMoved(own, { ...NO_REACH, ...holds })
    return { raisedArmVariants: () => ({ L: null, R: null, [side]: gesture }), armGestureAim: () => held, armBonesOnCanvas: (_: unknown, aim = aimMoved(held, waved)) => bonesOf(aim) } as Posing
  }
  return { hand, way, own, upper, fore, stage, name: `${gesture}@${side}`, bonesAt: (reach: Reach) => posedAt(stage(), hand, undefined, reach)! }
})
const off = ([x, y]: readonly [number, number], to: readonly [number, number]) => Math.hypot(x - to[0], y - to[1])

test('the player opens and closes an elbow the way its slider says, all along the slider of its hand', () => {
  for (const { hand, way, own, upper, fore, name } of arms) {
    const elbowAt = (bend: { elbow: number, forward: number }) => arm3DAimBones(aimMoved(own, { ...NO_REACH, ...bentBy(hand, bend) }), way, upper, fore).du
    for (const forward of [-100, -50, 0, 50, 100]) {
      const from = elbowAt({ elbow: 0, forward })
      for (const share of [-100, -40, 40, 100]) {
        const to = elbowAt({ elbow: share, forward })
        const opened = (to[0] - from[0]) * way - (to[1] - from[1])
        assert.ok(opened * share > 0, `${name}: elbow ${share}, hand ${forward}: ${opened}`)
      }
    }
  }
})

test('a hand dragged is where the pointer is, however its arm is bent, and one dragged back is not moved', () => {
  for (const { hand, name, bonesAt } of arms) {
    const drawn = palmOf(bonesAt({ out: 0, up: 0 }))
    for (const was of [undefined, { out: 0.05, up: 0, forward: 0.1, swivel: 0.3 }] as const) {
      for (const [x, y] of [[-40, -30], [35, 25], [-20, 45]]) {
        const to: [number, number] = [drawn[0] + x, drawn[1] + y]
        const reach = reachTo(hand, to, was, bonesAt)
        assert.ok(off(palmOf(bonesAt(reach)), to) < 0.004 * hand.arm, `${name} by ${x}, ${y}: ${off(palmOf(bonesAt(reach)), to)}`)
        assert.deepEqual([reach.forward, reach.swivel], [was?.forward, was?.swivel], 'only over the picture')
      }
    }
    assert.deepEqual(reachTo(hand, drawn, { out: 0.12, up: -0.07 }, bonesAt), { out: 0, up: 0 })
  }
})

/** The hand of `arm` with her face gone `turned` across, as the player has it: wholly with it near where it was drawn, and not at all a hand's length farther. */
const onFace = ({ bonesAt }: typeof arms[number], turned: number) => {
  const drawn = palmOf(bonesAt({ out: 0, up: 0 }))
  return (reach: Reach) => {
    const bones = bonesAt(reach)
    const gone = Math.min(1, Math.max(0, off(palmOf(bones), drawn) / 120 - 0.5))
    const by = turned * (1 - gone * gone * (3 - 2 * gone))
    return { hand: bones.hand.map(([x, y]): [number, number] => [x + by, y]) }
  }
}
const chins = arms.filter(({ hand }) => hand.gesture === 'chin')

test('a hand on her turned face is dragged to the pointer too, though it goes with her face less the farther off it is', () => {
  for (const chin of chins) {
    for (const turned of [-180, -90, 90, 180]) {
      const bonesAt = onFace(chin, turned)
      const from = palmOf(bonesAt({ out: 0, up: 0 }))
      const near: Point[] = []
      for (let out = -12; out <= 12; out += 1) for (let up = -12; up <= 12; up += 1) if (Math.hypot(out, up) <= 12.5) near.push(palmOf(bonesAt({ out: out / 50, up: up / 50 })))
      for (let at = 0; at < 48; at += 1) {
        const [angle, by] = [at * Math.PI / 8, 40 * (1 + Math.floor(at / 16))]
        const to: Point = [from[0] + by * Math.cos(angle), from[1] + by * Math.sin(angle)]
        const missed = off(palmOf(bonesAt(reachTo(chin.hand, to, undefined, bonesAt))), to)
        // Some of these no arm of hers can bring it to.
        const least = Math.min(...near.map(point => off(point, to)))
        assert.ok(missed < least + 0.004 * chin.hand.arm, `${chin.name}, face gone ${turned}, by ${by} at ${angle}: ${missed}, not ${least}`)
      }
    }
  }
})

test('where more than one move brings a hand to the pointer, it keeps to the one it was dragged to', () => {
  let more = 0
  for (const chin of chins) {
    const bonesAt = onFace(chin, 180)
    for (let at = 0; at < 60; at += 1) {
      const last = { out: Math.round(150 * Math.cos(at) * (at % 4 + 1) / 4) / 1000, up: Math.round(150 * Math.sin(at) * (at % 4 + 1) / 4) / 1000 }
      const to = palmOf(bonesAt(last))
      assert.deepEqual(reachTo(chin.hand, to, undefined, bonesAt, last), last)
      const afresh = reachTo(chin.hand, to, undefined, bonesAt)
      if (Math.hypot(afresh.out - last.out, afresh.up - last.up) > 0.02) more += 1
    }
  }
  assert.ok(more > 5, `only ${more} have another`)
})

test('a hand dragged off and back again is as it was, its elbow too', () => {
  let other = 0
  for (const { hand, stage, name } of arms) {
    for (const was of [{ out: -0.1, up: 0.1, forward: -0.05, swivel: -0.3 }, { out: 0.22, up: 0.22 }]) {
      for (let at = 0; at < 12; at += 1) {
        let last: Partial<Reach> | null = null
        const by = [...Array.from({ length: 22 }, (_, step) => step * 10), ...Array.from({ length: 21 }, (_, step) => 200 - step * 10)]
        for (const far of by.slice(0, -1)) last = draggedBy(stage(), hand, undefined, was, 'hand', [far * Math.cos(at * Math.PI / 6), far * Math.sin(at * Math.PI / 6)], last)
        if (Math.hypot(last!.out! - was.out, last!.up! - was.up) > 0.05) other += 1
        assert.deepEqual(draggedBy(stage(), hand, undefined, was, 'hand', [0, 0], last), { out: was.out, up: was.up }, name)
      }
    }
  }
  assert.ok(other > 5, `only ${other} came back another way`)
})

test('a hand goes no farther than it is drawn well, and stays where it was while there are no bones', () => {
  for (const { hand, bonesAt } of arms) {
    const [x, y] = palmOf(bonesAt({ out: 0, up: 0 }))
    for (const [dx, dy] of [[-3000, 0], [0, 4000], [2000, -2000]]) {
      const reach = reachTo(hand, [x + dx, y + dy], undefined, bonesAt)
      assert.ok(isReach(reach))
      assert.ok(Math.hypot(reach.out, reach.up) > FARTHEST - 0.003, `${reach.out}, ${reach.up}`)
    }
  }
  const was = { out: 0.05, up: 0.1, swivel: 0.2 }
  const none = (): null => null
  assert.deepEqual([reachTo({ side: 'L', arm: 1000 }, [0, 0], was, none), elbowTo([0, 0], was, none)], [was, was])
})

test('an elbow dragged goes where the pointer takes it as far as it turns, and its hand stays', () => {
  for (const { hand, name, bonesAt } of arms) {
    for (const was of [undefined, { out: 0.08, up: -0.05, forward: 0.05 }] as const) {
      const from = { out: 0, up: 0, ...was }
      for (const swivel of [-0.45, -0.2, 0.1, 0.4]) {
        const to = bonesAt({ ...from, swivel }).elbow
        const reach = elbowTo(to, was, bonesAt)
        assert.ok(isReach(reach))
        assert.ok(off(bonesAt(reach).elbow, to) < 0.004 * hand.arm, `${name} turned ${swivel}: ${reach.swivel}`)
        assert.deepEqual({ ...reach, swivel: 0 }, { ...from, swivel: 0 })
      }
    }
    assert.ok(isReach(elbowTo([-9000, -9000], undefined, bonesAt)))
  }
})

test('dragged as far it is moved as far, wherever its waving has it as it is taken hold of', () => {
  for (const { hand, stage } of arms) {
    for (const grip of ['hand', 'elbow'] as const) {
      const [still, waving] = [NO_REACH, { ...NO_REACH, out: 0.12, up: -0.1, swivel: 0.2 }].map(waved => draggedBy(stage(undefined, waved), hand, undefined, { out: 0.05, up: 0 }, grip, [18, -12]))
      assert.deepEqual(waving, still)
      assert.deepEqual(Object.keys(still!), grip === 'hand' ? ['out', 'up'] : ['swivel'], 'the rest of its move is not touched')
    }
    assert.deepEqual(draggedBy(stage(undefined, { ...NO_REACH, out: 0.12 }), hand, undefined, undefined, 'hand', [0, 0]), { out: 0, up: 0 })
    assert.equal(draggedBy({ ...stage(), armGestureAim: () => null } as Posing, hand, undefined, undefined, 'hand', [9, 9]), null)
  }
})

test('a package that holds a hand off itself has it dragged from there', () => {
  const holds = { out: 0.05, up: 0.02, swivel: 0.1 }
  for (const { hand, stage, name, bonesAt } of arms) {
    const from = palmOf(bonesAt(holds))
    const reach = { ...holds, ...draggedBy(stage(holds), hand, holds, holds, 'hand', [15, -20]) }
    assert.ok(off(palmOf(bonesAt(reach)), [from[0] + 15, from[1] - 20]) < 0.004 * hand.arm, name)
    const elbow = bonesAt({ ...holds, swivel: 0.3 }).elbow
    const was = bonesAt(holds).elbow
    const turned = { ...holds, ...draggedBy(stage(holds), hand, holds, holds, 'elbow', [elbow[0] - was[0], elbow[1] - was[1]]) }
    assert.ok(off(bonesAt(turned).elbow, elbow) < 0.004 * hand.arm, name)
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
