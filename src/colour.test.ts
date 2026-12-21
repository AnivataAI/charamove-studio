import assert from 'node:assert/strict'
import { test } from 'node:test'
import { css, hueRamp, mainColour, recoloured, tintFactors, turned } from './colour.ts'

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

test('a pixel is recoloured as the edit program does it', () => {
  const shift = { hue: 0, saturation: 0, lightness: 0 }
  assert.deepEqual(recoloured([200, 40, 90], shift), [200, 40, 90])
  assert.deepEqual(recoloured([255, 0, 0], { ...shift, hue: 120 }), [0, 255, 0])
  assert.deepEqual(recoloured([90, 90, 90], { ...shift, hue: 120 }), [90, 90, 90])
  // Pure blue without its colour is a middle grey, not a near black, and takes a dye as one.
  assert.deepEqual(recoloured([0, 0, 255], { ...shift, saturation: -100 }), [128, 128, 128])
  assert.deepEqual(recoloured([0, 0, 255], { ...shift, saturation: -100, tint: { color: '#ff8000', strength: 100 } }), [128, 64, 0])
  // Black is lifted before it is dyed.
  assert.deepEqual(recoloured([0, 0, 0], { ...shift, lightness: 50, tint: { color: '#ff0080', strength: 100 } }), [128, 0, 64])
})
