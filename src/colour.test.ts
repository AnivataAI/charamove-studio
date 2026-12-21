import assert from 'node:assert/strict'
import { test } from 'node:test'
import { css, hueRamp, lightAndTint, mainColour, tintFactors, turned } from './colour.ts'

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

test('a dye multiplies: white becomes it, half as deep half of the way', () => {
  assert.deepEqual(tintFactors({ color: '#ff8000', strength: 100 }).map(value => Math.round(value * 255)), [255, 128, 0])
  assert.deepEqual(tintFactors({ color: '#000000', strength: 50 }), [0.5, 0.5, 0.5])
})

test('black is lifted before it is dyed, as the player does', () => {
  const [red, , blue] = lightAndTint(50, { color: '#ff0080', strength: 100 }).split('  ').map(row => row.split(' ').map(Number))
  assert.deepEqual([red[0], red[4]], [0.5, 0.5])
  assert.deepEqual([blue[2], blue[4]], [0.251, 0.251])
  assert.equal(lightAndTint(-100).split('  ')[0], '0.0000 0.0000 0.0000 0.0000 0.0000')
})
