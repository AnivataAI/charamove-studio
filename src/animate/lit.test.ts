import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film } from './document.ts'
import type { PictureLight } from '../scenes/litBy.ts'
import type { StudioHost } from '../host.ts'
import { Bench } from './bench.ts'
import { heldOf, keyOf } from '../scenes/litBy.ts'
import { LIT } from '../scenes/lights.ts'

/** A film `name` of one picture that lights the figures: in each it is m1. */
async function lit(bench: Bench, name: string): Promise<Film> {
  await bench.create(name)
  bench.perform([
    { do: 'media', id: 'm1', media: { hash: `lit-test-${name}`, ext: 'png', name, kind: 'picture', bytes: 1, width: 16, height: 9 } },
    { do: 'add', segment: { row: 'backdrop', kind: 'picture', media: 'm1', start: 0, duration: 2, amount: 1, lights: 1 } as never },
  ], 'x')
  return bench.film!
}
const light = (value: number): PictureLight => Array(LIT).fill(value)

test('what is looked at for one film is not taken for another’s, and what failed is tried again', async () => {
  const bench = new Bench({ writeFilm: async () => {}, films: async () => [] } as unknown as StudioHost, () => {})
  const own = bench as unknown as { loadMedia: () => Promise<void>, lightIn: (film: Film, id: string) => Promise<PictureLight> }
  own.loadMedia = async () => {}
  const going: ((light: PictureLight | Error) => void)[] = []
  own.lightIn = () => new Promise((resolve, reject) => { going.push(found => (found instanceof Error ? reject(found) : resolve(found))) })
  const turn = () => new Promise(resolve => setTimeout(resolve))
  const a = await lit(bench, 'a')
  const first = bench.lit(a)
  await turn()
  assert.equal(going.length, 1)
  const b = await lit(bench, 'b')
  // It comes once the other film is open.
  going.shift()!(light(0.5))
  await first
  assert.equal(heldOf(keyOf(a, 'm1')), undefined)
  await turn()
  going.shift()!(new Error('media-lost'))
  await bench.lit(b)
  await turn()
  assert.equal(going.length, 0)
  // An export needs it, and says when it is not to be had.
  const needed = assert.rejects(bench.lit(b, { needed: true }), /media-lost/)
  await turn()
  // One that only took too long is looked at once more.
  going.shift()!(new Error('stuck'))
  await turn()
  going.shift()!(new Error('stuck'))
  await needed
  assert.equal(bench.unlitBy(b.segments[0]), true)
  const again = bench.lit(b, { needed: true })
  await turn()
  going.shift()!(light(0.25))
  await again
  assert.equal(heldOf(keyOf(b, 'm1'))![0], 0.25)
  assert.equal(bench.unlitBy(b.segments[0]), false)
  // One that is stopped does not wait for it.
  const c = await lit(bench, 'c')
  const stop = new AbortController()
  const stopped = assert.rejects(bench.lit(c, { needed: true, signal: stop.signal }))
  stop.abort()
  await stopped
  const had = going.length
  await assert.rejects(bench.lit(c, { needed: true, signal: stop.signal }))
  assert.equal(going.length, had)
  // Asked for once the other is open already: the film that comes in slowly does not take the other's picture for its own.
  const late = bench.film!
  await lit(bench, 'd')
  await turn()
  const before = going.length
  await bench.lit(late)
  assert.equal(going.length, before)
})
