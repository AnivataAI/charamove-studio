import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aimedBy, aimOf, type Box, calmed, enlarged, faceIn, framingsOf, highAt, nearestFor, nearestIn, pullOf, viewAt, zoomedOn } from './camera.ts'
import { faceSeen, shotsWrong } from './checking.ts'
import { done, Refused, type Step } from './commands.ts'
import { type Film, newFilm, readFilm } from './document.ts'
import { around, draftShots, shotHere, shotsAmong } from './shots.ts'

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
    for (const [kind, zoom] of [['whole', 1], ['whole', 2], ['bust', 1], ['close', 1]] as const) {
      const aside = made([shot(0, 4, kind, { move, amount: 1, zoom })])
      const [a, b] = [viewAt(aside, 0, HALF), viewAt(aside, 3.999, HALF)]
      // It begins as it is aimed, and what was in the middle goes so far across what is seen.
      const aimed = aimOf(aside, HALF, aside.segments[0])
      for (const name of ['x', 'y', 'width', 'height'] as const) near(a[name], aimed[name], 0.001)
      const by = move === 'left' || move === 'right' ? (b.x + b.width / 2 - a.x - a.width / 2) / b.width : (b.y + b.height / 2 - a.y - a.height / 2) / b.height
      near(by, move === 'left' || move === 'up' ? -0.4 : 0.4, 0.01)
      let last = a
      for (let time = 0; time < 4; time += 1 / 30) {
        const view = viewAt(aside, time, HALF)
        assert.ok(view.x >= -0.001 && view.y >= -0.001 && view.x + view.width <= 1920.001 && view.y + view.height <= 1080.001)
        assert.ok(Math.abs(view.x - last.x) < 0.02 * 1920 && Math.abs(view.y - last.y) < 0.02 * 1080 && view.width <= last.width + 0.001 && view.width > 0.98 * last.width, `${kind} ${move} ${time}`)
        last = view
      }
      near(nearestIn(aside, 1, HALF), 1920 / b.width, 0.01)
    }
  }
})

/** Where the place `on` in what is seen lies in the picture. */
const placeAt = (view: Box, on: { x: number, y: number }) => ({ x: view.x + on.x * view.width, y: view.y + on.y * view.height })

test('scrolled on, a shot is nearer about the pointer, and never past the picture\'s sides', () => {
  for (const move of [undefined, 'in', 'out', 'left', 'up'] as const) for (const time of [0, 2, 4.9]) {
    const of = made([shot(0, 5, 'close', { move, amount: 0.5 })])
    const held = of.segments[0]
    const on = { x: 0.4, y: 0.6 }
    const view = viewAt(of, time, HALF)
    const to = 1920 / aimOf(of, HALF, held).width * 1.2
    const nearer = made([{ do: 'change', id: held.id, set: zoomedOn(of, HALF, held, to, on, view) }], of)
    near(1920 / aimOf(nearer, HALF, nearer.segments[0]).width, to, 0.01)
    const [a, b] = [placeAt(view, on), placeAt(viewAt(nearer, time, HALF), on)]
    near(a.x, b.x, 4)
    near(a.y, b.y, 4)
  }
  const of = made([shot(0, 5, 'whole')])
  const corner = { ...of.segments[0], ...zoomedOn(of, HALF, of.segments[0], 2, { x: 0, y: 0 }, viewAt(of, 1, HALF)) }
  near(aimOf(of, HALF, corner).x, 0)
  near(aimOf(of, HALF, corner).y, 0)
  assert.ok(nearestFor(of, HALF, of.segments[0]) > 1.6 && nearestFor(of, HALF, { kind: 'close', zoom: 8 }) === 8)
})

test('dragged while it goes aside, what is seen goes with the pointer, also where it comes nearer at the side', () => {
  for (const move of ['left', 'right', 'up', 'in', 'out'] as const) for (const [zoom, time] of [[1.1, 3], [1.3, 4.9], [2.5, 4.9]]) {
    const of = made([shot(0, 5, 'whole', { move, amount: 1, zoom, ease: 'even' })])
    const held = of.segments[0]
    const view = viewAt(of, time, HALF)
    const pull = pullOf(of, HALF, held, view)
    // Away from the sides, for them not to stop it.
    const [x, y] = move === 'left' ? [0.01, 0] : move === 'right' ? [-0.01, 0] : move === 'up' ? [0, 0.01] : [0, 0]
    const set = aimedBy(of, HALF, held, { x: x * pull.x, y: y * pull.y })
    const after = viewAt(made([{ do: 'change', id: held.id, set }], of), time, HALF)
    near((after.x + after.width / 2 - view.x - view.width / 2) / view.width, x, 0.0025)
    near((after.y + after.height / 2 - view.y - view.height / 2) / view.height, y, 0.0025)
  }
})

