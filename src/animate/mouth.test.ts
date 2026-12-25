import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Heard } from './align.ts'
import { done } from './commands.ts'
import { newFilm } from './document.ts'
import { draft } from './draft.ts'
import { mouthByTimes, mouthByWords, phrases, settled } from './mouth.ts'
import { linesOf, saidIn } from './speech.ts'

test('shut lips are seen, taking time from the vowel before', () => {
  const row = settled([{ shape: 'a', start: 0, end: 0.3 }, { shape: 'closed', start: 0.3, end: 0.34 }, { shape: 'i', start: 0.34, end: 0.6 }])
  assert.deepEqual(row.map(({ shape, start, end }) => [shape, Number(start.toFixed(2)), Number(end.toFixed(2))]), [['a', 0, 0.24], ['closed', 0.24, 0.34], ['i', 0.34, 0.6]])
})

test('what is too short to be seen gives way, never the shut lips', () => {
  const row = settled([{ shape: 'narrow', start: 0, end: 0.05 }, { shape: 'a', start: 0.05, end: 0.3 }, { shape: 'i', start: 0.3, end: 0.35 }, { shape: 'e', start: 0.35, end: 0.6 }, { shape: 'e', start: 0.6, end: 0.8 }])
  assert.deepEqual(row.map(({ shape, start, end }) => [shape, start, end]), [['a', 0, 0.3], ['e', 0.3, 0.8]])
})

test('an LRC alone gives each line a mouth in its own time', () => {
  const lines = linesOf('[00:01.00]まだ\n[00:03.00]そら')
  const row = mouthByTimes(saidIn(lines, 'ja'), lines, 6).mouth
  assert.equal(row[0].kind, 'closed')
  assert.ok(row[0].start >= 0.9 && row[0].start <= 1.001)
  assert.ok(row.every(({ start, duration }) => start + duration < 1.9 || start >= 2.9))
})

const loud = (spans: [number, number][], seconds: number): Heard['loud'] => Float64Array.from({ length: seconds * 100 }, (_, t) => (spans.some(([a, b]) => t >= a * 100 && t < b * 100) ? -3 : -60))

test('phrases are what is between pauses', () => {
  assert.deepEqual(phrases({ loud: loud([[1, 2], [2.2, 3], [4, 5]], 6) }).map(({ start, end }) => [start, Number(end.toFixed(2))]), [[1, 3], [4, 5]])
})

test('sentences said with hardly a pause are phrases of their own, and one without any is whole', () => {
  const of = (spans: [number, number][], seconds: number) => phrases({ loud: loud(spans, seconds) }).map(({ start, end }) => [start, Number(end.toFixed(2))])
  // Parted at the longest stop, and each again while it is long.
  assert.deepEqual(of([[0, 1.8], [2.05, 4.2], [4.5, 6.1]], 7), [[0, 4.2], [4.5, 6.1]])
  assert.deepEqual(of([[0, 2.4], [2.65, 5], [5.3, 7.5]], 8), [[0, 2.4], [2.65, 5], [5.3, 7.5]])
  assert.deepEqual(of([[0, 6]], 7), [[0, 6]])
  // A stop within a word is none, nor is a word of its own a phrase.
  assert.deepEqual(of([[0, 3], [3.18, 6]], 7), [[0, 6]])
  // But what is far too long is parted there too.
  assert.deepEqual(of([[0, 4], [4.18, 8]], 9), [[0, 4], [4.18, 8]])
  assert.deepEqual(of([[0, 0.5], [0.8, 6]], 7), [[0, 6]])
})

test('a draft is sound, the same for the same seed, and hands are only those she has', () => {
  const spans = Array.from({ length: 24 }, (_, index) => [index * 3, index * 3 + 2.4] as [number, number])
  const found = phrases({ loud: loud(spans, 75) })
  const of = (seed: number, lively = 1, hands: readonly 'wave'[] = []) => draft(found, { seconds: 75, seed, lively, gestures: { L: [], R: hands } })
  assert.deepEqual(of(3), of(3))
  assert.notDeepEqual(of(3), of(4))
  const film = done({ ...newFilm('f', ''), seconds: 75 }, [{ do: 'redo', rows: ['her'], segments: of(3, 1, ['wave']) }], 'auto')
  assert.ok(film.segments.length > 40)
  assert.equal(of(3).some(({ part }) => part === 'gesture'), false)
  const gestures = film.segments.filter(({ part }) => part === 'gesture')
  assert.ok(gestures.length >= 2 && gestures.length <= 4 && gestures.every(({ side, kind }) => side === 'R' && kind === 'wave'))
  // Little: a head is held no farther than a third or so.
  assert.ok(film.segments.filter(({ part }) => part === 'head').every(({ amount }) => amount <= 0.4))
})

test('an LRC longer than the voice, or with a line without a time, still goes by its times', () => {
  const heard = { loud: loud([[1, 1.6], [6, 6.6]], 8), frames: Array.from({ length: 800 }, () => new Float64Array(26)), shapes: Array.from({ length: 800 }, () => ({ open: 0, wide: 0, round: 0, narrow: 0 })) } as unknown as Heard
  const lines = linesOf('[00:01.00]あか\nあか\n[00:06.00]あか\n[00:09.00]あか')
  const row = mouthByWords(heard, saidIn(lines, 'ja'), lines).mouth
  assert.ok(row.some(({ start }) => start > 5.5) && row.filter(({ start }) => start < 5.5).length > 0)
  assert.ok(row.every(({ start, duration }) => start + duration <= 8.01))
})
