import type { Asked, Step } from './commands.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { done, Refused } from './commands.ts'
import { FINER_SINCE, newFilm, readFilm } from './document.ts'
import { AT_EASE, CONTROL_NAMES, CONTROLS, GROUPS, SHARED } from './motion.ts'
import { blinksIn, facesAt, momentOf } from './sample.ts'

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

test('two in a row pass into each other in what both move', () => {
  const f = film(curves({ blush: 1, brows: 0.5 }), curves({ blush: 0.4 }, { id: 'n', start: 8, duration: 3 }))
  near(at(f, 7.9).accentBlush, 1)
  near(at(f, 8.1).accentBlush, 0.7)
  // What the next one does not name goes back by itself, by its end.
  assert.ok(at(f, 7.9).browLift! < 0.4)
  near(at(f, 8.01).browLift, 0)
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

/** No step from one frame to the next is larger than this in `film`. */
const steady = (film: Film, name: 'headYaw' | 'headRoll' | 'lidL' | 'accentBlush', most: number) => {
  for (let time = 0; time < 12; time += 1 / 60) assert.ok(Math.abs(at(film, time + 1 / 60)[name]! - at(film, time)[name]!) < most, `${name} at ${time}`)
}

test('one in the midst of another leaves it what it does not name, and gives back the rest', () => {
  const f = film(curves({ turn: 0.8 }, { start: 1, duration: 8 }), curves({ blush: 1 }, { id: 'n', start: 3, duration: 2 }))
  const without = film(curves({ turn: 0.8 }, { start: 1, duration: 8 }))
  for (const time of [2.8, 4, 6, 8.95]) assert.equal(at(f, time).headYaw, at(without, time).headYaw)
  steady(f, 'headYaw', 0.12)
  const same = film(curves({ turn: 0.8 }, { start: 1, duration: 8 }), curves({ turn: -0.5 }, { id: 'n', start: 3, duration: 2 }))
  near(at(same, 4).headYaw, -0.5, 0.06)
  near(at(same, 6).headYaw, 0.8, 0.06)
  steady(same, 'headYaw', 0.2)
  // So it is with what goes on together, and with winks.
  const tilts = [[1, 6], [3, 1]].map(([start, duration], index): Step => ({ do: 'add', segment: { id: `t${index}`, row: 'her', part: 'head', kind: 'tilt-left', start, duration, together: true } }))
  steady(film(...tilts), 'headRoll', 0.12)
  const winks = [[1, 6, 'wink-left'], [3, 1, 'wink-right']].map(([start, duration, kind], index): Step => ({ do: 'add', segment: { id: `t${index}`, row: 'her', part: 'face', kind, start, duration } as Asked }))
  steady(film(...winks), 'lidL', 0.5)
})

test('a curve that goes past its end takes no control further than it goes', () => {
  const f = film(curves({ lidLeft: 0, blush: 1 }, { ease: undefined, curve: [0.3, 1.5, 0.6, 1.5] } as never))
  for (let time = 1.9; time < 8.2; time += 1 / 60) {
    const { lidL, accentBlush } = at(f, time)
    assert.ok(lidL! >= 0 && lidL! <= 1 && accentBlush! >= 0 && accentBlush! <= 1)
  }
})

test('made something else, nothing is left of its values', () => {
  const f = done(film(curves({ turn: 1 })), [{ do: 'change', id: 'm', set: { part: 'head', kind: 'nod' } }], 'hand')
  assert.equal(f.segments[0].values, undefined)
})

test('however those of one kind lie on each other, nothing jumps', () => {
  let seed = 7
  const any = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const kinds = [{ part: 'motion', kind: 'curves' }, { part: 'face', kind: 'blush', together: true }, { part: 'head', kind: 'tilt-left', together: true }, { part: 'face', kind: 'wink-left' }] as const
  for (let round = 0; round < 120; round += 1) {
    const what = kinds[round % kinds.length]
    const starts = Array.from({ length: 2 + round % 3 }, () => 1 + any() * 6)
    const f = film(...starts.map((start, index): Step => {
      // Some of them end together, or nearly.
      const duration = index > 0 && any() < 0.4 ? Math.max(0.6, 8 - start + (any() - 0.5) * 0.4) : 0.6 + any() * 4
      return { do: 'add', segment: { id: `k${index}`, row: 'her', ...what, start, duration, amount: 1, ...(what.part === 'motion' ? { values: { [any() < 0.7 ? 'blush' : 'tilt']: any() } } : what.kind === 'wink-left' ? {} : { amount: 0.3 + any() * 0.7 }), ...(any() < 0.15 && what.kind !== 'wink-left' ? { then: 'hold' } : {}) } as Asked }
    }))
    const seen = (time: number) => [at(f, time).accentBlush!, at(f, time).headRoll!, at(f, time).lidL!, facesAt(f, time, () => 1).get('blush') ?? 0]
    let was = seen(0)
    for (let time = 1 / 60; time < 11.9; time += 1 / 60) {
      const now = seen(time)
      for (const [index, value] of now.entries()) assert.ok(Math.abs(value - was[index]) < 0.42, `round ${round}, ${index} at ${time.toFixed(3)}: ${was[index]} to ${value}, ${JSON.stringify(f.segments)}`)
      was = now
    }
  }
})

test('each control goes as far as it can, over a face as over none, and is back after', () => {
  const plain = film()
  for (const name of CONTROL_NAMES) {
    const { of, way = 1, min, max } = CONTROLS[name] as { of: keyof ReturnType<typeof at>, way?: number, min: number, max: number }
    for (const value of [min, max]) {
      const f = film(curves({ [name]: value }))
      near(at(f, 5)[of] as number, value * way)
      assert.deepEqual(at(f, 9), at(plain, 9), name)
    }
    assert.ok(GROUPS.includes(CONTROLS[name].group))
  }
  for (const name of CONTROL_NAMES.filter(name => !SHARED.includes(name))) assert.equal(at(plain, 5)[CONTROLS[name].of], AT_EASE[CONTROLS[name].of], name)
})

test('a film whose curves have a finer control is of the version that has it, and is read again', () => {
  assert.ok(film(curves({ turn: 0.5, lookX: 1 })).version < FINER_SINCE)
  for (const name of CONTROL_NAMES.filter(name => !SHARED.includes(name))) {
    const f = film(curves({ [name]: CONTROLS[name].max }))
    assert.equal(f.version, FINER_SINCE, name)
    assert.deepEqual(readFilm(JSON.parse(JSON.stringify(f)))!.film.segments, f.segments)
  }
})

test('a mouth that a curve opens passes to the voice’s and back without a jump', () => {
  const f = film(curves({ open: 0.8, mouthSize: 1.4 }), { do: 'add', segment: { row: 'mouth', kind: 'a', start: 4, duration: 0.3 } } as Step)
  near(at(f, 2.8).jaw, 0.8)
  assert.equal(at(f, 3.6).jaw, 0)
  // Not as the vowel itself opens and shuts, which is as quick as a mouth is.
  for (let time = 2.6; time < 7; time += 1 / 60) if (time < 3.6 || time > 4.7) for (const name of ['jaw', 'mouthScale'] as const) assert.ok(Math.abs(at(f, time + 1 / 60)[name]! - at(f, time)[name]!) < 0.2, `${name} at ${time}`)
})