test('a sway to the beat is less in a near shot, so that she does not go across it; as it is in the whole', () => {
  const her = { ...FULL, leans: { bodyLean: [{ x: -550, y: 60 }, { x: 550, y: 60 }] as const } }
  const sway = (start: number) => ({ row: 'her', part: 'body', kind: 'sway', start, duration: 3, repeat: 2, amount: 0.4 } as const)
  const shots = [{ row: 'camera', kind: 'whole', start: 0, duration: 6 }, { row: 'camera', kind: 'close', start: 6, duration: 6 }] as const
  const [far, coming, close, lean] = calmed([sway(1), sway(3.3), sway(6), { ...sway(6), kind: 'lean-left' }], film(1), her, shots)
  // The one that has but its end in the near shot stays.
  assert.deepEqual([far.amount, coming.amount, lean.amount], [0.4, 0.4, 0.4])
  const across = close.amount! * 1100 * 1080 / 4067 * framingsOf(film(1), her).close! / 1920
  assert.ok(across > 0.06 && across <= 0.08, `${across}`)
  const [loud, quiet] = calmed([sway(6), { ...sway(9), amount: 0.2 }], film(1), her, shots)
  near(loud.amount! / quiet.amount!, 2, 0.05)
  // One of whom it is not known how far she goes sways as asked.
  assert.equal(calmed([sway(6)], film(1), FULL, shots)[0].amount, 0.4)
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
  assert.deepEqual([none.noShots, made([shot(1, 2, 'bust')], none).noShots], [true, false])
  assert.equal(readFilm(JSON.parse(JSON.stringify(none)))!.film.noShots, true)
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(with_)))!.film.segments, with_.segments)
  // One drafted before there were shots does not get them unasked; one with a mouth alone is still to be drafted.
  const nod = { do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 1, duration: 1 } } as Step
  const old = done(plain, [nod], 'auto')
  assert.deepEqual([readFilm(JSON.parse(JSON.stringify(old)))!.film.noShots, readFilm(JSON.parse(JSON.stringify(plain)))!.film.noShots], [true, undefined])
  const mouth = done(plain, [{ do: 'add', segment: { row: 'mouth', kind: 'a', start: 1, duration: 0.2 } }], 'auto')
  assert.equal(readFilm(JSON.parse(JSON.stringify(mouth)))!.film.noShots, undefined)
  assert.equal(readFilm(JSON.parse(JSON.stringify({ ...old, noShots: false })))!.film.noShots, false)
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
  const apply = (now: typeof first | null, was = first) => made([now ? { do: 'change', id: was.id, set: { start: now.start, duration: now.duration } } : { do: 'remove', id: was.id }, ...around(of, was, now)], of).segments.map(({ start, duration }) => [start, duration])
  assert.deepEqual(apply({ ...first, duration: 6 }), [[0, 6], [6, 10]])
  assert.deepEqual(apply({ ...first, duration: 10 }), [[0, 10], [10, 6]])
  assert.deepEqual(apply({ ...second, start: 10, duration: 6 }, second), [[0, 10], [10, 6]])
  assert.deepEqual(apply(null), [[0, 16]])
  assert.deepEqual(apply(null, second), [[0, 16]])
  // The one beside it stays whose it was, and goes with another draft.
  const auto = done(film(), [shot(0, 8, 'whole'), shot(8, 8, 'close')], 'auto')
  const now = { ...auto.segments[0], duration: 6 }
  const after = done(auto, [{ do: 'change', id: now.id, set: { duration: 6 } }, ...around(auto, auto.segments[0], now)], 'hand')
  assert.deepEqual(after.segments.map(({ source, locked, start }) => [source, locked, start]), [['hand', true, 0], ['auto', undefined, 6]])
  assert.deepEqual(shotHere(of, 'close', 10), [])
})

