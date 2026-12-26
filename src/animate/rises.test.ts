// A rise and a sink go past 1, as far as each figure's body gives; nothing else does.

import type { Playback } from '../edits.ts'
import type { Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sanitizeDriverPatch } from '@myriad-you/figure-player/internals'
import { poseOf as drawnBy } from '../catchlight/pose.ts'
import { poseOf } from '../livliv/pose.ts'
import { risesOf } from '../looking.ts'
import { jumps } from './checking.ts'
import { done, Refused, type Asked } from './commands.ts'
import { mostOf, newFilm, readFilm } from './document.ts'
import { momentOf } from './sample.ts'

const body = (kind: string, amount: number, more: Partial<Asked> = {}): Asked => ({ id: 'a', row: 'her', part: 'body', kind, start: 2, duration: 3, amount, ...more })
const film = (...segments: Asked[]) => done({ ...newFilm('f', 'f'), seconds: 10 }, segments.map(segment => ({ do: 'add' as const, segment })), 'hand')
const lift = (of: ReturnType<typeof film>, time: number) => momentOf(of, time).driver.bodyLift as number

test('a figure is given no more than its body has, in hundredths', () => {
  const figure = (pivot: number, ...tops: number[]) => ({ anchors: { face: { y0: 0, y1: 1000 }, neckBottom: 1100, bodyPivot: { y: pivot } }, layers: tops.map(y => ({ y })) }) as unknown as Playback
  assert.deepEqual(risesOf(figure(9000, 300, 200)), { rise: 2.4, sink: 2.4 })
  const bust = risesOf(figure(2000, 200))
  assert.ok(bust.rise > 1.1 && bust.rise < 2.4 && bust.sink === bust.rise && Number.isInteger(Math.round(bust.rise * 1e6) / 1e4), `${bust.rise}`)
  // Its hair would be cut off by the top of its picture: 50 px is what 1 lifts it.
  assert.deepEqual(risesOf(figure(9000, 300, 75)), { rise: 1.5, sink: 2.4 })
  assert.deepEqual(risesOf(figure(9000, 10)), { rise: 1, sink: 2.4 })
  assert.deepEqual([9, -9].map(bodyLift => sanitizeDriverPatch({ bodyLift }).bodyLift), [mostOf('rise'), -mostOf('sink')], 'as the player has it')
})

test('it is seen as far as it was asked for, either way, and what is asked of others ends at 1', () => {
  assert.ok(Math.abs(lift(film(body('rise', 2.4)), 3.5) - 2.4) < 0.1)
  assert.ok(Math.abs(lift(film(body('sink', 1.38)), 3.5) + 1.38) < 0.1)
  assert.throws(() => film(body('rise', 2.5)), Refused)
  assert.throws(() => film(body('forward', 1.2)), Refused)
})

test('one that comes on screen as it rises goes on smoothly', () => {
  const f = film(body('rise', 2.4, { start: 0, duration: 6 }), { row: 'show', kind: 'on', start: 1, duration: 8, enter: 'above', fadeIn: 0.8 } as Asked)
  assert.ok(Math.abs(lift(f, 4) - 2.4) < 0.1, 'and is there')
  for (let time = 0.6; time < 4; time += 1 / 60) assert.ok(Math.abs(lift(f, time + 1 / 60) - lift(f, time)) < 0.2, `at ${time}`)
})

test('changed to what goes only to 1, it is all there is of that', () => {
  const changed = done(film(body('rise', 2)), [{ do: 'change', id: 'a', set: { kind: 'forward' } }], 'hand')
  assert.equal((changed.segments[0] as Segment).amount, 1)
  assert.equal(done(film(body('rise', 2)), [{ do: 'change', id: 'a', set: { kind: 'sink' } }], 'hand').segments[0]!.amount, 2)
})

test('a film is of the version that knows it only where one goes past 1', () => {
  const [usual, more] = [film(body('rise', 1)), film(body('rise', 1.2))]
  assert.ok(usual.version < more.version)
  assert.equal(more.version, 15)
  assert.equal(readFilm(JSON.parse(JSON.stringify(more)))!.film.segments[0]!.amount, 1.2)
})

test('all of it in its usual time is no jump, and at once it is one', () => {
  const stood = (of: ReturnType<typeof film>) => Array.from({ length: 180 }, (_, index) => ({ time: index / 30, driver: momentOf(of, index / 30).driver }) as never)
  const [usual, sudden] = [film(body('rise', 2.4)), film(body('rise', 2.4, { fadeIn: 0.05 }))]
  assert.deepEqual(jumps(usual, stood(usual)), [])
  assert.equal(jumps(sudden, stood(sudden)).length, 1)
  // Two of them, a rise and then a lean, are two, each with its own.
  const both = film(body('rise', 1, { start: 1, duration: 1, fadeIn: 0.05 }), body('lean-left', 1, { id: 'b', start: 4, duration: 1, fadeIn: 0.05 }))
  assert.deepEqual(jumps(both, stood(both)).map(({ segments, from, to }) => [segments, to >= from]), [[['a'], true], [['b'], true]])
})

test('from one that goes far into one that does not it never jumps, nor goes over what was asked', () => {
  const [then, bouncing] = [{ id: 'b', start: 5, duration: 3 }, [0.3, 1.5, 0.6, 1.5] as const]
  const down = film(body('rise', 2.4), body('sink', 1, { ...then, curve: bouncing as never }))
  for (let time = 5; time < 8; time += 0.02) assert.ok(lift(down, time) > -1.15, `${lift(down, time)} at ${time}`)
  const gone = film(body('rise', 2.4), body('rise', 1, then), { row: 'show', kind: 'on', start: 0, duration: 5.4, leave: 'above', fadeOut: 0.3 } as Asked)
  for (let time = 4; time < 6; time += 0.001) assert.ok(Math.abs(lift(gone, time + 0.001) - lift(gone, time)) < 0.03, `at ${time}`)
})

test('a character of others’ rises as far as it did', () => {
  const still = { seconds: 0, breath: 0, open: 1, faces: new Map(), grounded: false } as never
  const moved = (bodyLift: number) => poseOf({ driver: { bodyLift }, mouth: null }, still).move
  assert.deepEqual(moved(2.4), moved(1))
  const other = (bodyLift: number) => drawnBy({ driver: { bodyLift }, mouth: null }, { breath: 0, lean: 1 })
  assert.deepEqual(other(2.4), other(1))
})
