import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changed, redone, RUN_GAP, settled, startOf, STEPS_KEPT, throughout, undone } from './history.ts'

test('a change can be undone and redone; a new change drops what was undone', () => {
  let history = changed(changed(startOf('a'), 'b'), 'c')
  history = undone(history)
  assert.equal(history.present, 'b')
  assert.equal(redone(history).present, 'c')
  history = changed(history, 'd')
  assert.deepEqual([history.past, history.present, history.future], [['a', 'b'], 'd', []])
})

test('with nothing to undo or redo, nothing happens', () => {
  const history = startOf(1)
  assert.equal(undone(history), history)
  assert.equal(redone(history), history)
  assert.equal(changed(history, 1), history)
})

test('a run of changes to one thing is one step; a pause or another thing starts the next', () => {
  let history = changed(startOf(0), 1, 'hue', 0)
  history = changed(history, 2, 'hue', RUN_GAP - 1)
  assert.deepEqual(history.past, [0])
  history = changed(history, 3, 'hue', RUN_GAP * 3)
  assert.deepEqual(history.past, [0, 2])
  history = changed(history, 4, 'lightness', RUN_GAP * 3)
  history = changed(history, 5, undefined, RUN_GAP * 3)
  history = changed(history, 6, undefined, RUN_GAP * 3)
  assert.deepEqual(history.past, [0, 2, 3, 4, 5])
})

test('a change right after an undo is a step of its own', () => {
  let history = changed(changed(startOf(0), 1, 'hue', 0), 2, 'x', 1)
  history = changed(undone(history), 3, 'hue', 2)
  assert.deepEqual(history.past, [0, 1])
})

test('only so many steps are kept, the newest', () => {
  let history = startOf(0)
  for (let n = 1; n <= STEPS_KEPT + 5; n += 1) history = changed(history, n)
  assert.equal(history.past.length, STEPS_KEPT)
  assert.equal(history.past[0], 5)
})

test('what is learnt later goes into every step', () => {
  const history = throughout(undone(changed(changed(startOf(1), 2), 3)), value => value * 10)
  assert.deepEqual([history.past, history.present, history.future], [[10], 20, [30]])
})

test('the same value made again is no step', () => {
  const history = changed(startOf({ hue: 1 }), { hue: 2 })
  assert.equal(changed(history, { hue: 2 }), history)
})

test('after a save, the next change is a step of its own', () => {
  const dragged = changed(changed(startOf(0), 1, 'hue', 0), 2, 'hue', 100)
  assert.deepEqual(changed(dragged, 3, 'hue', 200).past, [0])
  assert.deepEqual(changed(settled(dragged), 3, 'hue', 200).past, [0, 2])
})
