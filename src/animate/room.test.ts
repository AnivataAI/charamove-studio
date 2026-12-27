import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film, Segment } from './document.ts'
import { done } from './commands.ts'
import { newFilm } from './document.ts'
import { barred, caught, fitted, reachOf, roomFor, shiftOf } from './room.ts'
import { shifted, without } from './shots.ts'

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

const among = (film: Film, ids: string[], by: number) => {
  const picked = new Set(ids)
  return Math.round(shiftOf(film, picked, barred(film, picked), by) * 1000) / 1000
}

test('a mouth shape that is dragged covers no other: it goes where there is room, over them too', () => {
  const film = { ...newFilm('f', ''), segments: [mouth('a', 0, 0.2), mouth('b', 0.3, 0.2), mouth('c', 0.5, 0.2), mouth('d', 1, 0.2)] }
  assert.equal(among(film, ['a'], 0.05), 0.05)
  assert.equal(among(film, ['a'], 0.2), 0.1)
  // Beyond the two there is room again; nearer to that, it is there.
  assert.equal(among(film, ['a'], 0.5), 0.7)
  assert.equal(among(film, ['a'], 0.95), 0.8)
  assert.equal(among(film, ['a'], -1), 0)
  // As wide as the gap it fits in.
  const tight = { ...film, segments: [mouth('a', 0, 0.2), mouth('b', 0.2, 0.2), mouth('c', 0.6, 0.2)] }
  assert.equal(among(tight, ['a'], 0.41), 0.4)
  assert.deepEqual(done(tight, shifted(tight, new Set(['a']), 0.4), 'hand').segments.map(({ id, start, duration }) => [id, start, duration]), [['a', 0.4, 0.2], ['b', 0.2, 0.2], ['c', 0.6, 0.2]])
})

test('several go together as they lie, and only as far as all of them can', () => {
  const head: Segment = { id: 'h', row: 'her', part: 'head', kind: 'up', start: 0.1, duration: 2, amount: 1, source: 'hand' }
  const film = { ...newFilm('f', ''), segments: [mouth('a', 0.3, 0.2), mouth('b', 0.5, 0.2), mouth('c', 0.9, 0.2), head] }
  assert.equal(among(film, ['a', 'b', 'h'], 0.3), 0.2)
  assert.equal(among(film, ['a', 'b', 'h'], -1), -0.1)
  const after = done(film, shifted(film, new Set(['a', 'b', 'h']), 0.2), 'hand')
  assert.deepEqual(after.segments.map(({ id, start }) => [id, start]), [['a', 0.5], ['b', 0.7], ['c', 0.9], ['h', 0.3]])
})

test('performances moved together with others cut what was recorded there, and leave both its sides', () => {
  const recording = { name: '', seconds: 20, curves: {}, blinks: [] }
  const performed = (id: string, of: string, start: number, duration: number): Segment => ({ id, row: 'her', part: 'performance', kind: 'recorded', recording: of, start, duration, amount: 1, source: 'hand' })
  const film = { ...newFilm('f', ''), seconds: 30, recordings: { r1: recording, r2: recording }, segments: [performed('s1', 'r1', 5, 20), performed('s2', 'r2', 0, 3), mouth('s3', 1, 0.2)] }
  const after = done(film, shifted(film, new Set(['s2', 's3']), 8), 'hand')
  const [first, moved, , rest] = after.segments
  assert.deepEqual([first, moved, rest].map(({ recording, start, duration, into = 0 }) => [recording, start, duration, into]), [['r1', 5, 3, 0], ['r2', 8, 3, 0], ['r1', 11, 14, 6]])
  assert.equal(new Set(after.segments.map(({ id }) => id)).size, 4)
  // One cuts off a piece, the next covers that whole, and a third cuts off another.
  const more = { ...film, seconds: 40, segments: [performed('s1', 'r1', 0, 12), performed('s2', 'r1', 12, 8), performed('s3', 'r2', 23, 2), performed('s4', 'r2', 25, 7), performed('s5', 'r2', 34, 2)] }
  const lane = done(more, shifted(more, new Set(['s3', 's4', 's5']), -20), 'hand').segments.sort((a, b) => a.start - b.start)
  assert.deepEqual(lane.map(({ recording, start, duration }) => [recording, start, duration]), [['r1', 0, 3], ['r2', 3, 2], ['r2', 5, 7], ['r1', 12, 2], ['r2', 14, 2], ['r1', 16, 4]])
})

