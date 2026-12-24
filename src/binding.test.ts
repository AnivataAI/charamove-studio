import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Playback } from './edits.ts'
import { anchorAt, anchorsOf, withAnchors } from './anchors.ts'
import { armPuts, drawnArms, movedArm, withArm, withArms, withoutArm } from './armBind.ts'
import { boundBy } from './binding.ts'
import { AS_FITTED, familyOf, stretched, turnedBox, turnKey, turnsOf } from './turnBind.ts'

const eye = (x0: number, x1: number) => ({ x0, y0: 40, x1, y1: 60, icx: (x0 + x1) / 2, icy: 50, closeY: 56 })
const lattice = (box: number[]) => ({ box, grid: 2, back: [-10, 0, -10, 0, -10, 0, -10, 0] })
const model = (shoulder: number[]) => ({
  upper: 50, fore: 40, rest: { shoulder, elbow: [0, 50, 0], wrist: [0, 90, 0] },
  raised: { shoulder: [0, 0, 0], elbow: [30, 40, 0], wrist: [30, 0, -1] },
})
const playback = {
  width: 200, height: 200,
  anchors: {
    neckPivot: { x: 100, y: 90 }, bodyPivot: { x: 100, y: 190 }, neckBottom: 110,
    mouth: { x0: 90, y0: 70, x1: 110, y1: 80, cx: 100, cy: 75 }, eyeL: eye(70, 90), eyeR: eye(110, 130),
  },
  turnKeyforms: { face: { plus: lattice([60, 20, 160, 100]), minus: lattice([40, 20, 140, 100]) } },
  layers: [
    { name: 'face', group: 'head', role: 'face', side: null, x: 50, y: 20, w: 100, h: 80 },
    { name: 'nose', group: 'head', role: 'nose', side: null, x: 95, y: 60, w: 10, h: 8 },
    { name: 'arm-wave', group: 'body', role: 'handwear', side: 'L', x: 10, y: 100, w: 80, h: 90, armVariant: { gesture: 'wave', model: model([5, 0, 0]) } },
    { name: 'arm-chin', group: 'body', role: 'handwear', side: 'L', x: 10, y: 100, w: 80, h: 90, armVariant: { gesture: 'chin', model: model([5, 0, 0]) } },
  ],
} as unknown as Playback

test('a moved anchor is in the package, and the rest as they were', () => {
  const made = anchorsOf(withAnchors(playback, { irisL: [82, 48], mouth: [103, 77] }))
  assert.deepEqual(made.irisL, [82, 48])
  assert.deepEqual(made.mouth, [103, 77])
  assert.deepEqual({ ...made, irisL: 0, mouth: 0 }, { ...anchorsOf(playback), irisL: 0, mouth: 0 })
  assert.deepEqual((withAnchors(playback, { mouth: [103, 77] }) as never as { anchors: { mouth: object } }).anchors.mouth, { x0: 93, y0: 72, x1: 113, y1: 82, cx: 103, cy: 77 })
})

test('an iris stays within its eye, and a lid line goes only up and down', () => {
  const now = anchorsOf(playback)
  assert.deepEqual(anchorAt(playback, now, 'irisL', [0, 0]), [70, 40])
  assert.deepEqual(anchorAt(playback, now, 'lidR', [0, 58]), [130, 58])
  assert.deepEqual(anchorAt(playback, now, 'neckBottom', [0, 120]), [100, 120])
})

test('the shoulder is one for the side, and an elbow is where it is put', () => {
  const [wave] = drawnArms(playback)
  assert.deepEqual(wave.arm, { shoulder: [15, 100], elbow: [40, 140], wrist: [40, 100] })
  const put = withArm(playback, {}, { ...wave, arm: movedArm(wave, 'shoulder', [20, 105]) })
  assert.deepEqual(drawnArms(withArms(playback, put)).map(({ arm }) => arm.shoulder), [[20, 105], [20, 105]])
  assert.deepEqual(drawnArms(withArms(playback, put))[1].arm.wrist, [40, 100])
  const elbow = withArm(playback, {}, { ...wave, arm: movedArm(wave, 'elbow', [70, 170]) })
  assert.deepEqual(drawnArms(withArms(playback, elbow)).map(({ arm }) => arm.elbow), [[70, 170], [40, 140]])
  assert.deepEqual(armPuts(drawnArms(playback), elbow), [{ target: 'wave', side: 'L', pose: 'raised', joint: 'elbow', x: 70, y: 170 }])
})

