import type { Step } from './commands.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lengthFor } from './adding.ts'
import { copied } from './arrange.ts'
import { done } from './commands.ts'
import { newFilm, readFilm, VERSION } from './document.ts'
import { roomFor } from './room.ts'
import { stacksOf } from './stacks.ts'

const sound = { hash: 'a'.repeat(64), ext: 'wav', name: 'v', kind: 'sound' as const, bytes: 1, seconds: 4 }
const effect = (id: string, start: number, duration = 2): Step => ({ do: 'add', segment: { id, row: 'sound', kind: 'effect', media: 'm1', start, duration } })
const film = (...steps: Step[]): Film => done({ ...newFilm('f', 'f'), seconds: 20 }, [{ do: 'media', id: 'm1', media: sound }, ...steps], 'hand')

test('sounds are heard at once, as many as there are, and none gives way to another', () => {
  const f = film(effect('a', 1), effect('b', 2), effect('c', 2.5), effect('d', 3.2), effect('e', 9))
  for (const segment of f.segments) assert.deepEqual(roomFor(f, segment, [], true), [])
  const { steps } = copied(f, f.segments.slice(0, 2), 1.5)
  assert.equal(done(f, steps, 'hand').segments.length, 7)
  assert.ok(steps.every(({ do: what }) => what === 'add'))
  // Each is seen: on the first place that is free, under those it is heard with.
  assert.deepEqual([...stacksOf(f.segments)], [['a', [0, 3]], ['b', [1, 3]], ['c', [2, 3]], ['d', [0, 3]]])
  assert.equal(f.version, VERSION)
  assert.equal(readFilm(JSON.parse(JSON.stringify(f)))!.lost, 0)
})

test('a film is as long as its voice or its music, not as a sound here and there', () => {
  assert.equal(lengthFor(film(effect('a', 1)), 25), 25)
  assert.equal(lengthFor(film({ do: 'add', segment: { row: 'sound', kind: 'voice', media: 'm1', start: 0, duration: 4 } }), 25), 20)
})

test('it goes with the time that is put in, and is cut where that is', () => {
  const f = done(film(effect('a', 1), effect('b', 6)), [{ do: 'insert', at: 2, seconds: 3 }], 'hand')
  assert.deepEqual(f.segments.map(({ start, duration, into = 0 }) => [start, duration, into]).sort((a, b) => a[0] - b[0]), [[1, 1, 0], [5, 1, 1], [9, 2, 0]])
})
