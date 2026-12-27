import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from '../animate/document.ts'
import { heldOf, HIGH, hold, keyOf, lightOf, looksAt, pictureLightAt, smoothed, WIDE } from './litBy.ts'
import { LIT, lightAt, lightingOf, litApart } from './lights.ts'

/** A dark picture with `colour` where `there` says. */
const picture = (there: (x: number, y: number) => boolean, colour = [255, 160, 60], ground = [20, 24, 40]) => new Uint8ClampedArray(Array.from({ length: WIDE * HIGH }, (_, at) => [...(there(at % WIDE, Math.floor(at / WIDE)) ? colour : ground), 255]).flat())

test('light comes from where a picture is bright, in its colour', () => {
  const [right, left] = [lightOf(picture((x, y) => x > 25 && y < 6)), lightOf(picture((x, y) => x < 6 && y < 6))]
  assert.equal(right.length, LIT)
  assert.ok(right[5] > 0.6 && left[5] < -0.6)
  // Red before green before blue, as the lamp is.
  assert.ok(right[7] > right[8] && right[8] > right[9])
  // The shade has the blue of the rest.
  assert.ok(right[12] > right[10])
  assert.deepEqual([...right].filter(value => !(Math.abs(value) <= 1)), [])
})

test('what is even, black or white is no trouble, and lights from no side but above', () => {
  for (const ground of [[0, 0, 0], [255, 255, 255], [90, 90, 90]]) {
    const light = lightOf(picture(() => false, undefined, ground))
    assert.ok(light.every(value => Number.isFinite(value) && Math.abs(value) <= 1))
    assert.ok(Math.abs(light[5]) < 0.01 && light[6] > 0.99)
  }
  // By day there is less of it than from a lamp at night.
  assert.ok(lightOf(picture(() => false, undefined, [200, 200, 200]))[2] < lightOf(picture((x, y) => x > 25 && y < 6))[2])
})

test('a video is looked at all along it, and goes round as it does', () => {
  assert.deepEqual(looksAt(1.9), { every: 0.5, times: [0, 0.5, 1, 1.5] })
  assert.equal(looksAt(3600).times.length, 240)
  assert.equal(looksAt(0).times.length, 1)
  const [one, other] = [Array(LIT).fill(0), Array(LIT).fill(1)]
  const light = { every: 0.5, told: [...one, ...other] }
  assert.deepEqual([0, 0.25, 0.5, 0.9, 1, 1.25].map(into => pictureLightAt(light, into, 1)[0]), [0, 0.5, 1, 1, 0, 0.5])
  const even = smoothed([one, one, other, one, one])
  assert.ok(even[2 * LIT] < 0.5 && even[0] > 0)
})

test('she is lit by a picture as much as is said, once it was looked at', () => {
  const film = (more: Partial<Segment>) => ({ frame: { width: 1920, height: 1080, background: '#000000' }, media: { m: { hash: 'lit-by-test', kind: 'picture' } }, segments: [{ id: 'a', row: 'backdrop', kind: 'picture', media: 'm', start: 0, duration: 10, ...more }] }) as unknown as Film
  const lit = film({ lights: 1 })
  const before = lightingOf(lit)
  assert.equal(lightAt(lit, 5), null)
  assert.equal(heldOf(keyOf(lit, 'm')), undefined)
  hold(keyOf(lit, 'm'), { every: 0.5, told: lightOf(picture((x, y) => x > 25 && y < 6)) })
  assert.ok(Math.abs(lightAt(lit, 5)!.angle!) < 60)
  assert.ok(Math.abs(lightAt(film({ lights: 0.5 }), 5)!.rim!.strength! * 2 - lightAt(lit, 5)!.rim!.strength!) < 1e-6)
  assert.equal(lightAt(film({}), 5), null)
  // In a frame of another shape other of it is seen.
  assert.equal(lightAt({ ...lit, frame: { ...lit.frame, width: 1080, height: 1920 } }, 5), null)
  assert.equal(lightAt(lit, 11), null)
  // She is lit again when it is known, and when it is said otherwise.
  assert.deepEqual(litApart(before, lightingOf(lit)).at(-1), { from: 0, to: 10, lit: true })
  assert.equal(litApart(lightingOf(lit), lightingOf(film({ lights: 0.5 }))).length, 2)
  // Over another it comes in little by little, and does not go dark at the least of it.
  const over = (lights: number) => { const two = film({ lights }); return { ...two, segments: [{ ...two.segments[0], id: 'u', lights: 1 }, { ...two.segments[0], layer: 1, blend: 'screen' as const }] } }
  assert.ok(Math.abs(lightAt(over(0.01), 5)!.rim!.strength! - lightAt(lit, 5)!.rim!.strength!) < 1e-3)
})
