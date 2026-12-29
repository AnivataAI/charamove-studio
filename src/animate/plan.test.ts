// A plan leaves the film as it is, knows what the user changed meanwhile, and goes in whole or by its parts.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Asked } from './commands.ts'
import type { Film, PlanPart, Segment } from './document.ts'
import { viewAt } from './camera.ts'
import { done } from './commands.ts'
import { newFilm, readFilm } from './document.ts'
import { FilmStore } from './filmStore.ts'
import { partsNow, planned, replanned, spansOf, takenIn, withPart } from './plan.ts'

const DRAWS = 'export function draw() {}'
const scene = (id: string, row: 'backdrop' | 'front', start: number, duration: number, of = 'x1') => ({ do: 'add', segment: { id, row, kind: 'code', scene: of, start, duration } as Asked }) as const
const shot = (id: string, start: number, duration: number, kind = 'bust') => ({ do: 'add', segment: { id, row: 'camera', kind, start, duration } as Asked }) as const
const nod = (id: string, start: number) => ({ do: 'add', segment: { id, row: 'her', part: 'head', kind: 'nod', start, duration: 1 } as Asked }) as const
const base = done({ ...newFilm('f', ''), seconds: 24, scenes: { x1: { name: 'a', code: DRAWS } } } as Film, [scene('old', 'backdrop', 0, 24), shot('s1', 0, 12), shot('s2', 12, 12), nod('n1', 2)], 'hand')
const part = (id: string, from: number, to: number, more: Partial<PlanPart> = {}): PlanPart => ({ id, from, to, picture: `picture of ${id}`, ...more })
const parts = [part('p1', 0, 8), part('p2', 8, 16), part('p3', 16, 24)]
const said = { title: 'night to day', parts }
/** `film` with a plan in which `steps` are done to it. */
const plan = (film: Film, steps: Parameters<typeof done>[1], of = film.plan ?? said) => done(film, [{ do: 'plan', plan: replanned(film, done(planned(film), steps, 'agent'), of) }], 'agent')
const seen = (film: Film, row = 'backdrop') => film.segments.filter(segment => segment.row === row).map(({ id, scene, kind, start, duration }) => `${id} ${scene ?? kind} ${start}+${duration}`).sort()
const without = ({ plan: _, version: __, ...film }: Film) => film
const steps = [{ do: 'scene', id: 'x2', scene: { name: 'b', code: `${DRAWS} // b` } }, scene('a', 'backdrop', 0, 16, 'x2'), scene('b', 'front', 8, 8, 'x2'), { do: 'change', id: 's2', set: { kind: 'close' } }, { do: 'remove', id: 'n1' }] as const
const one = plan(base, steps)

test('the film is as it was, and what it would be is known', () => {
  assert.deepEqual(without(one), without(base))
  assert.equal(one.version, 16)
  const next = planned(one)
  assert.deepEqual([seen(next), seen(next, 'front'), seen(next, 'camera'), seen(next, 'her')], [['a x2 0+16', 'old x1 0+24'], ['b x2 8+8'], ['s1 bust 0+12', 's2 close 12+12'], []])
  assert.equal(planned(one), next)
  assert.deepEqual([planned(base) === base, next.plan], [true, undefined])
  assert.deepEqual([one.plan!.put.map(({ id }) => id), one.plan!.gone, Object.keys(one.plan!.scenes!)], [['s2', 'a', 'b'], ['n1'], ['x2']])
  // Worked on again it is one plan, and goes back to nothing.
  const again = plan(one, [{ do: 'remove', id: 'b' }, { do: 'change', id: 's2', set: { kind: 'bust', locked: undefined } }])
  assert.deepEqual(again.plan!.put.map(({ id }) => id).includes('b'), false)
})

test('taken whole it is what was seen, in one step to undo', () => {
  const store = new FilmStore(one)
  store.perform(takenIn(store.film), { by: { source: 'hand' }, label: 'plan' })
  const strip = (film: Film) => film.segments.map(({ source: _, locked: __, ...segment }) => segment).sort((a, b) => (a.id < b.id ? -1 : 1))
  assert.deepEqual(strip(store.film), strip(planned(one)))
  assert.deepEqual([store.film.plan, Object.keys(store.film.scenes!)], [undefined, ['x1', 'x2']])
  store.undo()
  assert.equal(store.film, one)
})

