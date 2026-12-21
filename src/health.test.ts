import type { Playback } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { healthOf } from './health.ts'

const at = (x: number, w: number) => ({ x, y: 0, w, h: 0.5 })
const figure = (more: object = {}) => ({
  version: 9,
  anchors: {},
  turnKeyforms: {},
  layers: [
    { name: 'face', role: 'face', atlas: at(0, 0.1) },
    { name: 'topwear:coat', role: 'topwear', piece: 'topwear:coat', atlas: at(0.1, 0.2) },
    { name: 'topwear:coat.back', role: 'topwear', piece: 'topwear:coat', atlas: at(0.1, 0.2) },
    { name: 'neckwear:bow', role: 'neckwear', piece: 'neckwear:bow', atlas: at(0.3, 0.4) },
  ],
  pieces: { version: 1, pieces: [
    { id: 'topwear:coat', label: 'Coat', kind: 'garment', hiddenComplete: true },
    { id: 'neckwear:bow', label: 'Bow', kind: 'accessory', over: ['topwear:coat'] },
  ] },
  ...more,
}) as unknown as Playback

test('a package with nothing in the way: what it holds and what takes the most', () => {
  const { counts, notes, largest } = healthOf(figure(), { width: 2048, height: 4096 })
  assert.deepEqual(counts.map(({ of, value, close }) => [of, value, close]), [['layers', 4, false], ['parts', 0, false], ['pieces', 2, false], ['atlas', 4096, false]])
  assert.deepEqual(notes, [])
  // The coat's two layers are drawn from one place.
  assert.deepEqual(largest.map(({ row, share }) => [row.target, Math.round(share * 100)]), [['neckwear:bow', 20], ['topwear:coat', 10]])
})

test('what will be in the way is told', () => {
  const kinds = (more: object) => healthOf(figure(more), { width: 1, height: 1 }).notes.map(note => note.kind)
  const pieces = (hiddenComplete?: boolean) => ({ version: 1, pieces: [
    { id: 'topwear:coat', label: 'Coat', kind: 'garment', hiddenComplete },
    { id: 'neckwear:bow', label: 'Bow', kind: 'accessory', over: ['topwear:coat'] },
  ] })
  assert.deepEqual(kinds({ pieces: pieces(false) }), ['hidden'])
  assert.deepEqual(kinds({ pieces: pieces() }), ['hidden'])
  assert.deepEqual(kinds({ turnKeyforms: undefined, anchors: undefined }), ['noAnchors'])
  assert.deepEqual(kinds({ version: 7, pieces: undefined }), ['whole', 'holdsSkin'])
  // A piece that cannot be changed is not told to be large.
  assert.deepEqual(healthOf(figure({ version: 7, pieces: undefined }), { width: 1, height: 1 }).largest.map(({ row }) => row.role), ['neckwear'])
  assert.deepEqual(healthOf(figure(), { width: 7400, height: 10 }).counts.at(-1), { of: 'atlas', value: 7400, limit: 8192, close: true })
})
