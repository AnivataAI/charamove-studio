import type { Playback } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draftFrom, pieceRows, previewFrom, recordFrom, rowOfLayer, sameRecord, withChange } from './edits.ts'

/** A package split the old way, as the site's figures are today. */
const coarse: Playback = {
  version: 7,
  layers: [
    { name: 'back-hair', role: 'back-hair' },
    { name: 'handwear-L', role: 'handwear' },
    { name: 'topwear', role: 'topwear' },
    { name: 'neckwear', role: 'neckwear' },
    { name: 'face', role: 'face' },
    { name: 'recovered-earwear', role: 'earwear' },
    { name: 'recovered-earwear-2', role: 'earwear' },
    { name: 'headwear', role: 'headwear' },
    { name: 'headwear.clip', role: 'headwear' },
  ],
}

/** A package split piece by piece (version 9). */
const split: Playback = {
  version: 9,
  layers: [
    { name: 'skin', role: 'topwear', piece: 'skin' },
    { name: 'topwear:cardigan', role: 'topwear', piece: 'topwear:cardigan' },
    { name: 'topwear:cardigan.lining', role: 'topwear', piece: 'topwear:cardigan' },
    { name: 'topwear:bow', role: 'topwear', piece: 'topwear:bow' },
    { name: 'earwear:birdcage@l', role: 'earwear', piece: 'earwear:birdcage@l' },
  ],
  pieces: { pieces: [
    { id: 'skin', kind: 'body' },
    { id: 'topwear:cardigan', label: '开衫', kind: 'garment' },
    { id: 'topwear:bow', label: '领结', kind: 'accessory' },
    { id: 'earwear:birdcage@l', label: '鸟笼耳饰', kind: 'accessory' },
  ] },
}

test('an old split gives a row per worn layer; a garment holding skin is shown, not changed', () => {
  const rows = pieceRows(coarse)
  assert.deepEqual(rows.map(row => [row.target, row.ordinal, row.holdsSkin]), [
    ['topwear', undefined, true],
    ['neckwear', undefined, false],
    ['recovered-earwear', 1, false],
    ['recovered-earwear-2', 2, false],
    ['headwear', undefined, false],
  ])
  assert.deepEqual(rows.find(row => row.target === 'headwear')?.layers, ['headwear', 'headwear.clip'])
})

test('a piece split gives a row per piece, with its label; the body is not one', () => {
  const rows = pieceRows(split)
  assert.deepEqual(rows.map(row => [row.target, row.label, row.layers.length, row.holdsSkin]), [
    ['topwear:cardigan', '开衫', 2, false],
    ['topwear:bow', '领结', 1, false],
    ['earwear:birdcage@l', '鸟笼耳饰', 1, false],
  ])
  assert.equal(rowOfLayer(rows, 'topwear:cardigan.lining')?.target, 'topwear:cardigan')
})

test('a draft is one whole record: colours, then places, then what is off, then what fit nothing', () => {
  const rows = pieceRows(split)
  let draft = draftFrom(undefined, rows)
  draft = withChange(draft, 'earwear:birdcage@l', { removed: true })
  draft = withChange(draft, 'topwear:bow', { recolor: { hue: 120, saturation: 0, lightness: -10 }, order: { above: 'front-hair' } })
  draft = { ...draft, unmatched: [{ op: 'remove', target: 'headwear:gone' }] }
  const record = recordFrom(draft, rows, 'portrait')
  assert.deepEqual(record, {
    recordVersion: 1,
    basis: { sourceMasterAssetId: 'portrait' },
    steps: [
      { op: 'recolor', target: 'topwear:bow', hue: 120, saturation: 0, lightness: -10 },
      { op: 'order', target: 'topwear:bow', above: 'front-hair' },
      { op: 'remove', target: 'earwear:birdcage@l' },
      { op: 'remove', target: 'headwear:gone' },
    ],
  })

  // Read back, as the package stores it (keys sorted), it is the same draft and the same record.
  const stored = JSON.parse(JSON.stringify(record, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
    : value))
  assert.deepEqual(draftFrom(stored, rows), draft)
  assert.ok(sameRecord(stored, record))
  assert.ok(!sameRecord(undefined, record))
})

test('a change undone leaves nothing behind; a colour of no shift is no step', () => {
  const rows = pieceRows(coarse)
  let draft = withChange(draftFrom(undefined, rows), 'neckwear', { recolor: { hue: 0, saturation: 0, lightness: 0 } })
  assert.deepEqual(draft.changes, {})
  draft = withChange(draft, 'neckwear', { removed: true })
  draft = withChange(draft, 'neckwear', { removed: false })
  assert.deepEqual(recordFrom(draft, rows, 'p').steps, [])
})

test('the preview hides what is off, shifts what is recoloured and marks the chosen piece', () => {
  const rows = pieceRows(split)
  let draft = withChange(draftFrom(undefined, rows), 'topwear:cardigan', { recolor: { hue: 30, saturation: 10, lightness: 0 } })
  draft = withChange(draft, 'earwear:birdcage@l', { removed: true, recolor: { hue: 90, saturation: 0, lightness: 0 } })
  assert.deepEqual(previewFrom(draft, rows, 'topwear:bow'), {
    hidden: ['earwear:birdcage@l'],
    recolor: [{ layers: ['topwear:cardigan', 'topwear:cardigan.lining'], hue: 30, saturation: 10, lightness: 0 }],
    selected: ['topwear:bow'],
  })
})