test('of a part left out nothing goes in, and what goes on through it is cut there', () => {
  const left = done(one, withPart(one, 'p2', false), 'hand')
  assert.deepEqual(partsNow(left).map(({ on }) => on), [true, false, true])
  const film = done(left, takenIn(left), 'hand')
  assert.deepEqual(seen(film).map(each => each.replace(/^\S+ /, '')), ['x2 0+8', 'x1 0+24'])
  assert.deepEqual(seen(film, 'front'), [])
  // The shot from 12 on is as it was till 16, and another from there.
  assert.deepEqual(seen(film, 'camera').map(each => each.replace(/^\S+ /, '')).sort(), ['bust 0+12', 'bust 12+4', 'close 16+8'])
  assert.deepEqual(seen(film, 'her'), [])
  assert.deepEqual(partsNow(done(left, withPart(left, 'p2', true), 'hand')).map(({ on }) => on), [true, true, true])
  // Only one, by its name; the nod is the first part's.
  const last = done(one, takenIn(one, { only: ['p3'] }), 'hand')
  assert.deepEqual([seen(last), seen(last, 'her'), Object.keys(last.scenes!)], [['old x1 0+24'], ['n1 nod 2+1'], ['x1']])
})

test('a transition over the end of a part goes with the part it is most in, whole', () => {
  const film = plan(base, [scene('t', 'front', 7.7, 1)])
  assert.deepEqual([seen(done(film, takenIn(film, { only: ['p2'] }), 'hand'), 'front'), seen(done(film, takenIn(film, { only: ['p1'] }), 'hand'), 'front')], [['t x1 7.7+1'], []])
  // Right over it, it is of the one it goes over to.
  const middle = plan(base, [scene('t', 'front', 7.55, 0.9)])
  assert.deepEqual([['p2'], ['p1'], ['p2', 'p3']].map(only => seen(done(middle, takenIn(middle, { only }), 'hand'), 'front')), [['t x1 7.55+0.9'], [], ['t x1 7.55+0.9']])
})

test('what the user changed since is known by its part, and stays unless they ask', () => {
  const mine = done(one, [{ do: 'change', id: 's2', set: { kind: 'waist' } }], 'hand')
  assert.deepEqual(partsNow(mine).map(({ changed, on }) => [changed, on]), [[false, true], [true, false], [true, false]])
  const film = done(mine, takenIn(mine), 'hand')
  assert.deepEqual([seen(film, 'camera'), seen(film).length], [['s1 bust 0+12', 's2 waist 12+12'], 2])
  // Asked for, it goes in; changed once more after that, not.
  const asked = done(mine, [...withPart(mine, 'p2', true)], 'hand')
  assert.deepEqual(partsNow(asked).map(({ on }) => on), [true, true, false])
  assert.equal(partsNow(done(asked, [{ do: 'change', id: 's2', set: { kind: 'whole' } }], 'hand'))[1].on, false)
  // What is on rows the plan leaves alone is no matter, and is in both.
  const beside = done(one, [nod('n9', 18)], 'hand')
  assert.deepEqual([partsNow(beside).map(({ changed }) => changed), seen(planned(beside), 'her')], [[false, false, false], ['n9 nod 18+1']])
  // Another there, that was not there before.
  assert.deepEqual(partsNow(done(one, [scene('mine', 'front', 9, 2)], 'hand')).map(({ changed }) => changed), [false, true, false])
  // Worked on by the AI beside that, it is known still: what they changed goes only when just that is worked on.
  const again = plan(mine, [{ do: 'change', id: 'b', set: { duration: 7 } }])
  assert.deepEqual(partsNow(again).map(({ changed }) => changed), [false, true, true])
  assert.deepEqual(seen(done(again, takenIn(again), 'hand'), 'camera'), ['s1 bust 0+12', 's2 waist 12+12'])
  assert.deepEqual(partsNow(plan(again, [{ do: 'change', id: 's2', set: { kind: 'bust' } }])).map(({ changed }) => changed), [false, false, false])
  // Taken out by them it does not come back by itself either.
  const less = plan(done(one, [{ do: 'remove', id: 's2' }], 'hand'), [{ do: 'change', id: 'b', set: { duration: 7 } }])
  assert.deepEqual([partsNow(less).map(({ on }) => on), seen(done(less, takenIn(less), 'hand'), 'camera')], [[true, false, false], ['s1 bust 0+12']])
  // Asked for all the same, it goes in after the AI's next step too.
  const wanted = plan(done(mine, withPart(mine, 'p2', true), 'hand'), [{ do: 'change', id: 'b', set: { duration: 7 } }])
  assert.deepEqual(partsNow(wanted).map(({ on }) => on), [true, true, false])
})

