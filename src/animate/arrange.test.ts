import type { Asked, Step } from './commands.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copied } from './arrange.ts'
import { done, Refused } from './commands.ts'
import { endOf, LONGEST, newFilm, readFilm } from './document.ts'
import { keyedAt } from '../scenes/keys.js'

const sound = { hash: 'a'.repeat(64), ext: 'wav', name: 'v', kind: 'sound' as const, bytes: 1, seconds: 60 }
const picture = { ...sound, hash: 'b'.repeat(64), ext: 'png', kind: 'picture' as const, seconds: undefined }
const her = (id: string, start: number, more: Partial<Asked> = {}): Asked => ({ id, row: 'her', part: 'head', kind: 'turn-left', start, duration: 1, ...more })
const add = (...segments: Asked[]): Step[] => segments.map(segment => ({ do: 'add', segment }))
/** A film of 20 s: a voice all along, two shots that meet at 10, a picture behind, a scene, captions, moves and mouths. */
const film = (...more: Step[]): Film => done({ ...newFilm('f', 'f'), seconds: 20 }, [
  { do: 'media', id: 'm1', media: sound }, { do: 'media', id: 'm2', media: picture },
  { do: 'scene', id: 'x1', scene: { name: 'x', code: 'light' } },
  ...add(
    { id: 'v', row: 'sound', kind: 'voice', media: 'm1', start: 0, duration: 20, into: 2 },
    { id: 'c1', row: 'camera', kind: 'whole', start: 0, duration: 10 }, { id: 'c2', row: 'camera', kind: 'bust', start: 10, duration: 10 },
    { id: 'b', row: 'backdrop', kind: 'picture', media: 'm2', start: 0, duration: 20 },
    { id: 'f', row: 'front', kind: 'code', scene: 'x1', start: 2, duration: 10, values: { much: [{ at: 1, value: 0, ease: 'even' }, { at: 9, value: 8 }] } },
    { id: 'l1', row: 'caption', kind: 'line', text: 'one', start: 1, duration: 2 }, { id: 'l2', row: 'caption', kind: 'line', text: 'two', start: 12, duration: 2 },
    her('h1', 1), her('h2', 5, { duration: 3 }), her('h3', 14), her('n', 5.5, { kind: 'nod', peak: 0.4, part: 'head' }),
    { id: 'o1', row: 'mouth', kind: 'a', start: 5.9, duration: 0.2 }, { id: 'o2', row: 'mouth', kind: 'i', start: 12, duration: 0.2 },
  ),
  ...more,
], 'auto')
const where = ({ segments }: Film) => Object.fromEntries(segments.map(segment => [segment.id, [segment.start, Math.round(endOf(segment) * 1000) / 1000]]))
const readBack = (film: Film) => assert.equal(readFilm(JSON.parse(JSON.stringify(film)))!.lost, 0)

test('time that is put in takes all that comes after with it', () => {
  const after = done(film(), [{ do: 'insert', at: 6, seconds: 4 }], 'hand')
  assert.equal(after.seconds, 24)
  const at = where(after)
  assert.deepEqual([at.h1, at.h3, at.l1, at.l2, at.o2], [[1, 2], [18, 19], [1, 3], [16, 18], [16, 16.2]])
  // What is seen all along goes on through it, and what is held is held on; a nod is as long as it is.
  assert.deepEqual([at.c1, at.c2, at.b, at.h2, at.n], [[0, 14], [14, 24], [0, 24], [5, 12], [5.5, 6.5]])
  // The voice is silent there, and goes on where it was; so does the mouth.
  const voices = after.segments.filter(({ kind }) => kind === 'voice')
  assert.deepEqual(voices.map(({ start, duration, into }) => [start, duration, into]), [[0, 6, 2], [10, 14, 8]])
  assert.deepEqual(after.segments.filter(({ row, kind }) => row === 'mouth' && kind === 'a').map(({ start, duration }) => [start, duration]), [[5.9, 0.1], [10, 0.1]])
  // What is set of a scene later is set later, and on its way there it waits.
  assert.deepEqual((after.segments.find(({ id }) => id === 'f')!.values!.much as unknown as { at: number }[]).map(({ at }) => at), [1, 4, 8, 13])
  // They stay whose they were: a new draft may make them anew.
  assert.ok(after.segments.every(({ source, locked }) => source === 'auto' && !locked))
  readBack(after)
})

