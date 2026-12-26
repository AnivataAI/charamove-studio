import type { By } from './animate/filmStore.ts'
import type { Draft } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FigureLog } from './figureLog.ts'

/** A figure whose pieces an AI renames, and whose page steps back. */
function figure() {
  const log = new FigureLog()
  const ai: By = { source: 'agent', name: 'c' }
  const past: Draft[] = [{ changes: {}, unmatched: [] }]
  const put = (draft: Draft) => {
    past.push(draft)
    log.see('m', draft)
  }
  log.see('m', past[0])
  return {
    names: () => Object.keys(past.at(-1)!.changes),
    edit: (piece: string) => log.as(ai, piece, () => put({ ...past.at(-1)!, changes: { ...past.at(-1)!.changes, [piece]: { name: piece } } })),
    undo: (again = false) => {
      const own = log.own(ai, again)
      if (!own) return null
      log.as(ai, own.label, () => put(own.without(past.at(-1)!)), !again)
      own.taken()
      return own.label
    },
    stepBack: () => {
      past.pop()
      log.see('m', past.at(-1)!)
    },
  }
}

test('an AI does again what it took back, in turn', () => {
  const { names, edit, undo } = figure()
  edit('a')
  edit('b')
  assert.deepEqual([undo(), undo(), names()], ['b', 'a', []])
  assert.deepEqual([undo(true), undo(true), undo(true), names()], ['a', 'b', null, ['a', 'b']])
})

test('what the user steps back over is not gone past, nor in the way', () => {
  const one = figure()
  one.edit('a')
  one.edit('b')
  one.undo()
  one.undo()
  one.undo(true)
  one.stepBack()
  // The user would not have a again: b was made upon it.
  assert.deepEqual([one.undo(true), one.names()], [null, []])
  const other = figure()
  other.edit('a')
  other.edit('b')
  other.undo()
  other.undo()
  other.stepBack()
  assert.deepEqual([other.undo(true), other.names()], ['b', ['a', 'b']])
})
