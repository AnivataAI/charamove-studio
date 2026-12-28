import type { Asked, Step } from './commands.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { poseOf as catchlightPose } from '../catchlight/pose.ts'
import { poseOf as livlivPose } from '../livliv/pose.ts'
import { joins } from './adding.ts'
import { done, Refused } from './commands.ts'
import { newFilm, readFilm } from './document.ts'
import { momentOf } from './sample.ts'

const her = (part: Asked['part'], kind: string, start: number, duration: number, more: Partial<Asked> = {}): Asked => ({ row: 'her', part, kind, start, duration, amount: 1, ...more })
const filmOf = (...asked: Asked[]): Film => done(newFilm('t1', 'Test'), asked.map(segment => ({ do: 'add' as const, segment })), 'hand')
const at = (film: Film, time: number) => momentOf(film, time).driver as Record<string, number>

test('one brow is raised by itself, over a face too, and by a curve', () => {
  const smile = her('face', 'smile', 1, 6)
  const brow = her('face', 'brow-left', 2, 3, { together: true, amount: 0.8 })
  const film = filmOf(smile, brow)
  assert.equal(film.version, 29)
  assert.ok(Math.abs(at(film, 3.5).browLiftL - 0.8) < 1e-9)
  assert.equal(at(film, 3.5).browLiftR, 0)
  // The smile and what it does with both brows is as it was.
  for (const name of ['lipCurve', 'eyeSmile', 'browLift']) assert.equal(at(film, 3.5)[name], at(filmOf(smile), 3.5)[name])
  assert.equal(at(film, 6).browLiftL, 0)
  assert.ok(joins(filmOf(smile), { ...brow, together: undefined }, 3))
  assert.ok(joins(filmOf(brow), her('face', 'brow-right', 2, 1), 3))
  const curves = filmOf(her('motion', 'curves', 1, 4, { values: { browLeft: -0.5, browRight: [{ at: 0, value: 0 }, { at: 2, value: 1 }] } }))
  assert.equal(curves.version, 29)
  assert.equal(at(curves, 3.5).browLiftL, -0.5)
  assert.equal(at(curves, 3.5).browLiftR, 1)
  assert.equal(filmOf(her('motion', 'curves', 1, 4, { values: { brows: 1 } })).version, 27)
})

test('characters of others raise one brow too', () => {
  const driver = { browLift: 0.2, browLiftL: 0.5 }
  const { params } = livlivPose({ driver, mouth: null } as never, { faces: new Map(), open: 1, breath: 0, grounded: false })
  assert.deepEqual([params.browLY, params.browRY], [0.7, 0.2])
  const pose = catchlightPose({ driver, mouth: null } as never, { breath: 0, lean: 1 }) as Record<string, number>
  assert.deepEqual([pose.brow_left_height, pose.brow_right_height], [0.7, 0.2])
})

test('a hand waves as fast and as far as it is asked to, on its way down too', () => {
  const film = filmOf(her('gesture', 'wave', 1, 2, { side: 'R', rate: 1.5, reach: 0.6 }), her('gesture', 'wave', 5, 3))
  assert.equal(film.version, 29)
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(film)))?.film.segments[0].rate, 1.5)
  const waving = (time: number) => { const now = at(film, time); return [now.handWaveRateL, now.handWaveReachL, now.handWaveRateR, now.handWaveReachR] }
  assert.deepEqual([0.5, 2, 3.2, 6].map(waving), [[1, 1, 1, 1], [1, 1, 1.5, 0.6], [1, 1, 1.5, 0.6], [1, 1, 1, 1]])
  assert.equal(filmOf(her('gesture', 'wave', 1, 2)).version < 29, true)
  // What does not wave has none of it, and what is made that has none left.
  const id = film.segments[0].id
  assert.equal(done(film, [{ do: 'change', id, set: { kind: 'point' } }], 'hand').segments[0].rate, undefined)
  const wrong = (step: Step, says: RegExp) => assert.throws(() => done(film, [step], 'hand'), (error: unknown) => error instanceof Refused && says.test(error.message))
  wrong({ do: 'add', segment: her('gesture', 'chin', 1, 2, { rate: 2 }) }, /waves/)
  wrong({ do: 'change', id, set: { rate: 4 } }, /0.25 to 3/)
  wrong({ do: 'change', id, set: { reach: -1 } }, /0 to 2/)
})
