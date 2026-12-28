import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from '../animate/document.ts'
import { heldOf, HIGH, hold, keyOf, lightOf, partsOf, pictureLightAt, smoothed, timesOf, WIDE } from './litBy.ts'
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

test('a video is looked at where it is shown, and goes round as it does', () => {
  const video = (into: number, duration: number, seconds: number) => partsOf({ kind: 'video', into, duration }, seconds)
  assert.deepEqual([video(0, 5, 100), video(8, 5, 100), video(95, 10, 100), video(0, 1000, 25), video(7000, 10, 7200), video(3, 0.2, 0.5)], [[0], [0, 1], [9, 0], [0, 1, 2], [700], [0]])
  assert.deepEqual(partsOf({ kind: 'picture', duration: 50 }), [0])
  const times = timesOf(1, 12)
  assert.deepEqual([times.length, times[0], times[2], times.at(-1)], [25, 9, 10, 11.95])
  const film = { frame: { width: 16, height: 9 }, media: { v: { hash: 'round-test', kind: 'video', seconds: 12 } } } as unknown as Film
  const [one, other] = [Array(LIT).fill(0) as number[], Array(LIT).fill(1) as number[]]
  hold(keyOf(film, 'v', 0), smoothed(Array(25).fill(one)))
  hold(keyOf(film, 'v', 1), [...one, ...other])
  assert.deepEqual([5, 10, 10.25, 10.5, 11.9, 13].map(into => pictureLightAt(film, 'v', into)![0]), [0, 0, 0.5, 1, 1, 0])
  assert.equal(pictureLightAt({ ...film, frame: { ...film.frame, width: 9 } }, 'v', 1), undefined)
  // By times added up it is a hair before the part it is of, or after the last that was looked at.
  assert.equal(pictureLightAt(film, 'v', 9.999999999999998)![0], 0)
  const only = { ...film, media: { v: { ...film.media.v, hash: 'only-test', seconds: 40 } } }
  hold(keyOf(only, 'v', 1), smoothed(Array(25).fill(other)))
  assert.deepEqual([10 - 2e-15, 10, 20, 20 + 1e-12].map(into => pictureLightAt(only, 'v', into)?.[0]), [1, 1, 1, 1])
  assert.equal(pictureLightAt(only, 'v', 9.9), undefined)
  // One flash is spread, and a part ends as the next one begins.
  const flash = (at: number) => smoothed(Array.from({ length: 25 }, (_, index) => (index === at ? other : one)))
  assert.ok(flash(12)[10 * LIT] < 0.5 && flash(12)[8 * LIT] > 0)
  assert.equal(flash(22).at(-1), flash(2)[0])
})

test('she is lit by a picture as much as is said, once it was looked at', () => {
  const film = (more: Partial<Segment>) => ({ frame: { width: 1920, height: 1080, background: '#000000' }, media: { m: { hash: 'lit-by-test', kind: 'picture' } }, segments: [{ id: 'a', row: 'backdrop', kind: 'picture', media: 'm', start: 0, duration: 10, ...more }] }) as unknown as Film
  const lit = film({ lights: 1 })
  const before = lightingOf(lit)
  assert.equal(lightAt(lit, 5), null)
  assert.equal(heldOf(keyOf(lit, 'm')), undefined)
  hold(keyOf(lit, 'm'), lightOf(picture((x, y) => x > 25 && y < 6)))
  assert.ok(Math.abs(lightAt(lit, 5)!.angle!) < 60)
  assert.ok(Math.abs(lightAt(film({ lights: 0.5 }), 5)!.rim!.strength! * 2 - lightAt(lit, 5)!.rim!.strength!) < 1e-6)
  assert.equal(lightAt(film({}), 5), null)
  // In a frame of another shape other of it is seen.
  assert.equal(lightAt({ ...lit, frame: { ...lit.frame, width: 1080, height: 1920 } }, 5), null)
  assert.equal(lightAt(lit, 11), null)
  // She is lit again when it is known, and when it is said otherwise.
  assert.deepEqual(litApart(before, lightingOf(lit)).at(-1), { from: 0, to: 10, lit: true })
  assert.equal(litApart(lightingOf(lit), lightingOf(film({ lights: 0.5 }))).length, 2)
  // Blended it hides nothing of what is under it: that is another light.
  assert.equal(litApart(lightingOf(lit), lightingOf(film({ lights: 1, blend: 'screen' }))).length, 2)
  // Over another it comes in little by little, and does not go dark at the least of it.
  const over = (lights: number) => { const two = film({ lights }); return { ...two, segments: [{ ...two.segments[0], id: 'u', lights: 1 }, { ...two.segments[0], layer: 1, blend: 'screen' as const }] } }
  assert.ok(Math.abs(lightAt(over(0.01), 5)!.rim!.strength! - lightAt(lit, 5)!.rim!.strength!) < 1e-3)
})

test('a video that goes faster, stands still or passes into its beginning lights as it is seen', () => {
  const parts = (more: object, into = 0, duration = 5, seconds = 40) => partsOf({ kind: 'video', into, duration, ...more }, seconds)
  assert.deepEqual([parts({ rate: 4 }), parts({ rate: 0 }, 12, 90), parts({ rate: 0.5 }, 8), parts({ rate: 0.5 }, 8, 3)], [[0, 1], [1], [0, 1], [0]])
  assert.deepEqual(parts({ overlap: 2 }, 37, 3).sort(), [0, 3])
  assert.deepEqual(parts({ rate: 0, overlap: 2 }, 39, 3), [3])
  const film = { frame: { width: 16, height: 9 }, scenes: {}, media: { v: { hash: 'pace-test', kind: 'video', seconds: 8 } } } as unknown as Film
  hold(keyOf(film, 'v', 0), Array.from({ length: 21 }, (_, index) => Array(LIT).fill(index / 20) as number[]).flat())
  const at = (more: object, time: number) => lightAt({ ...film, segments: [{ id: 's', row: 'backdrop', kind: 'video', media: 'v', start: 0, duration: 30, amount: 1, source: 'hand', lights: 1, ...more }] } as unknown as Film, time)?.key!.strength ?? 0
  const plain = [0, 1, 2, 4].map(time => at({}, time))
  assert.ok(plain[3] > plain[1])
  assert.deepEqual([at({ rate: 0, into: 2 }, 0), at({ rate: 0, into: 2 }, 9)], [plain[2], plain[2]])
  assert.ok(Math.abs(at({ rate: 2 }, 2) - plain[3]) < 1e-6 && Math.abs(at({ rate: 0.5 }, 2) - plain[1]) < 1e-6)
  // It is at its beginning again after 6 s, and that comes slowly.
  const passing = [5.9, 6.1, 7, 7.9, 8.1].map(time => at({ overlap: 2 }, time))
  assert.ok(passing.slice(1).every((value, index) => Math.abs(value - passing[index]) < 0.3))
  const lighting = (more: object) => [...lightingOf({ ...film, segments: [{ id: 's', row: 'backdrop', kind: 'video', media: 'v', start: 0, duration: 30, amount: 1, source: 'hand', lights: 1, ...more }] } as unknown as Film).keys()].join()
  assert.equal(new Set([lighting({}), lighting({ rate: 0 }), lighting({ rate: 2 }), lighting({ overlap: 1 })]).size, 4)
})
