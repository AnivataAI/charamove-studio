// A shot aimed at moments: what it is of between them, what goes with that, and what stays so as it is cut or made of a move.

import type { Drawn } from './camera.ts'
import type { Film, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aimedBy, aimOf, enlarged, highAt, keysOfMove, viewAt } from './camera.ts'
import { setTo, shotThen } from './changing.ts'
import { done } from './commands.ts'
import { newFilm, readFilm } from './document.ts'

const her: Drawn = { size: { width: 1000, height: 1000 }, face: { x: 400, y: 100, width: 200, height: 200 } }
const plain: Film = { ...newFilm('f', ''), figure: { key: 'k', package: 'p', name: 'n' }, seconds: 10, stand: { x: 0.5, y: 1, size: 1 } }
const shot = (more: Partial<Segment> = {}, film = plain) => done(film, [{ do: 'add', segment: { id: 'c', row: 'camera', kind: 'whole', start: 0, duration: 10, ...more } }], 'hand')
const near = (value: number, wanted: number, by = 0.5) => assert.ok(Math.abs(value - wanted) <= by, `${value} is not ${wanted}`)
const middle = ({ x, y, width, height }: { x: number, y: number, width: number, height: number }) => [x + width / 2, y + height / 2]
const cutAt = (film: Film, at: number) => done(film, [{ do: 'split', id: 'c', at, her }], 'hand')
const same = (one: Film, other: Film, by = 1) => { for (const time of [0, 1, 2.9, 3.1, 4.5, 7, 9.9]) for (const name of ['x', 'y', 'width', 'roll'] as const) near(viewAt(one, time, her)[name] ?? 0, viewAt(other, time, her)[name] ?? 0, by) }

test('it comes nearer as fast all along as it looks, and goes straight there', () => {
  const film = shot({ keys: { zoom: [{ at: 0, value: 1, ease: 'even' }, { at: 10, value: 4 }], x: [{ at: 0, value: 0, ease: 'even' }, { at: 10, value: 1 }], y: [{ at: 0, value: 0, ease: 'even' }, { at: 10, value: 0.8 }] } })
  assert.equal(film.version, 25)
  near(viewAt(film, 5, her).width, 960)
  const [from, to] = [0, 9.9999].map(time => middle(viewAt(film, time, her)))
  let last = 0
  for (const time of [1, 3, 5, 7, 9]) {
    const [x, y] = middle(viewAt(film, time, her))
    const gone = (x - from[0]) / (to[0] - from[0])
    near((y - from[1]) / (to[1] - from[1]), gone, 0.01)
    assert.ok(gone > last && gone < 1)
    last = gone
  }
  assert.ok(highAt(film, 1, her, 1080) > 3.9 * 1080 && enlarged(film, film.segments[0], her) > 1)
  assert.deepEqual(readFilm(structuredClone(film))!.film.segments[0].keys, film.segments[0].keys)
})

test('put elsewhere at a moment it is there then, and as it was at the others', () => {
  const film = shot({ kind: 'bust', keys: { zoom: [{ at: 0, value: 1 }, { at: 10, value: 1.5 }], x: [{ at: 0, value: 0 }, { at: 10, value: 0 }], y: [{ at: 0, value: 0 }, { at: 10, value: 0 }] } })
  const one = film.segments[0]
  const then = shotThen(one, 5)
  const was = aimOf(film, her, then)
  const moved = done(film, [{ do: 'change', id: 'c', set: setTo(one, aimedBy(film, her, then, { x: 0.1 }), 5, 0.01) }], 'hand')
  near(middle(viewAt(moved, 5, her))[0], middle(was)[0] + was.width * 0.1, 2)
  for (const time of [0, 9.9999]) near(viewAt(moved, time, her).x, viewAt(film, time, her).x, 1)
})

test('a move made into moments looks as it did, and cut in two either does', () => {
  for (const kind of ['whole', 'bust']) for (const move of ['in', 'out', 'left', 'up'] as const) for (const ease of ['soft', 'even'] as const) {
    const film = shot({ kind, move, amount: 0.5, ease })
    const keyed = done(film, [{ do: 'change', id: 'c', set: keysOfMove(film, her, film.segments[0]) }], 'hand')
    assert.equal(keyed.segments[0].move, undefined)
    if (kind === 'bust' && (move === 'in' || move === 'out')) same(keyed, film, 4)
    for (const time of [0, 9.9999]) near(viewAt(keyed, time, her).x, viewAt(film, time, her).x, 3)
    same(cutAt(keyed, 3), keyed)
  }
  // Whom it is of stands elsewhere by then: all that is set is set anew at each moment, which is near enough.
  const visits = [{ do: 'add', segment: { row: 'show', kind: 'on', start: 0, duration: 4 } }, { do: 'add', segment: { row: 'show', kind: 'on', start: 4, duration: 6, stand: { x: 0.7, y: 1, size: 0.8 } } }] as const
  const film = shot({ kind: 'bust', keys: { zoom: [{ at: 0, value: 1 }, { at: 9, value: 1.6 }], x: [{ at: 2, value: 0.1 }] } }, done(plain, visits, 'hand'))
  same(cutAt(film, 6), film, 20)
})

test('it leans as is set, and never shows what is beside the picture', () => {
  const film = shot({ keys: { roll: [{ at: 0, value: -10, ease: 'even' }, { at: 10, value: 10 }] } })
  assert.deepEqual([0, 5, 10].map(time => Math.round(viewAt(film, time, her).roll! * 10) / 10 + 0), [-10, 0, 10])
  assert.equal(viewAt(film, 5, her).width, viewAt(film, 0, her).width)
  same(cutAt(film, 3), film)
})

test('what would have it somewhere else is not taken with it', () => {
  const x = [{ at: 0, value: 0 }]
  assert.throws(() => shot({ move: 'in', keys: { x } }), /no move of its own/)
  assert.throws(() => shot({ turn: 5, keys: { roll: x } }), /no turn of its own/)
  assert.throws(() => shot({ keys: { opacity: x } }), /x, y, zoom, roll/)
  assert.throws(() => shot({ keys: { zoom: x } }), /0.1 to 8/)
  assert.ok(shot({ move: 'around-left', keys: { x } }))
})