test('time that is taken out closes up', () => {
  const after = done(film(), [{ do: 'excise', from: 4, to: 11 }], 'hand')
  assert.equal(after.seconds, 13)
  const at = where(after)
  assert.deepEqual([at.h1, at.h2, at.h3, at.n, at.l2, at.o1, at.o2], [[1, 2], undefined, [7, 8], undefined, [5, 7], undefined, [5, 5.2]])
  assert.deepEqual([at.c1, at.c2, at.b], [[0, 4], [4, 13], [0, 13]])
  assert.deepEqual(after.segments.filter(({ kind }) => kind === 'voice').map(({ start, duration, into }) => [start, duration, into]), [[0, 4, 2], [4, 9, 13]])
  // The scene is, before and after, as it was then.
  const [was, is] = [film(), after].map(film => film.segments.find(({ id }) => id === 'f')!)
  const much = (segment: typeof was, time: number) => keyedAt(segment.values!.much as never, time - segment.start + (segment.into ?? 0)) as number
  for (const time of [3.2, 3.9]) assert.ok(Math.abs(much(is, time) - much(was, time)) < 0.01, `${time}`)
  for (const time of [4.1, 4.9]) assert.ok(Math.abs(much(is, time) - much(was, time + 7)) < 0.3, `${time}`)
  readBack(after)
})

test('time put in and taken out again leaves the film as it was', () => {
  for (const at of [0, 3.3, 6, 10, 20]) {
    const back = done(film(), [{ do: 'insert', at, seconds: 2.5 }, { do: 'excise', from: at, to: at + 2.5 }], 'hand')
    const [was, is] = [where(film()), where(back)]
    assert.equal(back.seconds, 20)
    for (const id of ['c1', 'c2', 'b', 'f', 'l1', 'l2', 'h1', 'h2', 'h3', 'o2']) assert.deepEqual(is[id], was[id], `${id} at ${at}`)
  }
})

test('between two shots, at the beginning and at the end there is always a shot', () => {
  const covered = (film: Film) => {
    const shots = film.segments.filter(({ row }) => row === 'camera').sort((a, b) => a.start - b.start)
    assert.equal(shots[0].start, 0)
    for (const [index, shot] of shots.entries()) assert.ok(Math.abs(endOf(shot) - (shots[index + 1]?.start ?? film.seconds)) < 0.0015, JSON.stringify(where(film)))
  }
  for (const at of [0, 0.02, 9.98, 10, 10.02, 19.99, 20]) covered(done(film(), [{ do: 'insert', at, seconds: 3 }], 'hand'))
  for (const [from, to] of [[0, 1], [0, 10.02], [9.98, 12], [5, 9.97], [10.03, 12], [10, 20], [5, 20], [0.03, 10]]) covered(done(film(), [{ do: 'excise', from, to }], 'hand'))
})

test('one who is seen for a while still comes and goes, but where that was taken out', () => {
  const seen = film(...add({ id: 's', row: 'show', kind: 'on', start: 2, duration: 8, enter: 'left', leave: 'right' }))
  const [longer, shorter] = [done(seen, [{ do: 'insert', at: 5, seconds: 2 }], 'hand'), done(seen, [{ do: 'excise', from: 1, to: 4 }], 'hand')].map(film => film.segments.find(({ id }) => id === 's')!)
  assert.deepEqual([longer.start, longer.duration, longer.enter, longer.leave], [2, 10, 'left', 'right'])
  // How they came was taken out: they are there.
  assert.deepEqual([shorter.start, shorter.duration, shorter.enter, shorter.fadeIn, shorter.leave], [1, 6, undefined, undefined, 'right'])
})

test('it is refused where it cannot be, and is one step among others', () => {
  const refused = (steps: Step[], why: RegExp, of = film()) => assert.throws(() => done(of, steps, 'hand'), (error: unknown) => error instanceof Refused && why.test(error.message))
  refused([{ do: 'insert', at: 21, seconds: 1 }], /0 to 20/)
  refused([{ do: 'insert', at: 2, seconds: LONGEST }], /seconds long/)
  refused([{ do: 'excise', from: 0, to: 20 }], /seconds long/)
  refused([{ do: 'excise', from: 5, to: 4 }], /to after from/)
  refused([{ do: 'insert', at: 2, seconds: 1 }], /plan/, { ...film(), plan: { title: 'x', parts: [{ id: 'p1', from: 0, to: 20, picture: 'x' }], put: [], gone: [] } })
  // Before and after it others are done, by the film as it is then.
  const after = done(film(), [{ do: 'remove', id: 'h1' }, { do: 'insert', at: 0, seconds: 5 }, { do: 'change', id: 'h2', set: { start: 1 } }, { do: 'film', set: { seconds: 30 } }], 'hand')
  const at = where(after)
  assert.deepEqual([after.seconds, at.h1, at.h2, at.h3, at.b, at.c2], [30, undefined, [1, 4], [19, 20], [0, 30], [15, 30]])
})

