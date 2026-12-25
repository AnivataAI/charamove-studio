import type { PieceRow } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draftFrom, groundOf, named, recordFrom, sameDraft, tintOf, withChange } from './edits.ts'

const row = (target: string, layers: string[], label?: string): PieceRow => ({ target, role: 'topwear', label, layers, holdsSkin: false, mixedParts: false, hangsFrom: [0, 0] })
const rows = [row('topwear', ['topwear']), row('topwear:coat', ['topwear:coat.front', 'topwear:coat.back'], 'Coat')]
const none = { changes: {}, unmatched: [] }
const drawn = { of: 'a'.repeat(64), image: 'b'.repeat(64) }

test('a layer drawn over is put back by its own name before its colour, and is read back to its piece', () => {
  const draft = withChange(none, 'topwear:coat', { recolor: { hue: 10, saturation: 0, lightness: 0 }, redrawn: { 'topwear:coat.back': drawn }, name: ' Cardigan ' })
  const record = recordFrom(draft, rows, 'master')
  assert.deepEqual(record.steps.map(step => [step.op, step.target]), [['rename', 'topwear:coat'], ['replace', 'topwear:coat.back'], ['recolor', 'topwear:coat']])
  assert.deepEqual(record.steps[0], { op: 'rename', target: 'topwear:coat', label: 'Cardigan' })
  const back = draftFrom(record, rows)
  assert.deepEqual(back.changes['topwear:coat'].redrawn, { 'topwear:coat.back': drawn })
  assert.deepEqual(back.unmatched, [])
  assert.ok(sameDraft(draft, back, rows))
})

test('a layer is drawn over on what splitting and taking off leave, not on its own colour', () => {
  const assigned = [{ from: 'topwear', target: 'topwear:pin', mask: 'c'.repeat(64) }] as never
  const both = { 'topwear:coat.front': drawn, 'topwear:coat.back': drawn }
  const draft = { ...none, assigned, changes: { 'topwear': { removed: true }, 'topwear:coat': { redrawn: both, recolor: { hue: 10, saturation: 0, lightness: 0 } } } }
  assert.deepEqual(recordFrom(draft, rows, 'master').steps.map(step => step.op), ['assign', 'remove', 'replace', 'replace', 'recolor'])
  assert.deepEqual(groundOf(draft, rows, 'master').steps.map(step => step.op), ['assign', 'remove'])
  // Two layers of one piece in either order are the same draft.
  assert.ok(sameDraft(draft, draftFrom(recordFrom(draft, rows, 'master'), rows), rows))
  const turned = { 'topwear:coat.back': drawn, 'topwear:coat.front': drawn }
  assert.ok(sameDraft(draft, { ...draft, changes: { ...draft.changes, 'topwear:coat': { ...draft.changes['topwear:coat'], redrawn: turned } } }, rows))
})

test('a new picture for a layer that is gone is kept, not lost', () => {
  const record = recordFrom(withChange(none, 'topwear:coat', { redrawn: { 'topwear:coat.back': drawn } }), rows, 'master')
  const back = draftFrom(record, rows.slice(0, 1))
  assert.deepEqual(back.unmatched, record.steps)
})

test('a piece under a new name; an empty one is no name, and nothing left is no change', () => {
  const draft = withChange(none, 'topwear:coat', { name: 'Cardigan' })
  assert.deepEqual(named(rows, draft.changes).map(row => row.label), [undefined, 'Cardigan'])
  assert.equal(named(rows, draft.changes)[0], rows[0])
  assert.deepEqual(named(rows, { 'topwear:coat': { name: ' ' } })[1], rows[1])
  assert.deepEqual(recordFrom(withChange(none, 'topwear:coat', { name: ' ' }), rows, 'master').steps, [])
  assert.deepEqual(withChange(draft, 'topwear:coat', { name: undefined, redrawn: undefined }).changes, {})
})

test('a colour becomes part of what is drawn from words only where it is on those layers alone', () => {
  const recolor = { hue: 120, saturation: 0, lightness: 0 }
  const arm: PieceRow = { ...row('arm:L', ['arm-l', 'arm-l-up']), arms: [{ gesture: 'rest' }, { gesture: 'up' }] as never }
  const playback = { layers: [{ name: 'topwear' }, { name: 'topwear:coat.front' }, { name: 'arm-l' }] } as never
  const [shirt, coat] = rows
  const sleeve = [{ target: 'topwear', layer: 'arm-l-up' }]
  assert.equal(tintOf(coat, {}, playback, []), 'none')
  assert.equal(tintOf(coat, { [coat.target]: { recolor } }, playback, sleeve), 'folds')
  // The shirt's sleeves are in the arm's pictures: they go by its colour, whichever of the two is drawn.
  assert.equal(tintOf(shirt, { topwear: { recolor } }, playback, sleeve), 'stays')
  assert.equal(tintOf(arm, { topwear: { recolor } }, playback, sleeve), 'stays')
  assert.equal(tintOf(arm, { [coat.target]: { recolor } }, playback, sleeve), 'none')
  // Told by the package itself, or not to be found out.
  const marked = { layers: [{ name: 'topwear', pieceRegions: [{ piece: coat.target }] }] } as never
  assert.equal(tintOf(coat, { [coat.target]: { recolor } }, marked, []), 'stays')
  assert.equal(tintOf(coat, { [coat.target]: { recolor } }, playback, null), 'stays')
  assert.equal(tintOf(arm, { topwear: { recolor } }, playback, null), 'stays')
  assert.equal(tintOf(shirt, { [coat.target]: { recolor } }, playback, null), 'none')
})
