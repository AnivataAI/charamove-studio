import type { PieceRow } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draftFrom, named, recordFrom, sameDraft, withChange } from './edits.ts'

const row = (target: string, layers: string[], label?: string): PieceRow => ({ target, role: 'topwear', label, layers, holdsSkin: false, mixedParts: false, hangsFrom: [0, 0] })
const rows = [row('topwear', ['topwear']), row('topwear:coat', ['topwear:coat.front', 'topwear:coat.back'], 'Coat')]
const none = { changes: {}, unmatched: [] }
const drawn = { of: 'a'.repeat(64), image: 'b'.repeat(64) }

test('a layer drawn over comes first in the record, by its own name, and is read back to its piece', () => {
  const draft = withChange(none, 'topwear:coat', { recolor: { hue: 10, saturation: 0, lightness: 0 }, redrawn: { 'topwear:coat.back': drawn }, name: ' Cardigan ' })
  const record = recordFrom(draft, rows, 'master')
  assert.deepEqual(record.steps.map(step => [step.op, step.target]), [['replace', 'topwear:coat.back'], ['recolor', 'topwear:coat'], ['rename', 'topwear:coat']])
  assert.deepEqual(record.steps[2], { op: 'rename', target: 'topwear:coat', label: 'Cardigan' })
  const back = draftFrom(record, rows)
  assert.deepEqual(back.changes['topwear:coat'].redrawn, { 'topwear:coat.back': drawn })
  assert.deepEqual(back.unmatched, [])
  assert.ok(sameDraft(draft, back, rows))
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
