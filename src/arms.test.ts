import assert from 'node:assert/strict'
import { test } from 'node:test'
import { armRows, draftFrom, groundOf, pieceRows, previewFrom, recordFrom, sameDraft, withChange, withRegions } from './edits.ts'

const playback = {
  version: 7,
  layers: [
    { name: 'topwear', role: 'topwear' },
    { name: 'arm-variant-hand-wave-left', role: 'arm-variant-hand', side: 'L' },
    { name: 'arm-variant-chin-left', role: 'arm-variant', side: 'L', armVariant: { gesture: 'chin' } },
    { name: 'arm-variant-wave-left', role: 'arm-variant', side: 'L', armVariant: { gesture: 'wave' } },
    { name: 'handwear-L', role: 'handwear', side: 'L' },
    { name: 'handwear-R', role: 'handwear', side: 'R' },
  ],
}

test('each arm is a row of its pictures: hanging first, then each gesture, the arm before its hand', () => {
  const [left, right, ...more] = armRows(playback)
  assert.equal(more.length, 0)
  assert.deepEqual(left.layers, ['handwear-L', 'arm-variant-wave-left', 'arm-variant-hand-wave-left', 'arm-variant-chin-left'])
  assert.deepEqual(left.arms, [{ gesture: 'rest', hand: false }, { gesture: 'wave', hand: false }, { gesture: 'wave', hand: true }, { gesture: 'chin', hand: false }])
  assert.deepEqual([right.target, right.layers], ['handwear@r', ['handwear-R']])
  assert.deepEqual(armRows({ layers: [{ name: 'topwear', role: 'topwear' }] }), [])
  assert.ok(pieceRows(playback).every(row => !row.arms), 'an arm is not a piece')
})

test('an arm drawn over is a step for that picture alone, read back the same', () => {
  const rows = [...pieceRows(playback), ...armRows(playback)]
  const drawn = { of: 'a'.repeat(64), image: 'b'.repeat(64) }
  const draft = withChange({ changes: {}, unmatched: [] }, 'handwear@l', { redrawn: { 'arm-variant-wave-left': drawn } })
  const record = recordFrom(draft, rows, 'm')
  assert.deepEqual(record.steps, [{ op: 'replace', target: 'arm-variant-wave-left', ...drawn }])
  assert.deepEqual(draftFrom(record, rows), draft)
  assert.deepEqual(previewFrom(draft, rows, null), { hidden: [], recolor: [], selected: [], chains: {} })
})

test('a recoloured garment takes its sleeve along: marked before the colour and after an arm drawn over, found anew each time', () => {
  const playback = {
    version: 9,
    layers: [
      { name: 'coat', role: 'topwear', piece: 'topwear:coat' },
      { name: 'bow', role: 'neckwear', piece: 'neckwear:bow' },
      { name: 'handwear-L', role: 'handwear', side: 'L' },
    ],
  }
  const rows = [...pieceRows(playback), ...armRows(playback)]
  const drawn = { of: 'a'.repeat(64), image: 'b'.repeat(64) }
  const colour = { hue: 20, saturation: 0, lightness: 0 }
  const draft = { changes: { 'topwear:coat': { recolor: colour }, 'neckwear:bow': { recolor: colour }, 'handwear@l': { redrawn: { 'handwear-L': drawn } } }, unmatched: [] }
  const region = { op: 'region' as const, target: 'topwear:coat', layer: 'handwear-L', mask: 'c'.repeat(64), x: 3, y: 4 }
  const record = withRegions(recordFrom(draft, rows, 'm'), [region])
  assert.deepEqual(record.steps.map(step => step.op), ['replace', 'region', 'recolor', 'recolor'])
  assert.deepEqual(draftFrom(record, rows), draft)
  assert.ok(sameDraft(draftFrom(record, rows), draft, rows))
  assert.deepEqual(groundOf(draft, rows, 'm').steps, [])
  // One of a piece that is not here stays as it was.
  const other = { ...region, target: 'topwear:gone' }
  assert.deepEqual(draftFrom({ ...record, steps: [other] }, rows).unmatched, [other])
  // So does a step of a kind that is not known yet.
  const later = { op: 'later', target: 'topwear:coat' } as never
  assert.deepEqual(draftFrom({ ...record, steps: [later] }, rows).unmatched, [later])
  assert.deepEqual(withRegions(recordFrom({ changes: {}, unmatched: [] }, rows, 'm'), [region]).steps, [])

  const sleeve = { target: 'topwear:coat', layer: 'handwear-L', mask: { width: 1, height: 1, pixels: new Uint8ClampedArray(4) }, x: 0, y: 0 }
  assert.deepEqual(previewFrom(draft, rows, null, [sleeve]).recolor, [
    { layers: ['coat'], piece: 'topwear:coat', ...colour, marks: [sleeve] },
    { layers: ['bow'], piece: 'neckwear:bow', ...colour },
  ])
})