test('the ids of a plan are not given to others meanwhile', () => {
  const film = plan(base, [{ do: 'add', segment: { row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 4 } }])
  const [{ id }] = film.plan!.put
  const mine = done(film, [{ do: 'add', segment: { row: 'front', kind: 'code', scene: 'x1', start: 9, duration: 4 } }], 'hand')
  assert.notEqual(mine.segments.at(-1)!.id, id)
  assert.equal(planned(mine).segments.length, base.segments.length + 2)
})

test('it is kept with the film, and what is no longer sound in it is left out', () => {
  const back = readFilm(JSON.parse(JSON.stringify(one)))!.film
  assert.deepEqual([back.plan, planned(back).segments], [JSON.parse(JSON.stringify(one.plan)), planned(one).segments])
  const short = readFilm({ ...JSON.parse(JSON.stringify(one)), seconds: 14 })!.film
  assert.deepEqual(spansOf(short.plan!, 14), [{ from: 0, to: 8 }, { from: 8, to: 14 }])
  assert.equal(readFilm({ ...JSON.parse(JSON.stringify(one)), plan: { title: '', parts: [] } })!.film.plan, undefined)
  for (const wrong of [{ parts: [] }, { title: ' ' }, { parts: [part('p1', 0, 8), part('p1', 8, 16)] }, { parts: [part('p1', 0, 8), part('p2', 7, 16)] }, { parts: [part('p1', 0, 30)] }, { parts: [part('p1', 0, 8, { at: 9 })] }, { parts: [part('x', 0, 8)] }]) assert.throws(() => done(one, [{ do: 'plan', plan: { ...one.plan!, ...wrong } }], 'agent'), JSON.stringify(wrong))
  const longer = plan(base, [scene('a', 'backdrop', 0, 16)], { ...said, parts: [part('p1', 2, 8), part('p2', 10, 16)] })
  assert.deepEqual(spansOf(longer.plan!, 24), [{ from: 0, to: 10 }, { from: 10, to: 24 }])
  assert.equal(done(longer, [{ do: 'plan', plan: null }], 'hand').plan, undefined)
  assert.equal(planned({ ...one, segments: [] as Segment[] }).segments.length, 3)
})

test('what the plan has not is not named again: what the user leaves out stays theirs', () => {
  const film = plan(plan(base, [{ do: 'remove', id: 'n1' }]), [{ do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 22, duration: 1 } }])
  assert.notEqual(film.plan!.put[0].id, 'n1')
  assert.deepEqual(seen(done(film, takenIn(film, { only: ['p3'] }), 'hand'), 'her').map(each => each.slice(each.indexOf(' '))), [' nod 2+1', ' nod 22+1'])
  assert.deepEqual(seen(done(film, takenIn(film, { only: ['p1'] }), 'hand'), 'her'), [])
  // Nor is one the user took out meanwhile.
  const less = done(film, [{ do: 'remove', id: 'n1' }, { do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 5, duration: 1 } }], 'hand')
  assert.deepEqual(seen(planned(less), 'her').map(each => each.slice(each.indexOf(' '))).sort(), [' nod 22+1', ' nod 5+1'])
})

test('what is cut is cut where a part that goes in meets one that does not, and nowhere else', () => {
  const faded = plan(base, [{ do: 'add', segment: { id: 'a', row: 'backdrop', kind: 'code', scene: 'x1', start: 0, duration: 24, fadeIn: 1, fadeOut: 1 } }])
  const film = done(faded, takenIn(faded, { only: ['p1', 'p2'] }), 'hand')
  assert.deepEqual(film.segments.filter(({ id }) => id === 'a').map(({ start, duration, fadeIn, fadeOut }) => [start, duration, fadeIn, fadeOut]), [[0, 16, 1, undefined]])
  // Nearly at the end of a part: it is not cut in a piece too short to be one.
  for (const start of [7.97, 8.03, 15.98]) {
    const near = plan(base, [{ do: 'change', id: 's2', set: { start: 16, duration: 8 } }, { do: 'add', segment: { id: 'c', row: 'camera', kind: 'close', start, duration: 16 - start + 4 } }])
    for (const only of [['p1'], ['p2'], ['p3'], ['p1', 'p3']]) assert.doesNotThrow(() => done(near, takenIn(near, { only }), 'hand'), `${start} ${only}`)
  }
})

