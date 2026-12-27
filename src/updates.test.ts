import type { Looked } from './updates.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atWork, Updates } from './updates.ts'

/** A host that answers each of what is asked with `answers`' next; an error is thrown. */
function hostOf(answers: (Looked | Error | null)[], done: string[] = []) {
  const next = async (what: string) => {
    done.push(what)
    const answer = answers.shift()
    if (answer instanceof Error) throw answer
    return answer as Looked
  }
  return { updateLook: () => next('look'), updateTake: async (onShare: (share: number) => void) => { onShare(0.5); return ((await next('take')) as unknown as string | null) ?? '0.2.0' }, updatePlace: async () => { await next('place') }, updateOpen: async () => { await next('open') } }
}
const THERE: Looked = { state: 'there', version: '0.2.0', notes: 'new' }

test('one that is there is downloaded, then opened, each once it is asked for', async () => {
  const done: string[] = []
  const updates = new Updates(hostOf([THERE, null, null, null], done), 0)
  await updates.look(true)
  assert.deepEqual([updates.snapshot().state, updates.snapshot().version, updates.snapshot().notes], ['there', '0.2.0', 'new'])
  await updates.open()
  assert.deepEqual(done, ['look'])
  await updates.take()
  assert.deepEqual([updates.snapshot().state, updates.snapshot().share], ['taken', 0.5])
  // What is here is not looked for again.
  await updates.look()
  await updates.open()
  assert.deepEqual(done, ['look', 'take', 'place', 'open'])
})

test('the studio is not opened again while something is being done', async () => {
  const done: string[] = []
  const updates = new Updates(hostOf([THERE, null, null], done), 0)
  await updates.look()
  await updates.take()
  atWork('film', true)
  await updates.open()
  assert.deepEqual([updates.snapshot().state, done], ['taken', ['look', 'take']])
  atWork('film', false)
  const opening = updates.open()
  atWork('film', true)
  await opening
  assert.deepEqual([updates.snapshot().state, done.length], ['taken', 2])
  atWork('film', false)
})

test('what was begun while it was put in place is not cut off, and it is put there once', async () => {
  const done: string[] = []
  const host = hostOf([THERE, null, null, null], done)
  const updates = new Updates({ ...host, updatePlace: async () => { await host.updatePlace(); atWork('film', true) } }, 0)
  await updates.look()
  await updates.take()
  await updates.open()
  assert.deepEqual([updates.snapshot().state, done], ['taken', ['look', 'take', 'place']])
  atWork('film', false)
  await updates.open()
  assert.deepEqual(done, ['look', 'take', 'place', 'open'])
})

test('what goes wrong is told only of what the user asked for, and can be asked for again', async () => {
  const away = new Error('update-unreachable')
  const updates = new Updates(hostOf([away, away, THERE, away, new Error('update-unsigned'), null, new Error('odd')]), 0)
  await updates.look(true)
  assert.deepEqual([updates.snapshot().state, updates.snapshot().problem], ['idle', null])
  await updates.look()
  assert.deepEqual([updates.snapshot().state, updates.snapshot().problem], ['idle', 'update-unreachable'])
  await updates.look()
  await updates.look(true)
  assert.equal(updates.snapshot().state, 'there', 'one known of stays offered')
  await updates.take()
  assert.deepEqual([updates.snapshot().state, updates.snapshot().problem], ['there', 'update-unsigned'])
  await updates.take()
  await updates.open()
  assert.deepEqual([updates.snapshot().state, updates.snapshot().problem], ['taken', 'update-failed'])
})

test('a build that is told of none does not go on looking', async () => {
  const done: string[] = []
  const updates = new Updates(hostOf([{ state: 'unset' }], done), 0)
  await updates.look(true)
  await updates.look(true)
  assert.deepEqual([updates.snapshot().state, done], ['unset', ['look']])
})
