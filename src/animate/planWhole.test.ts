// Whatever is planned, whatever the user does meanwhile and whichever parts go in: the parts that do are as planned, the
// others as the film was, and nothing the user changed since is lost unless they ask for it.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Asked, Step } from './commands.ts'
import type { Film, Segment } from './document.ts'
import { done } from './commands.ts'
import { endOf, idsOf, laneOf, newFilm, newId, readFilm } from './document.ts'
import { partsNow, planned, replanned, takenIn } from './plan.ts'
import { lies } from './sides.ts'

const said = { title: 't', parts: [0, 8, 16].map((from, index) => ({ id: `p${index + 1}`, from, to: from + 8, picture: 'x' })) }
const empty = { ...newFilm('f', ''), seconds: 24, scenes: { x1: { name: 'a', code: 'export function draw() {}' } } } as Film
const ROUNDS = 1000

function chance(seed: number) {
  let now = seed
  const next = () => {
    now = (Math.imul(now, 1103515245) + 12345) >>> 0
    return ((now >>> 8) % 100000) / 100000
  }
  const pick = <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)]
  const time = (from: number, to: number) => Math.round((from + next() * (to - from)) * 100) / 100
  const made = (): Asked => {
    const row = pick(['camera', 'backdrop', 'front', 'her', 'face'] as const)
    const start = time(0, 20)
    const duration = time(0.5, 24 - start)
    if (row === 'camera') return { row, kind: pick(['bust', 'close', 'waist']), start, duration }
    if (row === 'her') return { row, part: 'head', kind: 'nod', start, duration: 1, amount: time(0.1, 1) }
    if (row === 'face') return { row: 'her', part: 'face', kind: pick(['smile', 'sad']), start, duration }
    return { row, kind: 'code', scene: 'x1', start, duration, opacity: time(0.1, 1), layer: pick([0, 0, 1]) }
  }
  /** Some steps one may do to `film`, with ids as they are given. */
  const steps = (film: Film): Step[] => {
    const used = idsOf(film)
    let now = film
    return Array.from({ length: 1 + Math.floor(next() * 4) }, () => {
      const one = now.segments.length > 0 && next() > 0.4 ? pick(now.segments) : null
      const way = next()
      const short = one?.kind === 'nod'
      const id = newId({ segments: [] }, used)
      used.add(id)
      const step: Step = !one ? { do: 'add', segment: { ...made(), id } } : way < 0.33 ? { do: 'remove', id: one.id } : way < 0.66 ? { do: 'change', id: one.id, set: { amount: time(0.1, 1) } } : { do: 'change', id: one.id, set: { start: time(0, 18), duration: short ? 1 : time(0.5, 6) } }
      now = done(now, [step], 'agent')
      return step
    })
  }
  return { next, made, steps }
}

const worked = (film: Film, steps: readonly Step[]) => done(film, [{ do: 'plan', plan: replanned(film, done(planned(film), steps, 'agent'), film.plan ?? said) }], 'agent')
/** What one looks like, wherever it begins and whatever it is called. */
const plain = ({ row, part, kind, scene, opacity, layer = 0, amount }: Segment) => [row, part, kind, scene, opacity, layer, amount].join(' ')
/** All there is on a row at a time, the lowest first. */
const there = (film: Film, row: string, time: number) => film.segments.filter(segment => (segment.part ?? segment.row) === row && segment.start <= time && endOf(segment) > time).sort((a, b) => (row === 'camera' ? a.start - b.start : lies(film, a, b))).map(plain)
const filmed = (made: () => Asked) => {
  let film = empty
  for (let count = 0; count < 4; count += 1) film = done(film, [{ do: 'add', segment: made() }], 'hand')
  return film
}

test('the parts that go in are as planned and the others as they were, one over the other as before', () => {
  for (let round = 1; round <= ROUNDS; round += 1) {
    const { next, made, steps } = chance(round)
    let film = filmed(made)
    for (let count = 0; count < 1 + round % 3; count += 1) film = worked(film, steps(planned(film)))
    if (round % 4 === 0) film = readFilm(JSON.parse(JSON.stringify(film)))!.film
    assert.deepEqual(partsNow(film).map(({ changed }) => changed), [false, false, false], `${round}: nobody changed it`)
    const only = said.parts.map(({ id }) => id).filter(() => next() < 0.5)
    const out = done(film, takenIn(film, { only }), 'hand')
    assert.equal(new Set(out.segments.map(({ id }) => id)).size, out.segments.length)
    for (let time = 0.053; time < 24; time += 0.35) {
      const of = only.includes(`p${Math.floor(time / 8) + 1}`) ? planned(film) : film
      const near = Math.min(time % 8, 8 - time % 8)
      for (const row of ['camera', 'backdrop', 'front', 'head', 'face']) {
        // A move, and what goes over a cut, is of the part it is most in.
        if (near < (['camera', 'backdrop'].includes(row) ? 0.05 : 1)) continue
        assert.deepEqual(there(out, row, time), there(of, row, time), `${round}: ${row} at ${time}, with ${only.join(' ') || 'none'}`)
      }
    }
  }
})

test('what the user changed since is there still when the plan is taken as it stands, whatever the AI does after', () => {
  for (let round = 1; round <= ROUNDS; round += 1) {
    const { made, steps } = chance(round * 7919)
    const planned_ = worked(filmed(made), steps(filmed(made)))
    if (!planned_.plan) continue
    const before = new Map(planned_.segments.map(segment => [segment.id, segment]))
    let film = done(planned_, steps(planned_), 'hand')
    const mine = film.segments.filter(segment => before.get(segment.id) !== segment)
    const taken = [...before.keys()].filter(id => !film.segments.some(segment => segment.id === id))
    // The AI goes on with something else.
    if (round % 2 === 0) film = worked(film, [{ do: 'add', segment: { ...made(), id: newId(film) } }])
    const out = done(film, takenIn(film), 'hand')
    for (const segment of mine) {
      for (const share of [0.1, 0.5, 0.9]) {
        const time = segment.start + share * segment.duration
        // A short move may begin with the part it is most in.
        if (segment.duration <= 2 && Math.min(time % 8, 8 - time % 8) < 1) continue
        assert.ok(out.segments.some(each => laneOf(each) === laneOf(segment) && plain(each) === plain(segment) && each.start <= time && endOf(each) >= time), `${round}: ${segment.id} ${plain(segment)} at ${time}`)
      }
    }
    for (const id of taken) assert.ok(!out.segments.some(segment => segment.id === id && segment.start === before.get(id)!.start && plain(segment) === plain(before.get(id)!)), `${round}: ${id} is back`)
  }
})
