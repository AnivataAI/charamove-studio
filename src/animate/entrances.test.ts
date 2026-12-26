import type { Drawn } from './camera.ts'
import type { Asked, Step } from './commands.ts'
import type { Film, Segment, Way } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { placeOf, viewAt } from './camera.ts'
import { filmOf, seenOf } from './cast.ts'
import { changedFrom } from './changes.ts'
import { jumps } from './checking.ts'
import { done, Refused } from './commands.ts'
import { newFilm, readFilm, WAYS } from './document.ts'
import { carried, onWay, PASSAGES, passageOf, passing, swung } from './entrances.ts'
import { momentOf } from './sample.ts'

const figure = (name: string) => ({ key: `k-${name}`, package: name.repeat(64).slice(0, 64), name })
const film: Film = { ...newFilm('f', 'f'), seconds: 20, figure: figure('a'), stand: { x: 0.5, y: 1, size: 0.9 } }
const made = (steps: readonly Step[], from = film): Film => done(from, steps, 'hand')
const show = (more: Partial<Asked> = {}): Step => ({ do: 'add', segment: { row: 'show', kind: 'on', start: 2, duration: 6, ...more } })
const her: Drawn = { size: { width: 600, height: 900 }, face: null, fills: { x: 0.2, y: 0.05, width: 0.6, height: 0.9 } }
const whole = { x: 0, y: 0, width: film.frame.width, height: film.frame.height }
const near = { x: 700, y: 100, width: 640, height: 360 }
/** What she takes up of the frame at `time`. */
function at(of: Film, time: number, view = whole) {
  const place = placeOf(of, her.size)
  const { x, y, width, height } = carried(of, her, place, time, view)(place)
  const fills = her.fills!
  return { left: x + fills.x * width, right: x + (fills.x + fills.width) * width, top: y + fills.y * height, foot: y + (fills.y + fills.height) * height, high: height }
}

test('one comes from beyond the edge of what is seen to where they stand, and goes beyond it', () => {
  const place = placeOf(film, her.size)
  for (const view of [whole, near]) {
    const beyond: Record<Exclude<Way, 'pop'>, (seen: ReturnType<typeof at>) => boolean> = {
      left: ({ right }) => right <= view.x, right: ({ left }) => left >= view.x + view.width,
      above: ({ foot }) => foot <= view.y, below: ({ top }) => top >= view.y + view.height,
    }
    for (const way of ['left', 'right', 'above', 'below'] as const) {
      const of = made([show({ enter: way, leave: way })])
      assert.ok(beyond[way](at(of, 2, view)) && beyond[way](at(of, 7.9999, view)), `${way} begins and ends out of sight`)
      assert.equal(seenOf(of, undefined, 2.001), 1)
      for (const time of [2 + of.segments[0].fadeIn!, 5, 8 - of.segments[0].fadeOut!]) assert.ok(Math.abs(at(of, time, view).top - (place.y + 0.05 * place.height)) < 0.01 && Math.abs(at(of, time, view).left - (place.x + 0.2 * place.width)) < 0.01, `${way} stands in between`)
    }
  }
})

test('one grows from their foot, a little past what they are', () => {
  const of = made([show({ enter: 'pop', leave: 'pop' })])
  const { fadeIn, fadeOut } = of.segments[0]
  const highs = Array.from({ length: 41 }, (_, index) => at(of, 2 + fadeIn! * index / 40).high)
  const stands = placeOf(film, her.size).height
  assert.ok(highs[0] < stands * 0.6 && Math.max(...highs) > stands * 1.02 && Math.max(...highs) < stands * 1.1 && Math.abs(highs[40] - stands) < 0.01)
  assert.deepEqual([seenOf(of, undefined, 2), seenOf(of, undefined, 2 + fadeIn! / 2), seenOf(of, undefined, 8 - fadeOut! / 2)], [0, 1, 1])
})

test('where nothing is said of it they fade as before, and stand still meanwhile', () => {
  const of = made([show({ fadeIn: 1, fadeOut: 2 })])
  assert.deepEqual([2, 2.5, 3, 7].map(time => seenOf(of, undefined, time)), [0, 0.5, 1, 0.5])
  assert.deepEqual([at(of, 2.5), swung(of, 2.5)], [at(film, 2.5), null])
  assert.ok(of.version < made([show({ enter: 'left' })]).version)
})