test('taken in, each stays whose it is, and what is all taken out stays out', () => {
  const film = done(one, takenIn(one), 'hand')
  assert.deepEqual(film.segments.filter(({ id }) => ['a', 'b', 'old'].includes(id)).map(({ id, source }) => [id, source]), [['old', 'hand'], ['a', 'agent'], ['b', 'agent']])
  const none = plan(base, [{ do: 'remove', id: 's1' }, { do: 'remove', id: 's2' }])
  assert.equal(done(none, takenIn(none), 'hand').noShots, true)
})

test('a film made shorter has a plan as long as it is', () => {
  for (const [seconds, ends] of [[20, [8, 16, 20]], [14, [8, 14]], [8, [8]]] as const) {
    const film = done(one, [{ do: 'film', set: { seconds } }], 'hand')
    assert.deepEqual(partsNow(film).map(({ to }) => to), ends)
    assert.doesNotThrow(() => done(film, withPart(film, 'p1', false), 'hand'))
  }
})

test('read again it has all it was made of, and what is not sound of it breaks nothing', () => {
  const film = done(plan(base, [scene('c', 'front', 9, 4)]), [{ do: 'remove', id: 'old' }], 'hand')
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(film)))!.film.plan!.put.map(({ id }) => id), ['c'])
  const text = JSON.parse(JSON.stringify(one))
  for (const wrong of [{ rows: 5 }, { rows: ['front'], stood: 'x' }, { stood: { a: 1 } }, { take: 7 }]) {
    const back = readFilm({ ...text, plan: { ...text.plan, parts: text.plan.parts.map((part: object) => ({ ...part, ...wrong })) } })!.film
    assert.doesNotThrow(() => partsNow(back), JSON.stringify(wrong))
  }
})

test('captions that are as they were are the same ones, plan or not', () => {
  const film = plan(done(base, [{ do: 'add', segment: { row: 'caption', kind: 'line', text: 'la', start: 1, duration: 2 } }], 'hand'), steps)
  assert.equal(planned(film).captions, film.captions)
})

test('a shot that goes nearer goes on where it was when it is cut', () => {
  const her = { size: { width: 1133, height: 1511 }, face: { x: 367, y: 304, width: 433, height: 437 } }
  const film = plan(done(base, [{ do: 'remove', id: 's1' }, { do: 'remove', id: 's2' }], 'hand'), [{ do: 'add', segment: { id: 'c', row: 'camera', kind: 'bust', start: 0, duration: 24, move: 'in', amount: 0.5 } }])
  const [next, now] = [planned(film), done(film, takenIn(film, { only: ['p1', 'p3'], her }), 'hand')]
  assert.deepEqual(now.segments.filter(({ row }) => row === 'camera').map(({ start, duration }) => [start, duration]), [[0, 8], [16, 8]])
  for (const at of [7.999, 16.001, 23.999]) assert.ok(Math.abs(viewAt(next, at, her).width - viewAt(now, at, her).width) < 12, `${at}: ${viewAt(next, at, her).width} ${viewAt(now, at, her).width}`)
})

test('a shot that goes after one who walks still does in the part that goes in', () => {
  const her = { size: { width: 1000, height: 1000 }, face: { x: 400, y: 100, width: 200, height: 200 } }
  const figure = { key: 'k', package: 'p', name: 'n' }
  const film = plan({ ...bare, figure }, [{ do: 'add', segment: { id: 'v', row: 'show', kind: 'on', start: 0, duration: 24, keys: { x: [{ at: 0, value: 0.3 }, { at: 24, value: 0.7 }] } } }, { do: 'add', segment: { id: 'c', row: 'camera', kind: 'bust', start: 0, duration: 24 } }])
  const [next, now] = [planned(film), done(film, takenIn(film, { only: ['p2', 'p3'], her }), 'hand')]
  for (const at of [9, 12, 20]) assert.ok(Math.abs(viewAt(next, at, her).x - viewAt(now, at, her).x) < 3, `${at}: ${viewAt(next, at, her).x} ${viewAt(now, at, her).x}`)
})

const own = (film: Film, rest: Partial<Asked> & Pick<Asked, 'row'>) => done(film, [{ do: 'add', segment: { start: 0, duration: 24, ...rest } as Asked }], 'hand')
const all = (film: Film) => film.segments.map(({ id, kind, start, duration }) => `${id} ${kind} ${start}+${duration}`).sort()
const bare = { ...base, segments: [] } as Film

