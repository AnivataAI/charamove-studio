import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aimedBy, aimOf, enlarged, faceIn, framingsOf, highAt, nearestIn, viewAt } from './camera.ts'
import { faceSeen, shotsWrong } from './checking.ts'
import { done, Refused, type Step } from './commands.ts'
import { type Film, newFilm, readFilm } from './document.ts'
import { roomFor } from './room.ts'
import { besideShot, draftShots, shotHere, shotsAmong } from './shots.ts'

/** One to her waist, and one to her feet. */
const HALF = { size: { width: 1133, height: 1511 }, face: { x: 367, y: 304, width: 433, height: 437 } }
const FULL = { size: { width: 3431, height: 4067 }, face: { x: 1558, y: 222, width: 400, height: 481 } }
const film = (size = 0.9, wide = true): Film => ({ ...newFilm('f', ''), seconds: 20, frame: { width: wide ? 1920 : 1080, height: wide ? 1080 : 1920, fps: 30, background: '#000000' }, stand: { x: 0.5, y: 1, size } })
const shot = (start: number, duration: number, kind: string, more = {}): Step => ({ do: 'add', segment: { row: 'camera', kind, start, duration, ...more } })
const made = (steps: Step[], from = film()) => done(from, steps, 'hand')
const near = (a: number, b: number, by = 0.6) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`)
const zoomAt = (of: Film, time: number, her = HALF) => of.frame.width / viewAt(of, time, her).width

test('without a shot the whole picture is seen, and with one her face is where its kind has it', () => {
  assert.deepEqual(viewAt(film(), 3, HALF), { x: 0, y: 0, width: 1920, height: 1080 })
  for (const her of [HALF, FULL]) for (const wide of [true, false]) {
    const with_ = made([shot(0, 5, 'close')], film(1, wide))
    const face = faceSeen(with_, 2, her)!
    near((face.x + face.width / 2) / with_.frame.width, 0.5, 0.01)
    near((face.y + face.height / 2) / with_.frame.height, 0.44, 0.01)
    assert.ok(face.height / with_.frame.height < 0.581 && face.width / with_.frame.width < 0.681)
    // The view is of the frame's own shape and within the picture.
    const view = viewAt(with_, 2, her)
    near(view.width / view.height, with_.frame.width / with_.frame.height, 0.001)
    assert.ok(view.x >= 0 && view.y >= 0 && view.x + view.width <= with_.frame.width + 0.001 && view.y + view.height <= with_.frame.height + 0.001)
    assert.deepEqual(viewAt(with_, 6, her), { x: 0, y: 0, width: with_.frame.width, height: with_.frame.height })
  }
  assert.deepEqual(viewAt(made([shot(0, 5, 'close')]), 2, null), { x: 0, y: 0, width: 1920, height: 1080 })
})

test('only the kinds that are nearer than the last are there for her', () => {
  assert.deepEqual(Object.keys(framingsOf(film(1), HALF)), ['whole', 'bust', 'close'])
  assert.deepEqual(Object.keys(framingsOf(film(1), FULL)), ['whole', 'waist', 'bust', 'close'])
  assert.deepEqual(framingsOf(film(1), { ...HALF, face: null }), { whole: 1 })
})

test('a shot moves slowly all the while, and what is beside the picture is never seen', () => {
  const into = made([shot(0, 4, 'bust', { move: 'in', amount: 1 })])
  const zooms = [0, 1, 2, 3, 3.99].map(time => zoomAt(into, time))
  assert.ok(zooms.every((zoom, index) => index === 0 || zoom > zooms[index - 1]))
  near(zooms[4] / zooms[0], 1.5, 0.01)
  const out = made([shot(0, 4, 'bust', { move: 'out', amount: 1 })])
  near(zoomAt(out, 0) / zoomAt(out, 3.99), 1.5, 0.01)
  for (const move of ['left', 'right', 'up', 'down'] as const) {
    const aside = made([shot(0, 4, 'whole', { move, amount: 1 })])
    const [a, b] = [viewAt(aside, 0, HALF), viewAt(aside, 3.999, HALF)]
    const by = move === 'left' || move === 'right' ? (b.x - a.x) / a.width : (b.y - a.y) / a.height
    near(by, move === 'left' || move === 'up' ? -0.4 : 0.4, 0.01)
    for (const { x, y, width, height } of [a, b]) assert.ok(x >= 0 && y >= 0 && x + width <= 1920.001 && y + height <= 1080.001)
  }
})

test('a near shot goes after her head as she leans, slowly and no further than she goes in the whole', () => {
  const her = { ...FULL, leans: { bodyLean: [{ x: -900, y: 60 }, { x: 900, y: 60 }] as const } }
  const lean = (start: number, duration: number, kind: string): Step => ({ do: 'add', segment: { row: 'her', part: 'body', kind, start, duration, amount: 1 } })
  const of = made([shot(0, 10, 'close'), shot(10, 5, 'whole'), lean(1, 3, 'lean-left'), lean(5, 3, 'lean-right')], film(1))
  let last = viewAt(of, 0, her)
  let far = 0
  for (let time = 0; time < 9.9; time += 1 / 30) {
    const view = viewAt(of, time, her)
    // Never faster than her own way across takes, and without a jump.
    assert.ok(Math.abs(view.x - last.x) < 0.1 * view.width, `${time}`)
    const face = faceSeen(of, time, her)!
    far = Math.max(far, Math.abs((face.x + face.width / 2) / 1920 - 0.5))
    last = view
  }
  const whole = Math.abs(900 * 1080 / 4067) / 1920
  // Held, she is as far aside as in the whole; from one side to the other at once, more for a moment, and still seen.
  const held = faceSeen(of, 2.8, her)!
  near((held.x + held.width / 2) / 1920 - 0.5, -whole, 0.03)
  assert.ok(far < 0.32, `${far}`)
  assert.deepEqual(viewAt(of, 12, her), { x: 0, y: 0, width: 1920, height: 1080 })
})

test('a shot cuts from the last one, or passes from it without a jump', () => {
  const cut = made([shot(0, 4, 'whole'), shot(4, 4, 'close')])
  assert.ok(zoomAt(cut, 3.99) === 1 && zoomAt(cut, 4) > 1.5)
  const passes = made([shot(0, 4, 'whole'), shot(4, 4, 'close', { fadeIn: 1 })])
  let last = zoomAt(passes, 3.99)
  for (let time = 4; time < 5.2; time += 1 / 60) {
    const now = zoomAt(passes, time)
    assert.ok(now >= last - 1e-6 && now / last < 1.05)
    last = now
  }
  near(last, zoomAt(passes, 6), 0.001)
  // From nothing it comes from the whole; at the film's beginning there is nothing to come from.
  near(zoomAt(made([shot(2, 4, 'close', { fadeIn: 1 })]), 2), 1, 0.001)
  assert.ok(zoomAt(made([shot(0, 4, 'close', { fadeIn: 1 })]), 0) > 1.5)
  // She is drawn as large for all of it as the nearest needs.
  near(nearestIn(passes, 4.01, HALF), zoomAt(passes, 6), 0.001)
  near(highAt(passes, 4.01, HALF, 1080), 0.9 * 1080 * zoomAt(passes, 6), 0.01)
})

test('dragged, what was held stays under the pointer, and dragged past the side it comes back at once', () => {
  const of = made([shot(0, 5, 'close')])
  const held = of.segments[0]
  const before = aimOf(of, HALF, held)
  const moved = made([{ do: 'change', id: held.id, set: aimedBy(of, HALF, held, { x: 0.1, y: -0.05 }) }], of)
  const after = aimOf(moved, HALF, moved.segments[0])
  near(after.x - before.x, 0.1 * before.width)
  near(after.y - before.y, -0.05 * before.height)
  const past = { ...held, ...aimedBy(of, HALF, held, { x: 50 }) }
  near(aimOf(of, HALF, past).x + aimOf(of, HALF, past).width, 1920)
  assert.ok(aimOf(of, HALF, { ...past, ...aimedBy(of, HALF, past, { x: -0.1 }) }).x < 1920 - before.width - 0.05 * before.width)
  near(1920 / aimOf(of, HALF, { ...held, ...aimedBy(of, HALF, held, { zoom: 3 }) }).width, 3, 0.01)
})

test('a film has shots from version 3 on, and once all are taken out none comes by itself', () => {
  const plain = film()
  const with_ = made([shot(0, 5, 'close')])
  assert.deepEqual([plain.version, with_.version, with_.segments[0].amount], [1, 3, 0.3])
  const none = made([{ do: 'remove', id: with_.segments[0].id }], with_)
  assert.deepEqual([none.noShots, made([shot(1, 2, 'bust')], none).noShots], [true, undefined])
  assert.equal(readFilm(JSON.parse(JSON.stringify(none)))!.film.noShots, true)
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(with_)))!.film.segments, with_.segments)
  // One drafted before there were shots does not get them unasked.
  const nod = { do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 1, duration: 1 } } as Step
  const old = done(plain, [nod], 'auto')
  assert.deepEqual([readFilm(JSON.parse(JSON.stringify(old)))!.film.noShots, readFilm(JSON.parse(JSON.stringify(plain)))!.film.noShots], [true, undefined])
  for (const wrong of [{ kind: 'near' }, { move: 'round' }, { zoom: 9 }, { fadeOut: 1 }, { x: Number.NaN }]) assert.throws(() => made([shot(0, 5, 'close', wrong)]), Refused)
  assert.throws(() => made([shot(0, 1, 'close')], { ...plain, action: { clip: 'idle', loop: true } } as Film), Refused)
})

test('the first draft changes where a phrase begins, not too often, and has a hand that is up in the picture', () => {
  const phrases = Array.from({ length: 24 }, (_, index) => ({ start: index * 2.5 + 0.3, end: index * 2.5 + 2.3, loud: index % 6 === 5 ? -8 : -20 - index % 3 }))
  const hands = [{ start: 20, end: 24 }]
  const framings = framingsOf(film(1), FULL)
  for (let seed = 1; seed < 40; seed += 1) for (const lively of [0.3, 1, 1.8]) {
    const shots = draftShots(phrases as never, { seconds: 60, seed, lively, framings, wide: true, hands })
    assert.ok(shots.length > 2 && shots.length < 14, `${shots.length}`)
    near(shots[0].start, 0, 0.001)
    near(shots.at(-1)!.start + shots.at(-1)!.duration, 60, 0.001)
    for (const [index, { start, duration, kind, move }] of shots.entries()) {
      assert.ok(duration >= 2.4 && (kind !== 'whole' || !move))
      if (index > 0) {
        near(start, shots[index - 1].start + shots[index - 1].duration, 0.001)
        assert.notEqual(kind, shots[index - 1].kind)
        assert.ok(phrases.some(phrase => Math.abs(phrase.start - 0.15 - start) < 0.001))
      }
      if (start < 23.7 && start + duration > 20.3) assert.ok(kind === 'waist' || kind === 'whole', kind)
    }
    assert.deepEqual(draftShots(phrases as never, { seconds: 60, seed, lively, framings, wide: true, hands }), shots)
  }
  assert.deepEqual(draftShots(phrases as never, { seconds: 60, seed: 1, lively: 1, framings: { whole: 1 }, wide: true, hands }), [])
})

test('shots made again leave those that were placed by hand, and fill what is between', () => {
  const there = made([shot(6, 3, 'close')])
  const fresh = [0, 5, 10, 15].map(start => ({ row: 'camera', kind: start % 10 ? 'bust' : 'whole', start, duration: 5 }) as const)
  const among = shotsAmong(fresh, there, 0, 20)
  const all = [...among, there.segments[0]].sort((a, b) => a.start - b.start)
  near(all[0].start, 0, 0.001)
  for (const [index, { start, duration }] of all.entries()) {
    assert.ok(duration >= 1, `${start} ${duration}`)
    near(start + duration, all[index + 1]?.start ?? 20, 0.001)
  }
})

test('another shot from here on ends the one that is there, and next to one drawn longer the next gives way', () => {
  const of = made([shot(0, 8, 'whole'), shot(8, 8, 'close')])
  const split = made(shotHere(of, 'bust', 3), of).segments.toSorted((a, b) => a.start - b.start)
  assert.deepEqual(split.map(({ kind, start, duration }) => [kind, start, duration]), [['whole', 0, 3], ['bust', 3, 5], ['close', 8, 8]])
  // At its beginning it is that one that changes.
  assert.deepEqual(made(shotHere(of, 'bust', 8), of).segments.map(({ kind }) => kind), ['whole', 'bust'])
  assert.deepEqual(made(shotHere(film(), 'bust', 3)).segments.map(({ start, duration }) => [start, duration]), [[3, 17]])
  const [first, second] = of.segments
  const apply = (now: typeof first | null, was = first) => made([now ? { do: 'change', id: was.id, set: { start: now.start, duration: now.duration } } : { do: 'remove', id: was.id }, ...(now ? roomFor(of, now) : []), ...besideShot(of, was, now)], of).segments.map(({ start, duration }) => [start, duration])
  assert.deepEqual(apply({ ...first, duration: 6 }), [[0, 6], [6, 10]])
  assert.deepEqual(apply({ ...first, duration: 10 }), [[0, 10], [10, 6]])
  assert.deepEqual(apply({ ...second, start: 10, duration: 6 }, second), [[0, 10], [10, 6]])
  assert.deepEqual(apply(null), [[0, 16]])
  assert.deepEqual(apply(null, second), [[0, 16]])
})

test('what may be wrong with a shot is told of', () => {
  const told = (steps: Step[], from = film(1)) => shotsWrong(made(steps, from), 0, 20, HALF).map(({ what }) => what)
  assert.deepEqual(told([shot(0, 5, 'whole'), shot(5, 5, 'close')]), [])
  assert.deepEqual(told([shot(0, 5, 'bust'), shot(5, 5, 'bust', { zoom: 1.1 })]), ['cut_alike'])
  assert.deepEqual(told([shot(0, 5, 'bust'), shot(5, 5, 'bust', { zoom: 1.1, fadeIn: 0.8 })]), [])
  assert.deepEqual(told([shot(0, 0.8, 'close')]), ['shot_short'])
  assert.deepEqual(told([shot(0, 5, 'close', { zoom: 3 })]), ['shot_soft'])
  assert.ok(told([shot(0, 5, 'close', { x: 2, zoom: 1.5 })]).includes('face_out'))
  const hand = { do: 'add', segment: { row: 'her', part: 'gesture', kind: 'wave', side: 'R', start: 1, duration: 3 } } as Step
  assert.deepEqual([told([shot(0, 5, 'close'), hand]), told([shot(0, 5, 'whole'), hand])], [['hand_near'], []])
  assert.ok(enlarged(film(1), made([shot(0, 5, 'close')]).segments[0], HALF) < 1.6 && faceIn(film(), HALF) !== null)
})
