import assert from 'node:assert/strict'
import { test } from 'node:test'
import { trackAlive } from './alive.ts'

test('a component mounted again, as StrictMode does, is alive until it is gone for good', () => {
  const alive = { current: true }
  trackAlive(alive)()
  const unmount = trackAlive(alive)
  assert.equal(alive.current, true)
  unmount()
  assert.equal(alive.current, false)
})
