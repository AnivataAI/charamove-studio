import assert from 'node:assert/strict'
import { test } from 'node:test'
import { edited, told } from './agentScenes.ts'
import { done, touchedBetween } from './commands.ts'
import { newFilm, readFilm } from './document.ts'
import type { Film, Scene } from './document.ts'
import { FilmStore } from './filmStore.ts'
import { behindAt } from './sides.ts'
import { showsWords } from '../scenes/kept.ts'
import { sceneIn, sceneInstead, sceneTo, onceIn } from './sceneSteps.ts'

const scene = (name: string): Scene => ({ name, code: `export function draw() { /* ${name} */ }` })
const put = (film: Film, name: string, row: 'backdrop' | 'front', time: number, passing = false) => {
  const { id, steps } = sceneIn(film, scene(name), row, time, passing)
  return { id, film: done(film, steps, 'hand') }
}
const seen = (film: Film) => film.segments.map(({ row, scene, start, duration }) => [row, scene, start, duration])

test('a scene stands from where the film is looked at, over what is there, until the next', () => {
  const plain = { ...newFilm('f', ''), seconds: 20 }
  const one = put(plain, 'a', 'backdrop', 0)
  const two = put(one.film, 'b', 'backdrop', 8)
  assert.deepEqual(seen(two.film), [['backdrop', 'x1', 0, 20], ['backdrop', 'x2', 8, 12]])
  // The same one again is one of the film's, not another; it goes on till the next.
  const three = put(two.film, 'b', 'backdrop', 3)
  assert.deepEqual(seen(three.film), [['backdrop', 'x1', 0, 20], ['backdrop', 'x2', 8, 12], ['backdrop', 'x2', 3, 5]])
  assert.deepEqual(Object.keys(three.film.scenes!), ['x1', 'x2'])
  // Before them all others stay; a transition is about the moment, and within the film.
  assert.deepEqual(seen(put(one.film, 't', 'front', 5, true).film).at(-1), ['front', 'x2', 4.5, 1])
  assert.deepEqual(seen(put(one.film, 't', 'front', 20, true).film).at(-1), ['front', 'x2', 19.5, 0.5])
})

test('what shows the words is there once', () => {
  const said = (name: string): Scene => ({ name, code: `export const captions = false\n/* ${name} */ export function draw() {}` })
  const show = (film: Film, name: string, time: number) => done(film, onceIn(film, said(name), time, showsWords).steps, 'hand')
  const one = show({ ...newFilm('f', ''), seconds: 20 }, 'a', 7)
  assert.deepEqual(seen(one), [['front', 'x1', 0, 20]])
  // At the film's very end too.
  assert.deepEqual(seen(show(one, 'b', 20)), [['front', 'x2', 0, 20]])
  const short = done(one, [{ do: 'change', id: one.segments[0].id, set: { start: 4, duration: 6 } }], 'hand')
  assert.deepEqual(seen(show(short, 'b', 15)).at(-1), ['front', 'x2', 10, 10])
  assert.deepEqual(seen(show(short, 'b', 1)).at(-1), ['front', 'x2', 0, 4])
  // Behind everyone it shows them too; and where there is no room beside it, it is the one that goes.
  const behind = done(one, sceneTo(one, one.segments[0], 'backdrop'), 'hand')
  assert.deepEqual(seen(show(behind, 'b', 3)), [['front', 'x2', 0, 20]])
  const most = done(one, [{ do: 'change', id: one.segments[0].id, set: { duration: 19.97 } }], 'hand')
  assert.deepEqual(seen(show(most, 'b', 20)), [['front', 'x2', 0, 19.97]])
})

