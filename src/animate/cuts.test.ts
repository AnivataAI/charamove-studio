import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Film } from './document.ts'
import { done, Refused, type Step } from './commands.ts'
import { cutAfter, cutBy, cutsOf, seenStep, STEP, timeOf } from './cuts.ts'
import { newFilm, readFilm, versionFor } from './document.ts'
import { FigureRun } from './figureRun.ts'
import { startFor } from './runUp.ts'
import { blinksIn, facesAt, momentOf } from './sample.ts'

const plain: Film = { ...newFilm('f', ''), seconds: 20 }
const made = (steps: Step[], from = plain) => done(from, steps, 'hand')
const her = (part: string, kind: string, start: number, duration: number, more = {}): Step => ({ do: 'add', segment: { row: 'her', part, kind, start, duration, ...more } as never })
const at = (film: Film, time: number) => momentOf(film, time).driver as Record<string, number>

test('she is all there from the first moment of what is cut to, and it is gone from its end on', () => {
  const film = made([her('head', 'turn-left', 4, 2, { amount: 1, cut: 'both' }), her('gesture', 'wave', 4, 2, { side: 'R', cut: 'both' }), her('face', 'smile', 4, 2, { amount: 1, cut: 'both' })])
  assert.deepEqual(cutsOf(film), [4, 6])
  for (const [time, there] of [[3.9, 0], [3.999, 0], [4, 1], [5, 1], [5.99, 1], [6, 0], [6.2, 0]] as const) {
    const now = at(film, time)
    assert.ok(there ? now.headYaw < -0.8 : Math.abs(now.headYaw) < 0.2, `${time} ${now.headYaw}`)
    assert.equal(now.handWaveR, there, `${time}`)
    assert.equal(facesAt(film, time, () => 1).get('smile') ?? 0, there, `${time}`)
  }
  // Without, she eases, and the arm is lowered before its end.
  const eased = made([her('head', 'turn-left', 4, 2, { amount: 1 }), her('gesture', 'wave', 4, 2, { side: 'R' })])
  assert.ok(at(eased, 4).headYaw > -0.4)
  assert.equal(at(eased, 5.8).handWaveR, 0)
  assert.deepEqual(cutsOf(eased), [])
})

test('a hand that is up until a cut stays up for the one that is cut to', () => {
  const film = made([her('gesture', 'wave', 2, 2, { side: 'R' }), her('gesture', 'point', 4, 2, { side: 'R', cut: 'in' })])
  assert.deepEqual([at(film, 3.98).handWaveR, at(film, 4).handWaveR], [1, 0])
  // Not where there is nothing right before it.
  assert.equal(at(made([her('gesture', 'wave', 1, 2, { side: 'R' }), her('gesture', 'point', 4, 2, { side: 'R', cut: 'in' })]), 2.9).handWaveR, 0)
  const both = made([her('gesture', 'wave', 2, 2, { side: 'R', cut: 'out' }), her('gesture', 'point', 4, 2, { side: 'R', cut: 'in' })])
  assert.deepEqual([at(both, 3.98).handWaveR, at(both, 4).handWaveR, at(both, 4).handPointR], [1, 0, 1])
})

test('at each of her steps she is asked for what is on that side of a cut, however the two are rounded', () => {
  for (let start = 0.4; start < 9; start += 0.05) {
    const film = made([her('gesture', 'wave', start, 1.85, { side: 'R', cut: 'both' })])
    const [first, last] = cutsOf(film)
    for (const [cut, before, after] of [[first, 0, 1], [last, 1, 0]]) {
      const step = seenStep(film, cut)
      assert.deepEqual([at(film, timeOf(film, step - 1)).handWaveR, at(film, timeOf(film, step)).handWaveR], [before, after], `${start}`)
      assert.ok(Math.abs(timeOf(film, step) - step * STEP) < STEP)
    }
  }
})

test('one that ends where the next begins leaves nothing between them, nor is over it, though each was rounded', () => {
  for (const [start, long] of [[1 / 3, 4 / 3], [1 / 3, 1 / 3], [2 / 3, 1], [1.1, 7 / 30], [2 / 3, 2 / 3], [1 / 6, 1 / 6], [5 / 24, 1 / 3]]) for (const cut of ['both', undefined] as const) {
    const film = made([her('head', 'turn-left', start, long, { amount: 1, cut: 'both' }), her('gesture', 'wave', start, long, { side: 'R', cut: 'both' }), her('head', 'turn-right', start + long, 2, { amount: 1, cut }), her('gesture', 'point', start + long, 2, { side: 'R', cut })])
    const then = film.segments.find(({ kind }) => kind === 'point')!.start
    assert.deepEqual(cutsOf(film).slice(0, 2), [film.segments[0].start, then])
    for (let frame = Math.ceil(start * 60 + 0.01); frame < (start + long + 1) * 60; frame += 1) {
      const { headYaw, handWaveR, handPointR } = at(film, timeOf(film, seenStep(film, frame / 60)))
      const before = frame / 60 < then - 1e-6
      assert.deepEqual([handWaveR, handPointR], before ? [1, 0] : [0, 1], `${start} ${long} ${cut} ${frame}`)
      // One that is not cut to is come to as ever.
      if (before || cut) assert.ok(before ? headYaw < -0.8 : headYaw > 0.8, `${start} ${long} ${cut} ${frame}`)
    }
  }
})

