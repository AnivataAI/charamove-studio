import type { Asked, Step } from './commands.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { done, Refused } from './commands.ts'
import { newFilm, readFilm } from './document.ts'
import { blinksIn, momentOf } from './sample.ts'

const curves = (values: Record<string, unknown>, more: Partial<Asked> = {}): Step => ({ do: 'add', segment: { id: 'm', row: 'her', part: 'motion', kind: 'curves', start: 2, duration: 6, values, ...more } as Asked })
const film = (...steps: Step[]): Film => done({ ...newFilm('f', 'f'), seconds: 12 }, steps, 'hand')
const at = (film: Film, time: number) => momentOf(film, time).driver
const near = (is: number | undefined, wanted: number, by = 0.03) => assert.ok(Math.abs(is! - wanted) < by, `${is} is not ${wanted}`)

test('what is written goes as its moments say, and only that', () => {
  const head: Step = { do: 'add', segment: { id: 'h', row: 'her', part: 'head', kind: 'tilt-right', start: 1, duration: 9, amount: 0.8 } }
  const plain = film(head)
  const f = film(head, curves({ turn: [{ at: 1, value: -0.6, ease: 'even' }, { at: 5, value: 0.6 }], lidLeft: 0.2, lookY: 0.5 }))
  // As late as the player is with it, it is asked for before.
  for (const [time, wanted] of [[4.89, -0.0], [5.89, 0.3], [3, -0.6 + 0.11 * 0.3]]) near(at(f, time).headYaw! - at(plain, time).headYaw!, wanted)
  near(at(f, 5).lidL, 0.2)
  near(at(f, 5).lidR, 1)
  near(at(f, 5).gazeY, -0.5)
  assert.equal(at(f, 5).headRoll, at(plain, 5).headRoll)
  // It comes and goes softly, and is gone then.
  near(at(f, 2.1).lidL, 0.6)
  assert.deepEqual(at(f, 9), at(plain, 9))
})

test('two in a row pass into each other, whatever each of them moves', () => {
  const f = film(curves({ blush: 1, brows: 0.5 }), curves({ blush: 0.4 }, { id: 'n', start: 8, duration: 3 }))
  near(at(f, 7.9).accentBlush, 1)
  const middle = at(f, 8.1)
  near(middle.accentBlush, 0.7)
  near(middle.browLift, 0.25)
  near(at(f, 9).browLift, 0)
})

test('eyes that are told how far to be open do not blink by themselves', () => {
  assert.ok(blinksIn(film(), 3, 7))
  assert.ok(!blinksIn(film(curves({ lidRight: 1 })), 3, 7))
  assert.ok(blinksIn(film(curves({ turn: 1 })), 3, 7))
})

test('cut in two, or with time put in, it goes on where it was', () => {
  const values = { turn: [{ at: 0, value: 0, ease: 'even' }, { at: 6, value: 0.9 }] }
  const whole = film(curves(values, { cut: 'both' }))
  const cut = done(whole, [{ do: 'split', id: 'm', at: 5 }], 'hand')
  for (const time of [3, 4.9, 5.4, 7]) near(at(cut, time).headYaw, at(whole, time).headYaw!)
  const longer = done(whole, [{ do: 'insert', at: 1, seconds: 2 }], 'hand')
  near(at(longer, 7).headYaw, at(whole, 5).headYaw!, 0.06)
  assert.equal(readFilm(JSON.parse(JSON.stringify(cut)))!.lost, 0)
  assert.equal(cut.version, 27)
})

test('what cannot be is told by its name and its range', () => {
  const refused = (values: Record<string, unknown>, words: RegExp) => assert.throws(() => film(curves(values)), (error: unknown) => error instanceof Refused && words.test(error.message))
  refused({ yaw: 1 }, /there is no yaw; there are turn, up/)
  refused({ lidLeft: -0.5 }, /lidLeft is a number from 0 to 1/)
  refused({ turn: [{ at: 0, value: 2 }] }, /turn is a number from -1 to 1/)
  refused({ turn: '#ffffff' }, /turn is a number/)
  assert.equal(done(film(curves({ turn: 1, tilt: 1 })), [{ do: 'change', id: 'm', set: { values: { turn: null } as never } }], 'hand').segments.find(({ id }) => id === 'm')!.values!.turn, undefined)
})
