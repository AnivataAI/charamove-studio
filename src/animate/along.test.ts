import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FASTEST, NEAR, paceAt, wheelAlong } from './along.ts'

const turn = (more: Partial<WheelEvent> = {}) => ({ deltaX: 0, deltaY: 100, deltaMode: 0, shiftKey: false, ...more })

test('a drag held at an edge takes the rows along there only, and faster further out', () => {
  assert.equal(paceAt(500, 92, 1000), 0)
  assert.equal(paceAt(1000 - NEAR, 92, 1000), 0)
  const [near, at] = [paceAt(990, 92, 1000), paceAt(1000, 92, 1000)]
  assert.ok(near > 0 && at > near)
  assert.equal(paceAt(1400, 92, 1000), FASTEST)
  assert.equal(paceAt(92, 92, 1000), -at)
  assert.equal(paceAt(-300, 92, 1000), -FASTEST)
})

test('what is pressed near an edge does not go along until it is taken further out', () => {
  assert.equal(paceAt(100, 92, 1000, 98), 0)
  assert.ok(paceAt(90, 92, 1000, 98) < 0)
  assert.equal(paceAt(985, 92, 1000, 990), 0)
  assert.ok(paceAt(999, 92, 1000, 990) > 0)
})

test('the wheel goes along the time on the ruler, with Shift, and where no rows are hidden', () => {
  assert.equal(wheelAlong(turn(), 800, true, true), 100)
  assert.equal(wheelAlong(turn({ shiftKey: true }), 800, false, true), 100)
  assert.equal(wheelAlong(turn({ deltaY: -100 }), 800, false, false), -100)
})

test('the wheel goes down the rows where there are more, and what goes sideways by itself is left to the page', () => {
  assert.equal(wheelAlong(turn(), 800, false, true), null)
  assert.equal(wheelAlong(turn({ deltaX: 40, deltaY: 3 }), 800, true, false), null)
})

test('a wheel that counts in lines or pages goes as far', () => {
  assert.equal(wheelAlong(turn({ deltaY: 3, deltaMode: 1 }), 800, true, true), 60)
  assert.equal(wheelAlong(turn({ deltaY: 1, deltaMode: 2 }), 800, true, true), 800)
})