test('how one comes takes as long as is usual, or as is said; for no time it is at once', () => {
  const [plain, said, none] = [{ enter: 'left' as const }, { enter: 'left' as const, fadeIn: 2 }, { enter: 'left' as const, fadeIn: 0 }].map(more => made([show(more)]).segments[0])
  assert.deepEqual([plain.fadeIn, said.fadeIn, none.enter, passageOf(none, false)], [0.7, 2, undefined, 'cut'])
  for (const way of PASSAGES) for (const out of [false, true]) assert.equal(passageOf(made([show(passing(way, out))]).segments[0], out), way)
  assert.throws(() => made([{ do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 0, duration: 1, enter: 'left' } }]), Refused)
  assert.throws(() => made([show({ enter: 'round' as Way })]), Refused)
  const [again] = [readFilm(JSON.parse(JSON.stringify(made([show({ enter: 'left', leave: 'pop' })]))))!.film]
  assert.deepEqual([again.segments[0].enter, again.segments[0].leave], ['left', 'pop'])
})

test('both fit in a short time, and one who is split comes once and goes once', () => {
  const of = made([show({ duration: 0.5, enter: 'left', leave: 'right' })])
  assert.ok(at(of, 2).right < 0 && at(of, 2.4999).left > film.frame.width)
  const [first, second] = made([{ do: 'split', id: made([show({ enter: 'left', leave: 'right' })]).segments[0].id, at: 5 }], made([show({ enter: 'left', leave: 'right' })])).segments
  assert.deepEqual([first, second].map((each: Segment) => [passageOf(each, false), passageOf(each, true)]), [['left', 'cut'], ['cut', 'right']])
})

test('they move with it as people move, and are as else when they stand', () => {
  for (const way of WAYS) {
    for (const long of [undefined, 0.5, 2]) {
      const of = made([show({ enter: way, leave: way, fadeIn: long, fadeOut: long })])
      const still = made([show()])
      const moved = (time: number) => {
        const [a, b] = [of, still].map(film => momentOf(film, time).driver as Record<string, number>)
        return (names: readonly string[]) => names.map(name => a[name] - b[name])
      }
      let [head, body] = [0, 0]
      for (let step = 0; step < 600; step += 1) {
        const [from, to] = [moved(1 + step / 60), moved(1 + (step + 1) / 60)]
        const fast = (names: readonly string[]) => Math.hypot(...to(names).map((value, index) => value - from(names)[index])) * 60
        head = Math.max(head, fast(['headYaw', 'headPitch', 'headRoll']))
        body = Math.max(body, fast(['bodyLean', 'bodyPitch', 'bodyLift']))
      }
      // As fast as checking.ts lets pass.
      assert.ok(head > 0.1 && head < 7 && body > 0.1 && body < 5, `${way} in ${long} s: head ${head}, body ${body}`)
      assert.ok(moved(5.2)(['headYaw', 'headPitch', 'headRoll', 'bodyLean', 'bodyLift']).every(value => Math.abs(value) < 1e-9), `${way} stands`)
    }
  }
  const from = (way: Way) => swung(made([show({ enter: way })]), 2.1)!
  assert.ok(from('left').headYaw! > 0.2 && from('right').headYaw! < -0.2 && from('left').bodyLean! < 0)
})

test('of several only the one who comes is moved, and drawn anew', () => {
  const two = made([{ do: 'join', figure: figure('b'), stand: { x: 0.7, y: 1, size: 0.9 } }])
  const before = made([show({ who: 'c2' })], two)
  const after = made([{ do: 'change', id: before.segments[0].id, set: passing('left', false) }], before)
  assert.deepEqual([undefined, 'c2'].map(who => [swung(filmOf(after, who), 2.1) !== null, changedFrom(filmOf(before, who), filmOf(after, who))]), [[false, Infinity], [true, 1.4]])
  assert.deepEqual([onWay(after.segments[0], 2.35), onWay(after.segments[0], 5)], [{ way: 'left', out: false, at: (2.35 - 2) / 0.7 }, null])
})

