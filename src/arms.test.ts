import assert from 'node:assert/strict'
import { test } from 'node:test'
import { armRows, draftFrom, pieceRows, previewFrom, recordFrom, withChange } from './edits.ts'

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
  assert.deepEqual(previewFrom(draft, rows, null), { hidden: [], recolor: [], selected: [] })
})
