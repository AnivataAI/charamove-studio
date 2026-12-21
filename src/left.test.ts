import type { Draft } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pieceRows } from './edits.ts'
import { takeOver } from './left.ts'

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
