import type { Draft } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { draftFrom, pieceRows } from './edits.ts'
import { readDraft, takeOver } from './left.ts'

const playback = (...names: string[]) => ({ layers: names.map(name => ({ name, role: name.split('-')[0] })) }) as Parameters<typeof pieceRows>[0]
const NONE: Draft = { changes: {}, unmatched: [] }
const off = (...targets: string[]): Draft => ({ changes: Object.fromEntries(targets.map(target => [target, { removed: true }])), unmatched: [] })
const rows = pieceRows(playback('earwear', 'neckwear'))
const now = { shown: 'second', master: 'picture', saved: NONE }

test('a draft made looking at what the site has goes on', () => {
  const taken = takeOver({ shown: 'second', master: 'picture', draft: off('earwear') }, now, rows)
  assert.deepEqual(taken, { state: 'left', draft: off('earwear'), changed: false, lost: 0 })
})

test('one made before the site changed goes on, and that is told', () => {
  const taken = takeOver({ shown: 'first', master: 'picture', draft: off('earwear') }, now, rows)
  assert.ok(taken.state === 'left' && taken.changed)
})

test('changes to pieces that are gone are counted, not dropped unsaid', () => {
  const taken = takeOver({ shown: 'first', master: 'picture', draft: off('earwear', 'eyewear') }, now, rows)
  assert.ok(taken.state === 'left')
  assert.deepEqual([taken.draft.changes, taken.lost], [off('earwear').changes, 1])
  // All of them: nothing is left to save, and it is still said.
  const all = takeOver({ shown: 'first', master: 'picture', draft: off('eyewear') }, now, rows)
  assert.ok(all.state === 'left' && all.lost === 1)
})

test('what the site has by now is not unsaved', () => {
  assert.deepEqual(takeOver({ shown: 'first', master: 'picture', draft: off('earwear') }, { ...now, saved: off('earwear') }, rows), { state: 'saved' })
})

test('a draft is not put on another picture', () => {
  assert.deepEqual(takeOver({ shown: 'first', master: 'old picture', draft: off('earwear') }, now, rows), { state: 'unfit' })
  assert.deepEqual(takeOver({ shown: 'first', master: 'picture', draft: {} as Draft }, now, rows), { state: 'unfit' })
})

test('bones put elsewhere are left with the draft', () => {
  const moved = { ...now.saved, turns: { 'face up': { x: 4, y: 0, wide: 1, high: 1 } } }
  assert.deepEqual(readDraft(JSON.parse(JSON.stringify(moved)), rows)?.draft.turns, moved.turns)
  // Nothing else is changed, and it is still not what the site has.
  assert.equal(takeOver({ shown: 'second', master: 'picture', draft: moved }, now, rows).state, 'left')
  // One that could not be written down is not taken up.
  assert.equal(readDraft({ ...now.saved, turns: { 'face up': { x: null } } }, rows)?.draft.turns, undefined)
})

test('bones that do not read as such are left out, and the others kept', () => {
  const arm = { shoulder: [1, 2], elbow: [3, 4], wrist: [5, 6] }
  const read = readDraft({ ...now.saved, arms: { a: {}, b: arm }, chains: { c: [[[1, 2]]], d: [[[1, 2], [3, 4]]] }, hair: { e: [{ x: 1 }] }, anchors: { mouth: [1, 2], tail: [1, 2] }, turns: { ' up': { x: 0, y: 0, wide: 1, high: 1 } } }, rows)?.draft
  assert.deepEqual([read?.arms, read?.chains, read?.hair, read?.anchors, read?.turns], [{ b: arm }, { d: [[[1, 2], [3, 4]]] }, undefined, { mouth: [1, 2] }, undefined])
})

test('bones the record has no room for are left out, not kept to make every save fail', () => {
  const turn = { x: 0, y: 0, wide: 1, high: 1 }
  const strand = { x: 1, rootY: 0, tipY: 9 }
  const read = readDraft({ ...NONE, turns: { 'face up': turn, 'face down': { ...turn, wide: 9 } }, hair: { a: [strand, { ...strand, x: 2 }], b: [strand, strand], c: [{ ...strand, tipY: 0 }] }, anchors: { mouth: [1, 2], neckPivot: [99999, 2] } }, rows)?.draft
  assert.deepEqual([read?.turns, Object.keys(read?.hair ?? {}), read?.anchors], [{ 'face up': turn }, ['a'], { mouth: [1, 2] }])
})

test('changes of what was split off are of a piece that is there', () => {
  const assigned = [{ target: 'objects:split-a', label: 'pin', from: 'neckwear', mask: 'm', x: 1, y: 2 }]
  const read = readDraft({ ...off('objects:split-a'), assigned }, rows)
  assert.deepEqual([read?.lost, read?.draft.changes, read?.draft.assigned], [0, off('objects:split-a').changes, assigned])
})

test('what a file says was added or changed is taken up only when it reads as such', () => {
  const shape = { image: 'h', width: 4, height: 4, scale: 100, turn: 0, flip: false, middle: [2, 2] }
  const pin = { target: 'headwear:x', label: 'pin', image: 'h', width: 4, height: 4, x: 1, y: 2, mount: 'face', place: { above: 'face' }, motion: null }
  const added = [
    { ...pin, asks: { shape } },
    { ...pin, target: 'headwear:a', motion: {} },
    { ...pin, target: 'headwear:b', asks: { shape: { ...shape, scale: 1e9 } } },
    { ...pin, target: 'headwear:c', x: null },
    { ...pin, target: 'headwear:d', place: {} },
    null,
  ]
  const read = readDraft({ changes: { earwear: { recolor: { hue: 'x' } }, neckwear: { removed: true } }, added, unmatched: [null, { op: 'remove', target: 'z' }] }, rows)
  assert.deepEqual([read?.draft.added, read?.draft.changes, read?.draft.unmatched], [[added[0]], { neckwear: { removed: true } }, [{ op: 'remove', target: 'z' }]])
  assert.equal(read?.lost, 6)
})

test('a piece added in what was saved stays in a draft, its picture not looked at yet', () => {
  const hat = { op: 'add' as const, target: 'headwear:x', label: 'hat', image: 'h', x: 1, y: 2, mount: 'face', above: 'face', motion: null }
  const draft = draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'p' }, steps: [hat] }, rows)
  assert.equal(draft.added?.length, 1)
  assert.deepEqual(readDraft(JSON.parse(JSON.stringify(draft)), rows)?.draft.added, JSON.parse(JSON.stringify(draft.added)))
})
