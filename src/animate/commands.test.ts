import type { Asked } from './commands.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { done, Refused } from './commands.ts'
import { newFilm } from './document.ts'
import { Conflict, FilmStore } from './filmStore.ts'

const nod = (start: number, id?: string): Asked => ({ ...(id ? { id } : {}), row: 'her', part: 'head', kind: 'nod', start, duration: 1 })
const film = () => done(newFilm('f', 'f'), [{ do: 'add', segment: nod(1, 'a') }, { do: 'add', segment: nod(3, 'b') }], 'auto')
const hand = { by: { source: 'hand' as const }, label: 'x' }
const claude = { by: { source: 'agent' as const, name: 'Claude' }, label: 'y' }
const starts = (store: FilmStore) => Object.fromEntries(store.film.segments.map(({ id, start }) => [id, start]))

test('a batch is done whole or not at all, and says which step was wrong', () => {
  const before = film()
  assert.throws(() => done(before, [{ do: 'change', id: 'a', set: { start: 2 } }, { do: 'change', id: 'b', set: { duration: -1 } }], 'hand'), (error: Refused) => error.step === 1 && /duration/.test(error.message))
  assert.equal(before.segments[0].start, 1)
  assert.throws(() => done(before, [{ do: 'remove', id: 'z' }], 'hand'), Refused)
  // Named as asked, or a name none has.
  const after = done(before, [{ do: 'add', segment: nod(5) }, { do: 'add', segment: nod(6) }], 'agent')
  assert.equal(new Set(after.segments.map(({ id }) => id)).size, 4)
  assert.deepEqual([after.segments[2].amount, after.segments[2].source], [1, 'agent'])
})

test('what is changed by hand is locked, and stays when the draft is made again', () => {
  const changed = done(film(), [{ do: 'change', id: 'a', set: { start: 1.23456 } }], 'hand')
  assert.deepEqual([changed.segments[0].start, changed.segments[0].locked, changed.segments[0].source], [1.235, true, 'hand'])
  const again = done(changed, [{ do: 'redo', rows: ['her'], segments: [nod(7, 'c')] }], 'auto')
  assert.deepEqual(again.segments.map(({ id }) => id), ['a', 'c'])
  // Unlocking alone is no change of who made it.
  assert.deepEqual(done(film(), [{ do: 'change', id: 'a', set: { locked: true } }], 'hand').segments[0].source, 'auto')
})

test('a sound cut in two goes on where it was', () => {
  const media = { hash: 'a'.repeat(64), ext: 'wav', name: 'v', kind: 'sound' as const, bytes: 1, seconds: 9 }
  const cut = done(newFilm('f', 'f'), [{ do: 'media', id: 'm1', media }, { do: 'add', segment: { id: 'v', row: 'sound', kind: 'voice', start: 2, duration: 6, into: 1, media: 'm1' } }, { do: 'split', id: 'v', at: 5 }], 'hand')
  assert.deepEqual(cut.segments.map(({ start, duration, into }) => [start, duration, into]), [[2, 3, 1], [5, 3, 4]])
  assert.throws(() => done(cut, [{ do: 'media', id: 'm1', media: null }], 'hand'), Refused)
})

test('a drag is one step; undo and redo go through everyone’s', () => {
  const store = new FilmStore(film())
  for (const [index, start] of [1.1, 1.2, 1.5].entries()) store.perform([{ do: 'change', id: 'a', set: { start } }], { ...hand, key: 'a', now: 100 * index })
  store.perform([{ do: 'change', id: 'b', set: { start: 4 } }], claude)
  assert.equal(store.undo()?.by.name, 'Claude')
  store.undo()
  assert.deepEqual(starts(store), { a: 1, b: 3 })
  assert.equal(store.undoable, null)
  store.redo()
  assert.deepEqual(starts(store), { a: 1.5, b: 3 })
})

test('an agent that read an older film may change what no one else has', () => {
  const store = new FilmStore(film())
  const read = store.rev
  store.perform([{ do: 'change', id: 'a', set: { start: 2 } }], hand)
  store.perform([{ do: 'change', id: 'b', set: { start: 4 } }], { ...claude, read })
  assert.throws(() => store.perform([{ do: 'change', id: 'b', set: { start: 5 } }, { do: 'change', id: 'a', set: { start: 5 } }], { ...claude, read }), (error: Conflict) => error.changed.length === 1 && error.changed[0].id === 'a' && error.changed[0].by === 'hand')
  // Its own change since is no conflict; nothing of the refused batch was done.
  assert.deepEqual(starts(store), { a: 2, b: 4 })
})

test('an agent undoes its own steps, one after another, and leaves the user’s', () => {
  const store = new FilmStore(film())
  store.perform([{ do: 'change', id: 'b', set: { start: 4 } }], { ...claude, label: 'first' })
  store.perform([{ do: 'change', id: 'b', set: { start: 5 } }], { ...claude, label: 'second' })
  store.perform([{ do: 'change', id: 'a', set: { start: 2 } }], hand)
  assert.equal(store.undoOwn(claude.by), 'second')
  assert.deepEqual(starts(store), { a: 2, b: 4 })
  assert.equal(store.undoOwn(claude.by), 'first')
  assert.deepEqual(starts(store), { a: 2, b: 3 })
  assert.equal(store.undoOwn(claude.by), null)
  store.perform([{ do: 'change', id: 'b', set: { start: 6 } }], claude)
  store.perform([{ do: 'change', id: 'b', set: { start: 7 } }], hand)
  assert.throws(() => store.undoOwn(claude.by), Conflict)
})
