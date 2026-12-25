import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Segment } from './document.ts'
import { done } from './commands.ts'
import { newFilm } from './document.ts'
import { caught, roomFor } from './room.ts'

const mouth = (id: string, start: number, duration: number, more: Partial<Segment> = {}): Segment => ({ id, row: 'mouth', kind: 'a', start, duration, amount: 1, source: 'auto', ...more })

test('a mouth shape made longer takes from its neighbour, and what it covers goes', () => {
  const film = { ...newFilm('f', ''), segments: [mouth('a', 0, 0.2), mouth('b', 0.2, 0.1), mouth('c', 0.3, 0.2)] }
  const grown = { ...film.segments[0], duration: 0.38 }
  const steps = roomFor(film, grown)
  const after = done(film, [{ do: 'change', id: 'a', set: { duration: 0.38 } }, ...steps], 'hand')
  assert.deepEqual(after.segments.map(({ id, start, duration }) => [id, start, duration]), [['a', 0, 0.38], ['c', 0.38, 0.12]])
  // Only what was made longer by hand is kept when it is placed again.
  assert.equal(after.segments[1].locked, false)
})

test('what of her goes on at once passes into the other instead', () => {
  const head = (id: string, start: number): Segment => ({ id, row: 'her', part: 'head', kind: 'up', start, duration: 2, amount: 1, source: 'hand' })
  assert.deepEqual(roomFor({ media: {}, segments: [head('a', 0), head('b', 1)] }, head('b', 1)), [])
})

test('a sound cut at its beginning goes on from the same place in it', () => {
  const sound = (id: string, start: number, duration: number, kind = 'voice'): Segment => ({ id, row: 'sound', kind, start, duration, amount: 1, source: 'hand', media: 'm1' })
  const film = { media: {}, segments: [sound('a', 0, 2), sound('b', 1.5, 4), sound('c', 0, 9, 'backing')] }
  assert.deepEqual(roomFor(film, film.segments[0]), [{ do: 'change', id: 'b', set: { start: 2, duration: 3.5, into: 0.5, locked: false } }])
})

test('a time catches on the nearest mark within reach', () => {
  assert.equal(caught(1.04, [1, 1.05, 3], 0.05), 1.05)
  assert.equal(caught(2, [1, 3], 0.05), null)
})