test('copies lie to each other as those they are of', () => {
  const was = film()
  const those = was.segments.filter(({ id }) => ['h1', 'n', 'l1'].includes(id))
  const { steps, ids, left } = copied(was, those, 15)
  assert.equal(left, 0)
  const after = done(was, steps, 'hand')
  const at = where(after)
  const lies = Object.fromEntries(ids.map(id => [after.segments.find(segment => segment.id === id)!.kind, at[id]]))
  assert.deepEqual(lies, { 'turn-left': [15, 16], nod: [19.5, 20.5], line: [15, 17] })
  // They are the user's, and those they are of are as they were.
  assert.ok(ids.every(id => after.segments.find(segment => segment.id === id)!.source === 'hand'))
  assert.deepEqual(['h1', 'n', 'l1'].map(id => after.segments.find(segment => segment.id === id)), those.sort((a, b) => ['h1', 'n', 'l1'].indexOf(a.id) - ['h1', 'n', 'l1'].indexOf(b.id)))
})

test('what a copy is put in the middle of goes on after it', () => {
  const was = film()
  const { steps, ids } = copied(was, was.segments.filter(({ id }) => id === 'c2').map(shot => ({ ...shot, duration: 2 })), 4)
  const shots = done(was, steps, 'hand').segments.filter(({ row }) => row === 'camera').sort((a, b) => a.start - b.start)
  assert.deepEqual(shots.map(({ kind, start, duration }) => [kind, start, duration]), [['whole', 0, 4], ['bust', 4, 2], ['whole', 6, 4], ['bust', 10, 10]])
  assert.equal(ids.length, 1)
  const again = copied(was, was.segments.filter(({ id }) => id === 'v').map(voice => ({ ...voice, duration: 2 })), 8)
  assert.deepEqual(done(was, again.steps, 'hand').segments.filter(({ kind }) => kind === 'voice').sort((a, b) => a.start - b.start).map(({ start, duration, into }) => [start, duration, into]), [[0, 8, 2], [8, 2, 2], [10, 10, 12]])
})

test('what would begin after the end is left out, and moves can be another’s', () => {
  const two = done(film(), [{ do: 'film', set: { figure: { key: 'a', package: 'a', name: 'a' } } }, { do: 'join', id: 'c2', figure: { key: 'b', package: 'b', name: 'b' }, stand: { x: 0.7, y: 1, size: 1 } }], 'hand')
  const those = two.segments.filter(({ id }) => ['h1', 'h3', 'l1'].includes(id))
  const { steps, ids, left } = copied(two, those, 10, { who: 'c2' })
  assert.deepEqual([ids.length, left], [2, 1])
  const after = done(two, steps, 'hand')
  assert.deepEqual(ids.map(id => after.segments.find(segment => segment.id === id)!).map(({ row, who }) => [row, who]).sort(), [['caption', undefined], ['her', 'c2']])
})

/** The same at every time it is put to: numbers that go by thousandths, the same each run. */
const chance = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647

test('wherever time is put in or taken out, it can be, and leaves no hole and nothing twice', () => {
  const next = chance(7)
  const tiny = add(...Array.from({ length: 30 }, (_, index) => ({ row: 'mouth' as const, kind: 'a', start: 14 + index * 0.07, duration: 0.07 })))
  const all = film({ do: 'change', id: 'c1', set: { duration: 5.02 } }, ...add({ id: 'c3', row: 'camera', kind: 'waist', start: 5.02, duration: 4.98 }), ...tiny)
  for (let round = 0; round < 1500; round += 1) {
    const from = round % 10 === 0 ? 0 : Math.round(next() * 19900) / 1000
    const to = round % 7 === 0 ? 19.94 + Math.round(next() * 60) / 1000 : Math.min(20, from + 0.05 + Math.round(next() * 15000) / 1000)
    for (const step of [{ do: 'insert', at: from, seconds: 0.04 + Math.round(next() * 3000) / 1000 }, ...(to - from >= 0.05 && to - from < 19.9 ? [{ do: 'excise', from, to }] : [])] as Step[]) {
      const made = done(all, [step], 'hand')
      const say = `${JSON.stringify(step)} ${JSON.stringify(where(made))}`
      for (const row of ['camera', 'backdrop']) {
        const line = made.segments.filter(segment => segment.row === row).sort((a, b) => a.start - b.start)
        assert.equal(line[0]?.start, 0, say)
        assert.ok(Math.abs(endOf(line.at(-1)!) - made.seconds) < 0.0015, say)
        for (const [index, segment] of line.entries()) if (index > 0) assert.ok(Math.abs(endOf(line[index - 1]) - segment.start) < 0.0015, say)
      }
      assert.equal(new Set(made.segments.map(({ id }) => id)).size, made.segments.length)
      readBack(made)
    }
  }
})