test('an arm’s bones are as long as they are drawn, in both poses', () => {
  const put = { 'arm-wave': { shoulder: [15, 100] as [number, number], elbow: [58, 162] as [number, number], wrist: [44, 108] as [number, number] } }
  const { upper, fore, rest, raised } = withArms(playback, put).layers[2].armVariant!.model!
  const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  for (const [bone, long] of [[far(rest.shoulder, rest.elbow), upper], [far(raised.shoulder, raised.elbow), upper], [far(rest.elbow, rest.wrist), fore], [far(raised.elbow, raised.wrist), fore]]) assert.ok(Math.abs(bone - long) < 1e-6)
  assert.ok(raised.wrist[2] < raised.elbow[2])
})

test('a joint put where the format has no place is put nowhere', () => {
  const [wave] = drawnArms(playback)
  const put = withArm(playback, {}, { ...wave, arm: movedArm(wave, 'elbow', [20000, 100]) })
  assert.equal(withArms(playback, put), playback)
})

test('a part turns by its own key or the face’s, and its box is where it is drawn', () => {
  assert.equal(familyOf(playback, playback.layers[1]), 'face')
  assert.deepEqual(turnsOf(playback), [{ family: 'face', ways: ['minus', 'plus'] }])
  const was = turnedBox(playback, 'face', 'plus')!
  const now = turnedBox(playback, 'face', 'plus', { ...AS_FITTED, x: 12, wide: 1.2 })!
  assert.ok(Math.abs(now.w / was.w - 1.2) < 0.05)
  assert.ok(Math.abs(now.x + now.w / 2 - was.x - was.w / 2 - 12) < 3)
})

test('only what is put is changed', () => {
  assert.equal(boundBy(playback, {}), playback)
  const made = boundBy(playback, { turns: { [turnKey('face', 'plus')]: { ...AS_FITTED, x: 5 } } })
  assert.deepEqual(made.layers, playback.layers)
  const keys = (of: Playback) => (of as unknown as { turnKeyforms: { face: Record<string, unknown> } }).turnKeyforms.face
  assert.notDeepEqual(keys(made).plus, keys(playback).plus)
  assert.deepEqual(keys(made).minus, keys(playback).minus)
})

test('an arm put back gives its side the shoulder it had, and leaves what else was moved', () => {
  const [wave, chin] = drawnArms(playback)
  const both = withArm(playback, withArm(playback, {}, { ...chin, arm: movedArm(chin, 'wrist', [20, 120]) }), { ...wave, arm: movedArm(wave, 'shoulder', [20, 104]) })
  assert.deepEqual(both['arm-chin'].shoulder, both['arm-wave'].shoulder)
  const left = withoutArm(playback, both, 'arm-wave')
  assert.deepEqual(Object.keys(left), ['arm-chin'])
  assert.deepEqual(left['arm-chin'], { ...both['arm-chin'], shoulder: chin.arm.shoulder })
  // With nothing else moved, none is left.
  assert.deepEqual(withoutArm(playback, withArm(playback, {}, { ...wave, arm: movedArm(wave, 'shoulder', [20, 104]) }), 'arm-wave'), {})
})

test('a part stretched by its corner stays about the middle it is seen to have', () => {
  const by = { x: 6, y: -4, wide: 1.1, high: 1 }
  const box = turnedBox(playback, 'nose', 'plus', by) ?? turnedBox(playback, 'face', 'plus', by)!
  const middle = ({ x, w }: { x: number, w: number }) => x + w / 2
  const made = turnedBox(playback, 'face', 'plus', { ...by, ...stretched(playback, 'face', 'plus', by, box, { wide: 1.4, high: 1 }) })!
  assert.ok(Math.abs(middle(made) - middle(box)) < 4, `${middle(made)} ${middle(box)}`)
  assert.ok(made.w > box.w * 1.2)
})
