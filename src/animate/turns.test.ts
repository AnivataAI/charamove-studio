import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Asked } from './commands.ts'
import { apart, inTurns, type Seen } from './turns.ts'

const shot = (kind: string, start: number, duration: number, more = {}): Asked => ({ row: 'camera', kind, start, duration, ...more })
const all = { whole: 1, waist: 1.6, bust: 2.4, close: 3.6 }
/** One who sings from–to, each of `times`. */
const one = (who: string | undefined, times: [number, number][], more: Partial<Seen> = {}): Seen => ({
  who, framings: all, there: () => true, lands: () => true,
  sings: (from, to) => times.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(to, b) - Math.max(from, a)), 0),
  ...more,
})
const whose = (shots: readonly Asked[]) => shots.map(({ kind, who }) => (kind === 'whole' ? '-' : who ?? 'c1'))

test('those who sing together are seen in turn, and shots of all stay so', () => {
  const shots = [shot('whole', 0, 3), shot('close', 3, 3), shot('bust', 6, 3, { fadeIn: 0.9 }), shot('whole', 9, 3), shot('close', 12, 3), shot('waist', 15, 3)]
  const made = inTurns(shots, [one(undefined, [[0, 18]]), one('c2', [[0, 18]])])
  assert.deepEqual(whose(made), ['-', 'c1', 'c2', '-', 'c1', 'c2'])
  // Passed into as one and the same; from one to another it is cut.
  assert.equal(made[2].fadeIn, undefined)
  assert.equal(shots[2].fadeIn, 0.9)
})

test('whoever sings is seen, one who is not there is not, and nobody twice in the same picture', () => {
  const shots = [shot('close', 0, 3), shot('close', 3, 3), shot('close', 6, 3), shot('close', 9, 3)]
  assert.deepEqual(whose(inTurns(shots, [one(undefined, [[0, 6]]), one('c2', [[6, 12]])])), ['c1', '-', 'c2', '-'])
  assert.deepEqual(whose(inTurns(shots, [one(undefined, [[0, 12]]), one('c2', [[0, 12]], { there: from => from >= 6 })])), ['c1', '-', 'c2', 'c1'])
  // One with no such shot is not given it.
  assert.deepEqual(whose(inTurns(shots, [one(undefined, [[0, 12]]), one('c2', [[0, 12]], { framings: { whole: 1 } })])), ['c1', '-', 'c1', '-'])
})

test('a way to one that does not end at another is not gone', () => {
  const [first, second] = inTurns([shot('close', 0, 3, { move: 'up', amount: 0.5, y: 0.2 }), shot('close', 3, 3, { move: 'up', amount: 0.5, y: 0.2 })], [one(undefined, [[0, 6]]), one('c2', [[0, 6]], { lands: () => false })])
  assert.equal(first.move, 'up')
  assert.deepEqual([second.who, second.move, second.y], ['c2', undefined, undefined])
})

test('alone, nothing is changed', () => {
  const shots = [shot('close', 0, 3), shot('bust', 3, 3)]
  assert.deepEqual(inTurns(shots, [one(undefined, [[0, 6]])]), shots)
})

test('one who stands large is seen near enough that it is not taken for all', () => {
  const large = one('c2', [[0, 20]], { framings: { whole: 1, bust: 1.22, close: 1.7 } })
  const made = inTurns([shot('bust', 0, 3), shot('whole', 3, 3), shot('bust', 6, 3), shot('whole', 9, 3), shot('close', 12, 3)], [large, one(undefined, [])])
  assert.deepEqual(made.map(({ kind }) => kind), ['close', 'whole', 'close', 'whole', 'close'])
  // Not where the shot before is that one already, nor where there is none nearer.
  assert.deepEqual(inTurns([shot('close', 0, 3), shot('bust', 3, 3)], [large, one(undefined, [])]).map(({ kind }) => kind), ['close', 'bust'])
  assert.deepEqual(inTurns([shot('bust', 0, 3)], [{ ...large, framings: { whole: 1, bust: 1.22 } }, one(undefined, [])]).map(({ kind }) => kind), ['bust'])
})

test('to a shot of one alone and from it is cut, between two alike it may pass', () => {
  const shots = [shot('whole', 0, 2), shot('bust', 2, 2, { fadeIn: 0.9 }), shot('close', 4, 2, { fadeIn: 0.9 }), shot('waist', 6, 2, { fadeIn: 0.9 })]
  const made = apart(shots, ({ kind }) => kind === 'bust' || kind === 'close')
  assert.deepEqual(made.map(({ alone, fadeIn }) => [alone, fadeIn]), [[undefined, undefined], [true, undefined], [true, 0.9], [undefined, undefined]])
  assert.deepEqual(apart(shots, () => false), shots)
  // Laid out again, one is not alone because it was.
  assert.deepEqual(apart([shot('bust', 0, 2, { alone: true })], () => false), [shot('bust', 0, 2)])
})