test('a film made longer keeps who was there to its end, but not where they come again', () => {
  const ends = (more: readonly Step[]) => made([{ do: 'film', set: { seconds: 24 } }, ...more], made([show({ start: 14 })])).segments.map(({ start, duration }) => start + duration)
  assert.deepEqual([ends([]), ends([show({ start: 20, duration: 4 })])], [[24], [20, 24]])
})

/** How the body and head go in `film`, looked at `each` seconds. */
const stood = (film: Film, each = 1 / 30) => Array.from({ length: Math.round(film.seconds / each) }, (_, index) => ({ time: index * each, driver: momentOf(film, index * each).driver as unknown as Record<string, unknown> }))

test('split, they come and go as before: once, and without a start', () => {
  const of = made([show({ enter: 'left', leave: 'right' })])
  for (const at of [2.75, 2.9, 4, 7.3]) {
    const two = made([{ do: 'split', id: of.segments[0].id, at }], of)
    assert.equal(two.segments.length, 2)
    for (let time = 0; time < 10; time += 0.05) assert.deepEqual(swung(two, time), swung(of, time), `split at ${at}, at ${time}`)
  }
})

test('where nobody sees them they go from how they went to how they will come', () => {
  for (const gap of [0, 0.02, 0.2, 3]) {
    const of = made([show({ enter: 'left', leave: 'left' }), show({ start: 8 + gap, enter: 'right', leave: 'pop' })])
    assert.deepEqual(jumps(of, stood(of)), [], `${gap} s between`)
    assert.deepEqual(swung(of, 19.9), null)
  }
  // What she does by herself is still told of.
  const jump = done(made([show({ enter: 'left' })]), [{ do: 'add', segment: { row: 'her', part: 'head', kind: 'turn-left', start: 5, duration: 1, fadeIn: 0.02, fadeOut: 0.5, amount: 1 } }], 'hand')
  assert.equal(jumps(jump, stood(jump)).length, 1)
})

test('a near shot does not go after how they come and go', () => {
  const near = { ...her, face: { x: 200, y: 100, width: 200, height: 200 }, leans: { bodyLean: [{ x: -900, y: 0 }, { x: 900, y: 0 }] } } as unknown as Drawn
  const shot: Step = { do: 'add', segment: { row: 'camera', kind: 'close', start: 0, duration: 20 } }
  const [plain, comes] = [made([show(), shot]), made([show({ enter: 'left', leave: 'left' }), shot])]
  for (const time of [1, 2.2, 5, 7.8, 15]) assert.deepEqual(viewAt(comes, time, near), viewAt(plain, time, near))
})

test('since when they move otherwise is never told too late', () => {
  const ways = ['left', 'above', 'pop', undefined] as const
  let seed = 7
  const some = (most: number) => (seed = (seed * 48271) % 2147483647) / 2147483647 * most
  for (let round = 0; round < 60; round += 1) {
    const visits = Array.from({ length: 3 }, (_, index) => show({ start: Math.round((index * 6 + some(2)) * 10) / 10, duration: Math.round((1 + some(3)) * 10) / 10, enter: ways[Math.floor(some(4))], leave: ways[Math.floor(some(4))] }))
    const all = made(visits)
    const { id } = all.segments[Math.floor(some(3))]
    const less = made([round % 2 ? { do: 'remove', id } : { do: 'change', id, set: { duration: 5.5 + some(0.3) } }], all)
    const from = Math.min(changedFrom(all, less), changedFrom(less, all))
    for (let time = 0; time < from; time += 0.05) assert.deepEqual(momentOf(less, time).driver, momentOf(all, time).driver, `round ${round}, at ${time}, told since ${from}`)
  }
})

test('who was there to the end of a film goes at its end when it is made shorter', () => {
  const of = made([show({ duration: 18, leave: 'left' })])
  const [visit] = made([{ do: 'film', set: { seconds: 6 } }], of).segments
  assert.deepEqual([visit.duration, visit.leave], [4, 'left'])
  assert.equal(made([{ do: 'film', set: { seconds: 2 } }], of).segments[0].duration, 18)
})
