import assert from 'node:assert/strict'
import { test } from 'node:test'
import { drawnFor, MOST_PIXELS, MOST_ZOOM, WHOLE, within, zoomedAt } from './zoom.ts'

const whole = { width: 300, height: 600 }
const place = { width: 800, height: 600 }

test('what is under the pointer stays there', () => {
  const at = { x: 40, y: -210 }
  const near = zoomedAt(WHOLE, 3, at)
  // The place on her under it, before and after.
  assert.deepEqual([(at.x - near.x) / 3, (at.y - near.y) / 3], [40, -210])
  const back = zoomedAt(near, 1, at)
  assert.ok(Math.abs(back.x) < 1e-9 && Math.abs(back.y) < 1e-9)
})

test('no nearer than the most, no farther than all of her', () => {
  assert.equal(zoomedAt(WHOLE, 99, { x: 0, y: 0 }).zoom, MOST_ZOOM)
  assert.equal(zoomedAt(WHOLE, 0.2, { x: 0, y: 0 }).zoom, 1)
})

test('she is moved only as far as she goes past her place', () => {
  assert.deepEqual(within({ zoom: 1, x: 50, y: 50 }, whole, place, true), WHOLE)
  // Still narrower than the place: only up and down.
  assert.deepEqual(within({ zoom: 2, x: 50, y: 900 }, whole, place, true), { zoom: 2, x: 0, y: 300 })
  assert.deepEqual(within({ zoom: 4, x: -900, y: -20 }, whole, place, true), { zoom: 4, x: -200, y: -20 })
  // Cut off at the waist she grows up from the foot.
  assert.deepEqual(within({ zoom: 2, x: 0, y: -20 }, whole, place, false), { zoom: 2, x: 0, y: 0 })
  assert.deepEqual(within({ zoom: 2, x: 0, y: 900 }, whole, place, false), { zoom: 2, x: 0, y: 600 })
})

test('she is drawn finer as she is nearer, up to as many pixels as are drawn fast', () => {
  const source = { width: 3400, height: 4000 }
  assert.deepEqual(drawnFor(source, place, 1, 2), { zoom: 1, ratio: 2 })
  assert.deepEqual(drawnFor(source, place, 1.5, 2), { zoom: 1.5, ratio: 2 })
  for (const zoom of [3, 5, MOST_ZOOM]) {
    const drawn = drawnFor(source, place, zoom, 2)
    const share = Math.min(1, drawn.zoom * place.height / source.height) ** 0.85 * drawn.ratio
    assert.ok(source.width * source.height * share ** 2 <= MOST_PIXELS * 1.01, `${zoom}`)
    assert.ok(source.width * source.height * share ** 2 > MOST_PIXELS * 0.85, `${zoom}`)
  }
})