test('another in its place knows nothing of what was set, and one goes before them and back', () => {
  const { film, id } = put({ ...newFilm('f', ''), seconds: 20 }, 'a', 'backdrop', 0)
  const set = done(film, [{ do: 'change', id, set: { values: { speed: 2, tint: '#ffffff' } } }], 'hand')
  const less = done(set, [{ do: 'change', id, set: { values: { speed: null } as never } }], 'hand')
  assert.deepEqual(less.segments[0].values, { tint: '#ffffff' })
  const other = done(less, sceneInstead(less, less.segments[0], scene('b')), 'hand')
  assert.deepEqual([other.segments[0].scene, other.segments[0].values], ['x2', undefined])
  const front = done(set, sceneTo(set, set.segments[0], 'front'), 'hand')
  const both = put(front, 'c', 'backdrop', 0)
  const back = done(both.film, sceneTo(both.film, both.film.segments.find(each => each.id === id)!, 'backdrop'), 'hand')
  assert.deepEqual(behindAt(back, 8).map(({ scene }) => scene), ['x2', 'x1'])
  // Also over one that begins later, and over one that begins a frame after where it is put.
  const later = put(done(both.film, [{ do: 'change', id: both.id, set: { start: 5 } }], 'hand'), 'd', 'front', 0).film
  const over = done(later, sceneTo(later, later.segments.find(each => each.id === id)!, 'backdrop'), 'hand')
  assert.deepEqual(behindAt(over, 8).map(({ scene }) => scene), ['x2', 'x1'])
  const masked = done(later, [{ do: 'change', id, set: { mask: 'figures' } }], 'hand')
  assert.deepEqual(behindAt(done(masked, sceneTo(masked, masked.segments.find(each => each.id === id)!, 'backdrop'), 'hand'), 8).map(({ scene }) => scene), ['x2', 'x1'])
  assert.deepEqual(behindAt(put(over, 'e', 'backdrop', 5 - 1 / 30).film, 8).map(({ scene }) => scene), ['x2', 'x1', 'x4'])
})

test('a film with a scene is of the newest kind, is read as it was written, and holds none that is not used', () => {
  const plain = newFilm('f', '')
  const { film, id } = put(plain, 'a', 'front', 0)
  assert.deepEqual([plain.version < 15, film.version], [true, 15])
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(film)))!.film.scenes, film.scenes)
  assert.equal(readFilm(JSON.parse(JSON.stringify(done(film, [{ do: 'remove', id }], 'hand'))))!.film.scenes, undefined)
  for (const wrong of [{ name: 'a', code: '' }, { name: 'a' }, { code: 'x' }, { name: 'a', code: 'x'.repeat(1e6) }]) assert.throws(() => done(film, [{ do: 'scene', id: 'x1', scene: wrong as Scene }], 'hand'))
  assert.throws(() => done(film, [{ do: 'add', segment: { row: 'backdrop', kind: 'code', start: 0, duration: 1, scene: 'x9' } }], 'hand'))
  assert.throws(() => done(film, [{ do: 'scene', id: '__proto__ x', scene: scene('a') }], 'hand'))
})

test('a change of its code is one step to undo, and clashes with another of the same', () => {
  const store = new FilmStore(put(newFilm('f', ''), 'a', 'backdrop', 0).film)
  const { rev } = store
  store.perform([{ do: 'scene', id: 'x1', scene: scene('b') }], { label: 'code', by: { source: 'hand' } })
  assert.deepEqual(touchedBetween(put(newFilm('f', ''), 'a', 'backdrop', 0).film, store.film), ['scene.x1'])
  assert.throws(() => store.perform([{ do: 'scene', id: 'x1', scene: scene('c') }], { label: 'code', by: { source: 'agent', id: 1 }, read: rev }))
  store.undo()
  assert.equal(store.film.scenes!.x1.name, 'a')
})

test('an AI changes a word of a scene, and is told of a mistake with the lines around it', () => {
  assert.equal(edited('let a = 1\nlet b = 1', [{ old: 'b = 1', new: 'b = 2' }, { old: 'b = 2', new: '$& b' }]), 'let a = 1\nlet $& b')
  assert.equal(edited('x x', [{ old: 'x', new: 'y', all: true }]), 'y y')
  for (const old of ['x', 'z', '']) assert.throws(() => edited('x x', [{ old, new: 'y' }]))
  assert.deepEqual(told({ kind: 'wrong', message: 'e', line: 1 }, 'a\nb\nc\nd'), { error: 'e', line: 1, source: '1 > a\n2   b\n3   c' })
  assert.match(String(told({ kind: 'slow', message: 'm' }, 'a').error), /without end/)
})
