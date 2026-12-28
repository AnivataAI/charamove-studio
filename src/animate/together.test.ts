import type { Asked } from './commands.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { joins, usual } from './adding.ts'
import { done } from './commands.ts'
import { newFilm, readFilm, TOGETHER_SINCE } from './document.ts'
import { blinksIn, facesAt, momentOf } from './sample.ts'
import { stacksOf } from './stacks.ts'

const her = (part: Asked['part'], kind: string, start: number, duration: number, more: Partial<Asked> = {}): Asked => ({ row: 'her', part, kind, start, duration, amount: 0.5, ...more })
const filmOf = (...asked: Asked[]): Film => done(newFilm('t1', 'Test'), asked.map(segment => ({ do: 'add' as const, segment })), 'hand')
const at = (film: Film, time: number) => momentOf(film, time).driver as Record<string, number>
const near = (value: number, wanted: number, by = 0.02) => assert.ok(Math.abs(value - wanted) <= by, `${value} is not ${wanted}`)

test('a tilt goes on together with a turn; without being told to it takes its place', () => {
  const turned = at(filmOf(her('head', 'turn-left', 1, 6)), 4)
  const both = at(filmOf(her('head', 'turn-left', 1, 6), her('head', 'tilt-right', 2, 4, { together: true })), 4)
  near(both.headYaw, turned.headYaw)
  near(both.headRoll - turned.headRoll, 0.5)
  const over = at(filmOf(her('head', 'turn-left', 1, 6), her('head', 'tilt-right', 2, 4)), 4)
  near(over.headYaw - turned.headYaw, 0.5)
})

test('one that goes on together ends by itself, and passes into the next of its own way', () => {
  const film = filmOf(her('head', 'turn-left', 1, 8), her('head', 'tilt-right', 2, 2, { together: true }), her('head', 'tilt-left', 4, 2, { together: true }))
  const plain = filmOf(her('head', 'turn-left', 1, 8))
  near(at(film, 3).headRoll - at(plain, 3).headRoll, 0.5)
  near(at(film, 5).headRoll - at(plain, 5).headRoll, -0.5)
  near(at(film, 7).headRoll, at(plain, 7).headRoll)
})

test('a blush goes with a laugh, and nothing goes farther than it can', () => {
  const film = filmOf(her('face', 'laugh', 1, 6, { amount: 1 }), her('face', 'blush', 1, 6, { amount: 1, together: true }))
  const now = at(film, 4)
  assert.equal(now.accentBlush, 1)
  assert.equal(now.jaw, 1)
  assert.equal(now.lipCurve, 1)
  assert.deepEqual([...facesAt(film, 4, () => 1)], [['laugh', 1], ['blush', 1]])
})

test('a wink shuts one eye over whatever face there is, and she does not blink with both meanwhile', () => {
  const film = filmOf(her('face', 'smile', 1, 18, { amount: 0.8 }), her('face', 'wink-left', 2, 16, { amount: 1 }))
  const now = at(film, 5)
  assert.equal(now.lidL, 0)
  assert.ok(now.lidR > 0.5 && now.lipCurve > 0.3)
  assert.equal(blinksIn({ ...film, seconds: 20 }, 2, 17.9), false)
  assert.equal(at(film, 19).lidL, 1)
})

test('it is told of only where it is meant, and the film is of the version that knows it', () => {
  assert.equal(filmOf(her('head', 'nod', 1, 1, { together: true })).version, TOGETHER_SINCE)
  assert.equal(filmOf(her('face', 'wink-right', 1, 1)).version, TOGETHER_SINCE)
  assert.ok(filmOf(her('head', 'nod', 1, 1)).version < TOGETHER_SINCE)
  for (const [part, kind] of [['gesture', 'wave'], ['light', 'wind'], ['face', 'wink-left'], ['face', 'open']] as const) assert.throws(() => filmOf(her(part, kind, 1, 1, { together: true })), /together/)
  const film = filmOf(her('face', 'blush', 1, 2, { together: true }))
  assert.equal(readFilm(JSON.parse(JSON.stringify(film)))!.film.segments[0].together, true)
  const [{ id }] = film.segments
  assert.equal(done(film, [{ do: 'change', id, set: { kind: 'wink-left' } }], 'hand').segments[0].together, undefined)
})

test('one that is added goes with what is there when the two go different ways', () => {
  const film = filmOf(her('head', 'turn-left', 1, 6))
  assert.equal(joins(film, usual('head', 'tilt-left', 0), 3), true)
  assert.equal(joins(film, usual('head', 'nod', 0), 3), true)
  assert.equal(joins(film, usual('head', 'turn-right', 0), 3), false)
  assert.equal(joins(film, usual('head', 'up-left', 0), 3), false)
  assert.equal(joins(film, usual('head', 'tilt-left', 0), 8), false)
  assert.equal(joins(film, usual('body', 'forward', 0), 3), false)
  assert.equal(joins(filmOf(her('head', 'turn-left', 1, 2, { then: 'hold' })), usual('head', 'tilt-left', 0), 8), true)
})

test('those that go on at once share their row, each in its own place', () => {
  const film = filmOf(her('head', 'turn-left', 1, 6), her('head', 'tilt-left', 2, 1, { together: true }), her('head', 'nod', 4, 1, { together: true }), her('head', 'turn-right', 8, 1))
  const stacks = stacksOf(film.segments)
  assert.deepEqual(film.segments.map(({ id }) => stacks.get(id)), [[0, 3], [1, 3], [2, 3], undefined])
  const hands = filmOf(her('gesture', 'wave', 1, 3, { side: 'R' }), her('gesture', 'point', 2, 3, { side: 'L' }))
  assert.deepEqual(hands.segments.map(({ id }) => stacksOf(hands.segments).get(id)), [[1, 2], [0, 2]])
})
