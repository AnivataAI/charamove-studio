import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFilm, readFilm, sceneSince, versionFor, type Segment } from '../animate/document.ts'
import { done } from '../animate/commands.ts'
import { askable, isPart, partsOf, rolesOf } from './parts.ts'
import { usesOf } from './uses.ts'

const USES = "export const uses = ['picture', 'parts']\n"
const DRAW = 'export function draw() {}'

test('a scene says plainly which parts it is given', () => {
  assert.deepEqual(usesOf(USES + DRAW), ['picture', 'parts'])
  assert.deepEqual(partsOf(USES + DRAW), ['hair', 'face', 'clothes'])
  assert.deepEqual(partsOf(`${USES}export const parts = ["front-hair", 'topwear + bottomwear']\n${DRAW}`), ['front-hair', 'topwear + bottomwear'])
  assert.deepEqual(partsOf(`${USES}export const parts = 'arms'\n${DRAW}`), ['arms'])
})

test('a word stands for the layers that are meant, a name for itself, and what there is not for none', () => {
  const roles = ['back-hair', 'front-hair', 'face', 'irides', 'mouth-open', 'topwear', 'bottomwear', 'neck', 'handwear', 'headwear', 'accent-sleep']
  assert.deepEqual(rolesOf('hair', roles), ['back-hair', 'front-hair'])
  assert.deepEqual(rolesOf('face', roles), ['face', 'irides', 'mouth-open'])
  assert.deepEqual(rolesOf('topwear + hair', roles), ['back-hair', 'front-hair', 'topwear'])
  assert.deepEqual([rolesOf('neck', roles), rolesOf('skirt', roles), rolesOf('constructor', roles)], [['neck'], [], []])
  // The arm of a gesture is the arm, by either name.
  assert.deepEqual(rolesOf('arm-variant', roles), ['handwear'])
  assert.deepEqual(askable(['front-hair', 'nose', 'handwear', 'arm-variant', 'arm-variant-hand', 'accent-sleep']), ['front-hair', 'handwear'])
  assert.ok(isPart('hair') && !isPart('figures') && !isPart(undefined))
})

test('a film with parts is told to be new to an older studio, one without them is not', () => {
  assert.equal(sceneSince({ name: 'x', code: USES + DRAW } as never), 22)
  assert.equal(versionFor({ row: 'front', kind: 'code', mask: 'hair' }), 22)
  assert.equal(versionFor({ row: 'front', kind: 'code', mask: 'figures' }), 16)
  const plain = { ...newFilm('f', ''), seconds: 10 }
  const film = done(plain, [{ do: 'scene', id: 'x1', scene: { name: 'e', code: DRAW } }, { do: 'add', segment: { id: 's1', row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 2, mask: 'clothes' } as Segment }], 'hand')
  assert.equal(film.version, 22)
  assert.equal(readFilm(structuredClone(film))!.film.segments[0].mask, 'clothes')
  // Behind the figures there is no part to be on, and one that is taken there leaves it.
  assert.equal(done(film, [{ do: 'change', id: 's1', set: { row: 'backdrop' } }], 'hand').segments[0].mask, undefined)
})
