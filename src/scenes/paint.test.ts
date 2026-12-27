import assert from 'node:assert/strict'
import { test } from 'node:test'
import { refusedCode, withFields } from './paint.ts'

test('code that draws a picture has draw alone', () => {
  assert.equal(refusedCode('export function draw(f) {}'), null)
  assert.equal(refusedCode('const draw = f => {}\nexport { draw }'), null)
  assert.equal(refusedCode('export async function draw(f) {}'), null)
  assert.match(refusedCode('function draw(f) {}')!, /must have/)
  assert.match(refusedCode('export const params = {}\nexport function draw(f) {}')!, /leave out export params/)
  assert.match(refusedCode('export function setup(f) {}\nexport function draw(f) {}')!, /leave out export setup/)
})

test('its lines keep their numbers, and its pictures and places are fields', async () => {
  const code = 'export function draw(f) { return [f.layer, f.sleeve, f.box.x] }'
  const all = withFields(code, ['layer', 'sleeve'])
  assert.ok(all.startsWith(`${code}\n`))
  const { params, setup, draw } = await import(`data:text/javascript,${encodeURIComponent(all)}`)
  assert.deepEqual(params, { layer: { type: 'image' }, sleeve: { type: 'image' }, _told: '{}' })
  const f = { params: { layer: 'a picture', sleeve: null, _told: JSON.stringify({ box: { x: 5 } }) } }
  setup(f)
  assert.deepEqual(draw(f), ['a picture', null, 5])
})