test('wherever a shot is moved to, there is one where there was one, and never two', () => {
  const chance = (() => { let seed = 7; return () => (seed = seed * 16807 % 2147483647) / 2147483647 })()
  for (let round = 0; round < 3000; round += 1) {
    const of = made([shot(0, 8, 'bust'), shot(8, 8, 'close'), shot(16, 4, 'bust')], film())
    const was = of.segments[Math.floor(chance() * 3)]
    // Moved whole, a little or far.
    const start = Math.max(0, Math.min(20 - was.duration, Math.round((was.start + (chance() - 0.5) * (chance() < 0.5 ? 0.4 : 30)) * 1000) / 1000))
    const now = { ...was, start }
    const next = made([{ do: 'change', id: was.id, set: { start } }, ...around(of, was, now)], of)
    const all = next.segments.toSorted((a, b) => a.start - b.start)
    const own = all.find(({ id }) => id === was.id)!
    for (const [index, { start, duration }] of all.entries()) {
      const following = all[index + 1]
      if (following) near(start + duration, following.start, 0.0021)
    }
    // At the film's sides it is left empty only where that is seen to be so.
    for (const hole of [all[0].start, 20 - all.at(-1)!.start - all.at(-1)!.duration]) assert.ok(hole < 0.0021 || hole >= 1, `${was.start} to ${start}: ${hole}`)
    assert.ok(own.duration >= was.duration - 0.0021)
  }
})

test('the film\'s last moment, and those between two that meet, are seen by a shot', () => {
  const thirds = made([0, 1, 2].map(index => shot(index * 10 / 3, 10 / 3, index % 2 ? 'bust' : 'close')), { ...film(), seconds: 10 })
  for (let frame = 0; frame <= 300; frame += 1) assert.ok(zoomAt(thirds, frame / 30) > 1.1, `${frame}`)
  // Made longer, it goes on to the new end; one that ended before does not.
  const longer = made([{ do: 'film', set: { seconds: 14 } }], thirds)
  near(longer.segments[2].start + longer.segments[2].duration, 14, 0.002)
  assert.ok(zoomAt(longer, 13.9) > 1.1)
  // Nor over one that is there already.
  const both = made([shot(12, 3, 'bust'), { do: 'film', set: { seconds: 15 } }], thirds)
  assert.deepEqual(both.segments.map(({ start }) => start).length, 4)
  near(both.segments[2].start + both.segments[2].duration, 10, 0.002)
})

test('cut in two, a moving shot goes on where it was', () => {
  for (const move of ['in', 'out', 'left', 'right', 'up', 'down'] as const) for (const kind of ['whole', 'bust', 'close']) for (const ease of ['soft', 'even'] as const) for (const [zoom, amount, at] of [[1, 0.8, 4], [1, 0.3, 0.05], [2, 0.3, 9.9], [7, 1, 5]]) {
    const of = made([shot(0, 10, kind, { move, amount, ease, zoom: kind === 'whole' ? zoom : 1 })])
    const cut = made([{ do: 'split', id: of.segments[0].id, at, her: HALF }], of)
    for (const time of [0, at - 0.003, at, 9.999]) {
      const [a, b] = [viewAt(of, time, HALF), viewAt(cut, time, HALF)]
      for (const name of ['x', 'y', 'width'] as const) near(a[name], b[name], 6)
    }
    // Between, it is never far from where it would be: each half comes to rest by its own ease.
    for (let time = 0; time < 10; time += 0.1) {
      const [a, b] = [viewAt(of, time, HALF), viewAt(cut, time, HALF)]
      for (const name of ['x', 'y', 'width'] as const) assert.ok(Math.abs(a[name] - b[name]) < (ease === 'even' ? 0.02 : 0.08) * a.width, `${move} ${kind} ${ease} ${amount} ${at} ${time} ${name}: ${(a[name] - b[name]) / a.width}`)
    }
  }
})

test('a sideways move leaves a nearer whole as high as it was', () => {
  const plain = made([shot(0, 10, 'whole', { zoom: 2 })])
  near(viewAt(made([shot(0, 10, 'whole', { zoom: 2, move: 'left' })]), 5, HALF).y, viewAt(plain, 5, HALF).y, 1)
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