test('a sound does not fade out where what is between is taken out, and is known by names no one had', () => {
  const f = film({ do: 'change', id: 'v', set: { fadeOut: 3 } })
  const made = done(f, [{ do: 'excise', from: 8, to: 10 }], 'hand')
  assert.deepEqual(made.segments.filter(({ row }) => row === 'sound').map(({ start, duration, fadeOut }) => [start, duration, fadeOut]), [[0, 8, undefined], [8, 10, 3]])
  const cut = done(f, [{ do: 'remove', id: 'h1' }, { do: 'insert', at: 8, seconds: 1 }], 'hand')
  assert.ok(cut.segments.every(({ id }) => id !== 'h1'))
  assert.equal(done(f, [{ do: 'excise', from: 0, to: 5 }], 'hand').noShots, undefined)
})

test('a scene with as many moments as there may be keeps no more', () => {
  const values = { much: Array.from({ length: 200 }, (_, index) => ({ at: index / 20, value: index })) }
  const f = film({ do: 'change', id: 'f', set: { values } })
  for (const [from, to] of [[7.01, 7.06], [2, 2.05], [9.9, 10]]) {
    const keys = done(f, [{ do: 'excise', from, to }], 'hand').segments.find(({ id }) => id === 'f')!.values!.much as { at: number, value: number }[]
    assert.ok(keys.length <= 200)
    assert.ok(Math.abs(keyedAt(keys, 9 - (to - from)) as number - 180) < 1.1)
  }
})

test('what lies over another is as long as it was where the time after it is taken out', () => {
  const f = film(...add({ id: 'l', row: 'backdrop', kind: 'picture', media: 'm2', start: 4, duration: 1 }))
  const made = done(f, [{ do: 'excise', from: 8, to: 20 }], 'hand')
  assert.equal(made.segments.find(({ id }) => id === 'l')!.duration, 1)
})

test('time is taken out twice at one place as it is at once', () => {
  const much = [{ at: 0, value: 0, ease: 'even' as const }, { at: 11, value: 11 }]
  const f = film({ do: 'change', id: 'f', set: { start: 0, duration: 11, into: 0, values: { much } } })
  const of = (steps: Step[]) => done(f, steps, 'hand').segments.find(({ id }) => id === 'f')!.values!.much as { at: number, value: number }[]
  const [once, twice] = [of([{ do: 'excise', from: 6, to: 10 }]), of([{ do: 'excise', from: 8, to: 10 }, { do: 'excise', from: 6, to: 8 }])]
  for (const at of [1, 5.9, 6.1, 6.5, 6.9]) assert.ok(Math.abs((keyedAt(once, at) as number) - (keyedAt(twice, at) as number)) < 0.02, `${at}`)
  const held = done(film({ do: 'change', id: 'f', set: { start: 0, duration: 11, into: 0, values: { much: [{ at: 0, value: 0, ease: 'hold' }, { at: 5, value: 1, ease: 'hold' }] } } }), [{ do: 'excise', from: 3, to: 4.997 }], 'hand')
  assert.equal(keyedAt(held.segments.find(({ id }) => id === 'f')!.values!.much as never, 8), 1)
})

test('a move that begins as the time taken out ends is put in as it is', () => {
  const f = film(...add({ id: 'g', row: 'her', part: 'gesture', kind: 'wave', start: 5, duration: 1, peak: 1, amount: 1 }))
  assert.deepEqual(where(done(f, [{ do: 'excise', from: 2, to: 5.001 }], 'hand')).g, [2, 2.999])
})
