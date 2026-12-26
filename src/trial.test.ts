import type { Draft } from './edits'
import assert from 'node:assert/strict'
import test from 'node:test'
import { needingTrial } from './trial.ts'

const draft = (part: Partial<Draft>): Draft => ({ changes: {}, unmatched: [], ...part })

test('what the preview draws itself needs no trial', () => {
  assert.deepEqual(needingTrial(draft({})), [])
  assert.deepEqual(needingTrial(draft({ changes: { a: { recolor: { hue: 10, saturation: 0, lightness: 0 }, name: 'x' }, b: { removed: true } }, reaches: { 'wave@l': { out: 0.1, up: 0 } } })), [])
})

test('motion, order, redrawn pictures and joints do, also a motion taken away', () => {
  assert.deepEqual(needingTrial(draft({ changes: { a: { motion: null }, b: { order: { above: 'a' } }, c: { redrawn: { layer: { of: 'x', image: 'y' } } } }, joints: { nose: [1, 2] } })), ['motion', 'order', 'joint', 'redraw'])
})

test('not those of a piece that is taken off', () => {
  assert.deepEqual(needingTrial(draft({ changes: { a: { removed: true, motion: null, order: { above: 'b' } } } })), [])
})

test('what was split off shows by itself once it is cut out', () => {
  const pin = { target: 'objects:split-a', label: 'pin', from: 'topwear', mask: 'm', x: 1, y: 2 }
  assert.deepEqual([needingTrial(draft({ assigned: [pin] })), needingTrial(draft({ assigned: [pin] }), true)], [['split'], []])
})
