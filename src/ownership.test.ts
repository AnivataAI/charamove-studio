import type { Playback } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawnBounds, paintedPoints, rankSources } from './ownership.ts'
import { draftFrom, recordFrom, sameDraft } from './edits.ts'
import { bodyOf, placeMissing, shiftBetween } from './skeleton.ts'

// A 10×10 atlas: the blouse's cut is its left half, opaque; the fringe's the right half, opaque only in its top row.
const atlasSize = { width: 10, height: 10 }
const alpha = (x: number, y: number) => (x < 5 ? 255 : y === 0 ? 255 : 0)
const playback: Playback = {
  version: 7,
  layers: [
    { name: 'topwear', role: 'topwear', x: 0, y: 0, w: 50, h: 100, z: 1, atlas: { x: 0, y: 0, w: 0.5, h: 1 } },
    { name: 'front-hair', role: 'front-hair', x: 0, y: 0, w: 50, h: 100, z: 5, atlas: { x: 0.5, y: 0, w: 0.5, h: 1 } },
    { name: 'face', role: 'face', x: 0, y: 0, w: 50, h: 100, z: 3, atlas: { x: 0, y: 0, w: 0.5, h: 1 } },
  ],
}

test('the brush takes from the layer that draws most of what was painted, not from the body', () => {
  const low = [{ x: 10, y: 50 }, { x: 20, y: 60 }]
  assert.deepEqual(rankSources(playback, low, alpha, atlasSize).map(source => source.layer), ['topwear'], 'the fringe is clear down there; the face is never taken from')
  const high = [{ x: 10, y: 2 }]
  assert.deepEqual(rankSources(playback, high, alpha, atlasSize).map(source => source.layer), ['front-hair', 'topwear'], 'both draw it: the one on top first')
  assert.deepEqual(rankSources(playback, high, alpha, atlasSize, ['front-hair']).map(source => source.layer), ['topwear'], 'what is taken off is not seen')
})

test('the layer one sees comes before one that lies behind all of it', () => {
  // The back hair lies behind every point painted; the blouse is seen at two of the three.
  const behind: Playback = { version: 7, layers: [
    { name: 'back-hair', role: 'back-hair', x: 0, y: 0, w: 50, h: 100, z: 0, atlas: { x: 0, y: 0, w: 0.5, h: 1 } },
    { name: 'topwear', role: 'topwear', x: 0, y: 0, w: 50, h: 50, z: 1, atlas: { x: 0, y: 0, w: 0.5, h: 1 } },
  ] }
  const ranked = rankSources(behind, [{ x: 10, y: 10 }, { x: 10, y: 30 }, { x: 10, y: 70 }], alpha, atlasSize)
  assert.deepEqual(ranked, [{ layer: 'topwear', role: 'topwear', count: 2, seen: 2 }, { layer: 'back-hair', role: 'back-hair', count: 3, seen: 1 }])
})

test('painted points are the mask pixels at alpha 128 and over', () => {
  const data = new Uint8ClampedArray(4 * 4 * 4)
  data[(1 * 4 + 2) * 4 + 3] = 200
  data[(2 * 4 + 2) * 4 + 3] = 100
  assert.deepEqual(paintedPoints({ width: 4, height: 4, data }, 1), [{ x: 2.5, y: 1.5 }])
})

test('pixels moved are one assign step each, after the pieces added, and read back the same', () => {
  const draft = {
    changes: {},
    assigned: [{ target: 'objects:added-a', label: '胸针', from: 'topwear', mask: 'a'.repeat(64), x: 3, y: 4, mount: 'torso' }],
    unmatched: [],
  }
  const record = recordFrom(draft, [], 'p')
  assert.deepEqual(record.steps, [{ op: 'assign', target: 'objects:added-a', label: '胸针', from: 'topwear', mask: 'a'.repeat(64), x: 3, y: 4, mount: 'torso' }])
  assert.ok(sameDraft(draftFrom(record, []), draft, []))
})

