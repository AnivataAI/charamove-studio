import type { Playback } from './edits.ts'
import type { Point } from './skeleton.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bodyOf, hangingBones, restOfSkeleton } from './skeleton.ts'

test('the bones of an arm that hangs go down it as far as its joints are known', () => {
  const joints: Record<string, Point> = { shoulderL: [10, 20], elbowL: [8, 60], shoulderR: [50, 20], elbowR: [52, 60], wristR: [54, 90] }
  assert.deepEqual(hangingBones(joints, 'L'), [[10, 20], [8, 60]])
  assert.deepEqual(hangingBones(joints, 'R'), [[50, 20], [52, 60], [54, 90]])
  assert.deepEqual(hangingBones({ shoulderL: [10, 20], wristL: [8, 90] }, 'L'), [[10, 20]], 'no bone over a joint that is not known')
  assert.deepEqual(hangingBones({ elbowL: [8, 60], wristL: [8, 90] }, 'L'), [])
})

test('a whole skeleton is put at once: of what the figure shows, on the picture, round the joints there are', () => {
  const size = { width: 1000, height: 2000 }
  const face: Record<string, Point> = { nose: [500, 300], eyeL: [460, 280], eyeR: [540, 280] }
  const half = restOfSkeleton({}, { unit: 800, size, face })
  assert.deepEqual(Object.keys(half).sort(), ['earL', 'earR', 'elbowL', 'elbowR', 'eyeL', 'eyeR', 'nose', 'shoulderL', 'shoulderR'])
  const full = restOfSkeleton({ shoulderL: [350, 420] }, { unit: 800, size, face, groundY: 1950 })
  assert.equal(full.shoulderL, undefined, 'one that is there stays')
  assert.deepEqual(full.elbowL, [286, 612], 'by the one that is there')
  assert.ok(full.kneeL && full.ankleR && full.wristR)
  assert.deepEqual(restOfSkeleton({ ...full, shoulderL: [350, 420] }, { unit: 800, size, face, groundY: 1950 }), {}, 'none is left')
  assert.deepEqual(restOfSkeleton({ shoulderL: [350, 1850] }, { unit: 800, size, face }).elbowL, [310, 2000], 'one just off the picture, at its edge')
  assert.equal(restOfSkeleton({ shoulderL: [350, 1950] }, { unit: 800, size, face }).elbowL, undefined, 'none far off it')
  assert.deepEqual(restOfSkeleton({}, { unit: 1000, size, face: {} }), {}, 'nothing says where she is')
})

test('a half figure gets her elbows, however much of the hair her face takes in', () => {
  // One picture imported twice: the eyes the same, the face not.
  const size = { width: 1133.25, height: 1511 }
  const eyes = { eyeL: { icx: 479, icy: 532 }, eyeR: { icx: 695, icy: 520 }, mouth: { cx: 592, cy: 661 } }
  const found: Record<string, Point> = { shoulderL: [302, 942], shoulderR: [872, 949], elbowL: [190, 1435], elbowR: [984, 1430] }
  for (const face of [{ x0: 367, x1: 800 }, { x0: 341, x1: 825 }]) {
    const put = restOfSkeleton({}, bodyOf({ layers: [], anchors: { ...eyes, face } } as Playback, size))
    for (const [name, [x, y]] of Object.entries(found)) assert.ok(Math.hypot(put[name][0] - x, put[name][1] - y) <= 60, `${name} at ${put[name]}, not by ${x}, ${y}`)
    assert.equal(hangingBones(put, 'L').length, 2)
  }
})
