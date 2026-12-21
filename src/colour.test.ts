import assert from 'node:assert/strict'
import { test } from 'node:test'
import { css, hueRamp, mainColour, turned } from './colour.ts'

test('a hue not turned is the colour itself, and a whole turn comes back to it', () => {
  assert.deepEqual(turned([200, 40, 90], 0), [200, 40, 90])
  assert.deepEqual(turned([200, 40, 90], 360), [200, 40, 90])
})

test('grey stays grey', () => {
  assert.deepEqual(turned([128, 128, 128], 120), [128, 128, 128])
})

test('the ramp has the colour itself in its middle', () => {
  const stops = hueRamp([200, 40, 90]).match(/rgb\([^)]*\)/g)!
  assert.equal(stops.length, 25)
  assert.equal(stops[12], css([200, 40, 90]))
})

test('the main colour is the colourful one, and clear pixels do not count', () => {
  const data = new Uint8ClampedArray([240, 240, 240, 255, 200, 20, 30, 255, 0, 255, 0, 0])
  assert.deepEqual(mainColour({ data }), [200, 20, 30])
})

test('a grey piece gets a track that shows hues', () => {
  const [r, g, b] = mainColour({ data: new Uint8ClampedArray([90, 90, 92, 255]) })
  assert.ok(Math.max(r, g, b) - Math.min(r, g, b) > 40)
})
