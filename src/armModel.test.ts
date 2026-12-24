import assert from 'node:assert/strict'
import test from 'node:test'
import { withJoint, type ArmModel } from './armModel.ts'

// A forearm coming toward the viewer, its sleeve drawn off its bone.
const model: ArmModel = {
  upper: 100, fore: Math.hypot(60, 80, 70), cuff: 0.9,
  radius: Array(12).fill(20), foreShift: [0, -9, -14, -12, -5, -7],
  rest: { shoulder: [100, 100, 0], elbow: [110, 199, 10], wrist: [115, 300, 20] },
  raised: { shoulder: [100, 100, 0], elbow: [120, 195, 24], wrist: [60, 275, 94] },
}

/** Where the middle of the sleeve lies in the picture, from the elbow's end to the cuff. */
function middle({ raised: { elbow: e, wrist: w }, cuff, foreShift }: ArmModel) {
  const [dx, dy, dz] = [w[0] - e[0], w[1] - e[1], w[2] - e[2]]
  const long = Math.hypot(dx, dy, dz)
  return foreShift!.map((shift, index) => {
    const share = (2 * (6 + index) / 11 - 1) * cuff!
    return [e[0] + dx * share - dy / long * shift, e[1] + dy * share + dx / long * shift]
  })
}

const away = ([x, y]: number[], line: number[][]) => Math.min(...line.slice(1).map((to, index) => {
  const from = line[index], [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const t = Math.min(1, Math.max(0, ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - from[0] - dx * t, y - from[1] - dy * t)
}))

test('a sleeve drawn off its bone stays where it is drawn as its wrist or elbow is put elsewhere', () => {
  for (const [joint, at] of [['wrist', [66, 284]], ['elbow', [124, 199]]] as ['wrist' | 'elbow', [number, number]][]) {
    const now = withJoint(model, 'raised', joint, at)!
    assert.equal(now.foreShift![0], 0)
    assert.notDeepEqual(now.foreShift, model.foreShift)
    for (const point of middle(now).slice(2)) assert.ok(away(point, middle(model)) < 1e-9, joint)
    assert.ok(Math.hypot(...middle(now).at(-1)!.map((value, axis) => value - middle(model).at(-1)![axis])) < 1e-9)
  }
})

test('put where it hangs, or a package that tells of no sleeve off its bone: none is made', () => {
  assert.deepEqual(withJoint(model, 'rest', 'wrist', [120, 310])!.foreShift, model.foreShift)
  const { foreShift: _, ...plain } = model
  assert.equal('foreShift' in withJoint(plain, 'raised', 'wrist', [66, 284])!, false)
})

test('a sleeve that would be further off its bone than the format has room for: the step is not done', () => {
  const deep = { ...model, foreShift: [0, 0, 0, 0, 0, -400], raised: { ...model.raised, wrist: [60, 275, 3000] } }
  assert.ok(withJoint(deep, 'raised', 'wrist', [61, 276]))
  assert.equal(withJoint(deep, 'raised', 'wrist', [118, 193]), null)
})