test('an edge goes no farther than leaves the neighbour there', () => {
  const caption = (id: string, start: number, duration: number): Segment => ({ id, row: 'caption', kind: 'line', text: id, start, duration, amount: 1, source: 'hand' })
  const film = { ...newFilm('f', ''), segments: [mouth('a', 0, 0.2), mouth('b', 0.2, 0.2), mouth('c', 0.4, 0.2), caption('x', 0, 2), caption('y', 2, 2)] }
  assert.deepEqual(reachOf(film, film.segments[1]).map(at => Math.round(at * 1000) / 1000), [0.041, 0.559])
  assert.equal(fitted(film, film.segments[3], { duration: 9 }).duration, 3.699)
  assert.deepEqual(fitted(film, film.segments[3], { amount: 0.5 }), { amount: 0.5 })
  const steps = roomFor(film, { ...film.segments[1], duration: 0.359 })
  assert.deepEqual(done(film, [{ do: 'change', id: 'b', set: { duration: 0.359 } }, ...steps], 'hand').segments.map(({ id }) => id), ['a', 'b', 'c', 'x', 'y'])
})

test('shots taken out together leave one where there was one', () => {
  const shot = (id: string, start: number, duration: number): Segment => ({ id, row: 'camera', kind: 'whole', start, duration, amount: 0.3, source: 'auto' })
  const film = { ...newFilm('f', ''), segments: [shot('a', 0, 2), shot('b', 2, 3), shot('c', 5, 2), shot('d', 7, 3)] }
  assert.deepEqual(done(film, without(film, new Set(['b', 'c'])), 'hand').segments.map(({ id, start, duration }) => [id, start, duration]), [['a', 0, 7], ['d', 7, 3]])
  assert.equal(done(film, without(film, new Set(['a', 'b', 'c', 'd'])), 'hand').segments.length, 0)
  // Moved together they come over the next, which gives way.
  assert.deepEqual(done(film, shifted(film, new Set(['a', 'b']), 1), 'hand').segments.map(({ id, start, duration }) => [id, start, duration]), [['a', 1, 2], ['b', 3, 3], ['c', 6, 1], ['d', 7, 3]])
})

test('two that lie on each other by the last thousandth only touch: neither is cut for the other', () => {
  const film = { ...newFilm('f', ''), seconds: 5, segments: [mouth('a', 0, 0.2), mouth('b', 0.199, 0.04), mouth('c', 0.238, 0.1), mouth('d', 2, 0.1)] }
  assert.equal(among(film, ['a'], 0.05), 0)
  assert.equal(among(film, ['b'], -0.05), 0)
  assert.equal(among(film, ['a', 'b'], 0.04), 0)
  assert.deepEqual(roomFor(film, film.segments[0]), [])
  // Those that do lie on each other can be drawn apart, and are still kept off the others.
  const on = { ...film, segments: [mouth('a', 0, 0.2), mouth('b', 0.1, 0.2), mouth('c', 0.6, 0.2)] }
  assert.equal(among(on, ['a'], 0.05), 0.05)
  assert.equal(among(on, ['a'], 0.5), 0.4)
})

test('many are moved without waiting for it', () => {
  const segments = [...Array(5000).keys()].map(i => mouth(`s${i}`, Math.round((i * 0.15 + Math.floor(i / 12) * 0.4) * 1000) / 1000, 0.15))
  const film = { ...newFilm('f', ''), seconds: 1000, segments }
  const some = new Set(segments.slice(1000, 1800).map(({ id }) => id))
  // By what the computer worked on it, not by the clock: others may be at work too. The least of three.
  const took = [1, 2, 3].map(() => { const from = process.cpuUsage(); barred(film, some); const { user, system } = process.cpuUsage(from); return (user + system) / 1000 })
  assert.ok(Math.min(...took) < 500, took.join())
})

test('one shot moved with something else makes room as when it is moved by itself', () => {
  const shot = (id: string, start: number, duration: number): Segment => ({ id, row: 'camera', kind: 'whole', start, duration, amount: 0.3, source: 'auto' })
  const head: Segment = { id: 'h', row: 'her', part: 'head', kind: 'up', start: 1, duration: 1, amount: 1, source: 'hand' }
  const film = { ...newFilm('f', ''), segments: [shot('a', 0, 4), shot('b', 4, 3), shot('c', 7, 3), head] }
  const shots = (ids: string[]) => done(film, shifted(film, new Set(ids), 1), 'hand').segments.filter(({ row }) => row === 'camera')
  assert.deepEqual(shots(['a', 'h']), shots(['a']))
  assert.equal(shots(['a', 'b']).find(({ id }) => id === 'c')!.source, 'auto')
})