test('a frame is of the side of a cut it is on, however her steps fall', () => {
  for (const start of [4, 4.002, 4.013, 4.035, 4.01666]) for (const fps of [24, 25, 30, 60]) {
    const film = made([her('head', 'up', start, 2, { cut: 'in' })])
    const first = cutBy(film, 1e6)!
    for (let frame = Math.floor(3.8 * fps); frame < 4.3 * fps; frame += 1) {
      const step = seenStep(film, frame / fps)
      assert.equal(step >= first, frame / fps >= cutsOf(film)[0] - 1e-6, `${start} ${fps} ${frame}`)
      assert.ok(Math.abs(step * STEP - frame / fps) < STEP * 1.01)
    }
    assert.equal(cutAfter(film, 1), cutsOf(film)[0])
    assert.equal(cutAfter(film, 9), Infinity)
    // Whatever was before it is not run up from.
    assert.equal(startFor(film, first + 5), first - 1)
    assert.ok(startFor(film, first - 1) < first - 100)
  }
})

test('she does not blink by herself where her eyes are to stay open, nor as she is cut to', () => {
  const blinks = (film: Film, from: number, to: number) => { let many = 0; for (let time = from; time < to; time += STEP) if (blinksIn(film, time, time + STEP)) many += 1; return many }
  for (let seed = 1; seed < 30; seed += 1) {
    const film = { ...plain, seed }
    const open = made([her('face', 'open', 3, 9)], film)
    assert.equal(blinks(open, 3, 12), 0)
    assert.ok(blinks(open, 12.3, 20) > 0)
    const cut = made([her('head', 'up', 8, 2, { cut: 'in' })], film)
    assert.equal(blinks(cut, 7.8, 8.55), 0)
    // One that is asked for there is one.
    assert.equal(blinks(made([her('face', 'blink', 6, 0.2)], open), 3, 12), 1)
  }
  // It goes along with a face.
  assert.ok(made([her('face', 'open', 3, 9), her('face', 'smile', 4, 3)]).segments.length === 2)
})

test('what cannot be cut to is not, and a change takes a cut away that is one no more', () => {
  for (const wrong of [her('head', 'nod', 1, 1, { cut: 'in' }), her('light', 'warm', 1, 1, { cut: 'in' }), her('head', 'up', 1, 1, { cut: 'out', then: 'hold' }), her('head', 'up', 1, 1, { cut: 'now' }), { do: 'add', segment: { row: 'camera', kind: 'bust', start: 0, duration: 2, cut: 'in' } } as never]) assert.throws(() => made([wrong]), Refused)
  const film = made([her('head', 'up', 1, 4, { cut: 'both' })])
  const [{ id }] = film.segments
  const change = (set: object) => made([{ do: 'change', id, set } as Step], film).segments[0]
  assert.equal(change({ then: 'hold' }).cut, 'in')
  assert.equal(change({ kind: 'nod' }).cut, undefined)
  assert.equal(change({ cut: undefined }).cut, undefined)
  assert.deepEqual(made([{ do: 'split', id, at: 3 }], film).segments.map(({ cut }) => cut), ['in', 'out'])
  assert.equal(versionFor(film.segments[0]), 17)
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(film)))!.film.segments, film.segments)
})

test('come to by playing or by going there, she has stood in what is cut to for as long', () => {
  // A player whose hair goes after her head slowly: what is left of before a cut is seen by it.
  class Player {
    asked = 0; hair = 0; now = 0; most = 0
    set({ headYaw = 0 }) { this.asked = headYaw }
    tick(seconds: number) { for (let left = Math.min(0.25, seconds); left > 1e-9; left -= STEP) { this.now += (this.asked - this.now) * 0.3; this.hair += (this.now - this.hair) * 0.12 } }
    setLight() {}
    light() { return {} }
    getPose() { return { driver: {} } }
    renderPose() { return true }
    blinkNow() {}
  }
  Object.assign(globalThis, { document: { createElement: () => ({}) } })
  const film = made([her('head', 'turn-left', 0.5, 3.5, { amount: 1 }), her('head', 'turn-right', 4, 4, { amount: 1, cut: 'in' })])
  const run = () => { const player = new Player(); const one = Reflect.construct(FigureRun, [{ anime25dPlayback: { pixelCanvas: { width: 100, height: 100 } } }, '', player]) as FigureRun; one.setFilm(film); return { player, one } }
  const played = run()
  for (let time = 3; time < 4 - 1e-9; time += STEP) assert.ok(played.one.go(time, Infinity))
  assert.ok(played.player.hair < -0.7)
  assert.ok(played.one.go(4, Infinity))
  const gone = run()
  assert.ok(gone.one.go(4, Infinity))
  const live = run()
  for (let time = 3; time < 4.3; time += 0.21) live.one.go(time, Infinity, true)
  assert.ok(live.one.go(4, Infinity))
  for (const { player } of [played, gone, live]) assert.ok(player.hair > 0.75, `${player.hair}`)
  assert.ok(Math.abs(played.player.hair - gone.player.hair) < 1e-3)
})