test('joints put elsewhere are joint steps, last; read back the same; an unknown joint is left as it was', () => {
  const draft = { changes: {}, joints: { elbowL: [212.5, 640] as [number, number] }, unmatched: [] }
  const record = recordFrom(draft, [], 'p')
  assert.deepEqual(record.steps, [{ op: 'joint', target: 'elbowL', x: 212.5, y: 640 }])
  assert.ok(sameDraft(draftFrom(record, []), draft, []))
  const odd = draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'p' }, steps: [{ op: 'joint', target: 'tail', x: 0, y: 0 }] }, [])
  assert.equal(odd.joints, undefined)
  assert.equal(odd.unmatched.length, 1)
})

test('a joint not found is put by the one it hangs from, outward on its side, in shares of the canvas when the face is not known', () => {
  const at = { nose: [500, 300] as [number, number], elbowL: [200, 900] as [number, number], elbowR: [800, 900] as [number, number] }
  const size = bodyOf({ layers: [] }, { width: 1000, height: 1500 })
  assert.deepEqual(placeMissing('wristL', at, size), [130, 1125])
  assert.deepEqual(placeMissing('eyeL', at, size), [460, 265])
  assert.deepEqual(placeMissing('eyeR', at, size), [540, 265], 'the eyes apart')
  assert.deepEqual(placeMissing('earR', at, size), [595, 280], 'past the eye it hangs from (put first as well)')
  assert.deepEqual(placeMissing('ankleL', { nose: [500, 1400] }, size)[1], 1500, 'kept on the canvas')
  assert.deepEqual(placeMissing('nose', {}, size), [500, 750])
})

test('on a package with no skeleton, joints are put by its face and the ground, not the canvas', () => {
  // The anchors of a full-body package, and the joints its import found: the figure is a third of the canvas's width.
  const anchors = {
    eyeL: { icx: 1658, icy: 510 }, eyeR: { icx: 1847, icy: 512 }, mouth: { cx: 1752, cy: 630 },
    face: { x0: 1558, x1: 1958 }, groundY: 3970,
  }
  const found = {
    nose: [1741, 563], earL: [1550, 519], earR: [1932, 525], shoulderL: [1480, 920], shoulderR: [2002, 913], elbowL: [1309, 1384], elbowR: [2186, 1409],
    wristL: [1162, 1829], wristR: [2301, 1848], hipL: [1550, 1899], hipR: [1938, 1892], kneeL: [1601, 2637], kneeR: [1868, 2643], ankleL: [1576, 3527], ankleR: [1862, 3514],
    heelL: [1601, 3609], heelR: [1818, 3584], bigToeL: [1627, 3832], bigToeR: [1798, 3838], smallToeL: [1506, 3794], smallToeR: [1919, 3800],
  }
  const body = bodyOf({ layers: [], anchors } as Playback, { width: 3504, height: 4096 })
  assert.deepEqual(placeMissing('eyeL', {}, body), [1658, 510])
  for (const [name, [x, y]] of Object.entries(found)) {
    const [px, py] = placeMissing(name, {}, body)
    // Within a quarter of her face's width.
    assert.ok(Math.hypot(px - x, py - y) <= 100, `${name} at ${px}, ${py}, not by ${x}, ${y}`)
  }
})

test('what a layer draws is found in the clear space around it', () => {
  const data = new Uint8ClampedArray(6 * 5 * 4)
  assert.equal(drawnBounds({ width: 6, height: 5, data }), null)
  data[(1 * 6 + 2) * 4 + 3] = 1
  data[(3 * 6 + 4) * 4 + 3] = 255
  assert.deepEqual(drawnBounds({ width: 6, height: 5, data }), { left: 2, top: 1, right: 5, bottom: 4 })
})

test('a piece taken from another figure moves with the face or the neck it sat by', () => {
  const from = { layers: [], anchors: { face: { cx: 590, cy: 472 }, neckPivot: { x: 602, y: 743 } } } as Playback
  const to = { layers: [], anchors: { face: { cx: 1722.4, cy: 442.3 }, neckPivot: { x: 1743.7, y: 798.2 } } } as Playback
  assert.deepEqual(shiftBetween(from, to, true), [1132, -30])
  assert.deepEqual(shiftBetween(from, to, false), [1142, 55])
  assert.deepEqual(shiftBetween({ layers: [] }, to, true), [0, 0])
})