test('what is moved by the user is known wherever it was, is and would be, whatever the AI does next', () => {
  const film = own(bare, { ...nod('n1', 2).segment })
  for (const [steps, start, are] of [[[{ do: 'remove', id: 'n1' }], 10, [true, true, false]], [[{ do: 'change', id: 'n1', set: { amount: 0.3 } }], 10, [true, true, false]], [[{ do: 'change', id: 'n1', set: { start: 20 } }], 3, [true, false, true]]] as const) {
    const moved = done(plan(film, steps), [{ do: 'change', id: 'n1', set: { start } }], 'hand')
    const later = plan(moved, [scene('f', 'front', 1, 3)])
    for (const each of [moved, later]) {
      assert.deepEqual(partsNow(each).map(({ changed }) => changed), are, JSON.stringify(steps))
      assert.deepEqual(all(done(each, takenIn(each), 'hand')).filter(each => /nod/.test(each)), [`n1 nod ${start}+1`])
    }
  }
})

test('what goes from one part to another goes only from those and to those that go in', () => {
  const film = own(bare, { ...nod('n1', 2).segment })
  const moved = plan(film, [{ do: 'change', id: 'n1', set: { start: 20 } }])
  assert.deepEqual([['p1'], ['p3'], ['p1', 'p3']].map(only => done(moved, takenIn(moved, { only }), 'hand').segments.map(({ start }) => start)), [[], [2, 20], [20]])
  const smile = own(bare, { id: 'g', row: 'her', part: 'face', kind: 'smile' })
  const sad = plan(smile, [{ do: 'change', id: 'g', set: { duration: 8 } }, { do: 'add', segment: { id: 'h', row: 'her', part: 'face', kind: 'sad', start: 8, duration: 16 } }])
  assert.deepEqual([['p1'], ['p2', 'p3']].map(only => done(sad, takenIn(sad, { only }), 'hand').segments.map(({ kind, start, duration }) => `${kind} ${start}+${duration}`).sort()), [['smile 0+8', 'smile 8+16'], ['sad 8+16', 'smile 0+8']])
})

test('a longer film changes nothing the plan is about', () => {
  const film = done(plan(base, [{ do: 'change', id: 's2', set: { kind: 'close' } }]), [{ do: 'film', set: { seconds: 30 } }], 'hand')
  assert.deepEqual(partsNow(film).map(({ changed }) => changed), [false, false, false])
  assert.deepEqual(seen(done(film, takenIn(film), 'hand'), 'camera'), ['s1 bust 0+12', 's2 close 12+18'])
})

test('one id is never two things after a step back', () => {
  const [ai, hand] = [{ source: 'agent', id: 1 }, { source: 'hand' }] as const
  const store = new FilmStore(plan(base, []))
  const work = (steps: Parameters<typeof done>[1]) => store.perform([{ do: 'plan', plan: replanned(store.film, done(planned(store.film), steps, 'agent')) }], { by: ai, label: 'x' })
  const another = () => { store.perform([{ do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 20, duration: 1 } }], { by: hand, label: 'mine' }) }
  work([{ do: 'add', segment: { row: 'front', kind: 'code', scene: 'x1', start: 1, duration: 3 } }])
  store.undoOwn(ai)
  another()
  assert.throws(() => store.undoOwn(ai, true), /conflict/)
  work([{ do: 'add', segment: { row: 'front', kind: 'code', scene: 'x1', start: 1, duration: 3 } }])
  work([{ do: 'remove', id: store.film.plan!.put[0].id }])
  another()
  assert.throws(() => store.undoOwn(ai), /conflict/)
})

test('a shot cut between parts while it comes over goes on doing so, whichever of them goes in', () => {
  const her = { size: { width: 1133, height: 1511 }, face: { x: 367, y: 304, width: 433, height: 437 } }
  const film = done({ ...newFilm('f', ''), seconds: 12 }, [shot('a', 0, 4, 'whole'), { do: 'add', segment: { ...shot('b', 4, 8, 'close').segment, fadeIn: 3 } }], 'hand')
  const planning = plan(film, [{ do: 'change', id: 'b', set: { depth: 0.5 } }], { title: 'x', parts: [part('p1', 0, 5), part('p2', 5, 12)] })
  for (const only of [['p1'], ['p2']]) {
    const cut = done(planning, takenIn(planning, { only, her }), 'hand')
    assert.equal(cut.segments.length, 3)
    for (const time of [4.5, 4.99, 5.01, 6, 8]) assert.ok(Math.abs(viewAt(cut, time, her).width - viewAt(film, time, her).width) < 1.5, `${only} ${time}`)
  }
})
