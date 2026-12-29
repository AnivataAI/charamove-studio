import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { AT_REST } from './looking.ts'
import { addRemark, areaOf, boxIn, changeRemark, dropRemarks, forgetRemarks, heldAlike, ofFigure, onRemarks, openRemarks, REMARKED, remarksOf, thereIn } from './remarks.ts'

const kept = new Map<string, string>()
let full = false
Object.assign(globalThis, {
  localStorage: new Proxy({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => { if (full) throw new Error('full'); kept.set(key, value) },
    removeItem: (key: string) => { kept.delete(key) },
  }, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }),
})
beforeEach(() => { full = false })

const area = { x: 0.1, y: 0.2, w: 0.3, h: 0.1 }

test('a number is never given twice, also once its remark is gone', () => {
  const her = ofFigure('numbers')
  assert.equal(addRemark(her, { words: 'a', area }), 1)
  assert.equal(addRemark(her, { words: 'b', area }), 2)
  dropRemarks(her, ({ id }) => id === 2)
  assert.equal(addRemark(her, { words: 'c', area }), 3)
  assert.deepEqual(remarksOf(her).map(({ id }) => id), [1, 3])
})

test('what is done is no longer open, and asked for again it is, with what was said of it', () => {
  const her = ofFigure('done')
  let changes = 0
  const stop = onRemarks(() => { changes += 1 })
  const id = addRemark(her, { words: 'smaller', area, held: AT_REST })
  assert.equal(changeRemark(her, id, { done: true, by: 'AI', said: 'done' }), true)
  assert.equal(openRemarks(her).length, 0)
  assert.equal(changeRemark(her, id, { done: undefined }), true)
  assert.equal(openRemarks(her)[0].said, 'done')
  assert.equal(changeRemark(her, 9, { done: true }), false)
  stop()
  assert.equal(changes, 3)
  assert.equal(remarksOf(her), remarksOf(her), 'the same list until something changes')
  forgetRemarks(her)
  assert.deepEqual(remarksOf(her), [])
})

test('they are read from this computer, but not what is none, and stay when they cannot be written', () => {
  kept.set(REMARKED + 'figure:kept', JSON.stringify({ next: 2, all: [{ id: 4, words: 'a', area, held: { headYaw: 1 } }, { id: 5, words: 'a' }, null] }))
  kept.set(REMARKED + 'figure:broken', '{')
  assert.deepEqual(remarksOf('figure:kept'), [{ id: 4, words: 'a', area, held: { ...AT_REST, headYaw: 1 } }])
  assert.equal(addRemark('figure:kept', { words: 'b', area }), 5)
  assert.deepEqual(remarksOf('figure:broken'), [])
  full = true
  addRemark('figure:full', { words: 'a', area })
  assert.equal(remarksOf('figure:full').length, 1)
})

test('a box is dragged either way, and ends where the picture does', () => {
  const near = (one: object, other: object) => assert.deepEqual(Object.values(one).map(value => Math.round(value * 1000)), Object.values(other).map(value => Math.round(value * 1000)))
  near(areaOf({ x: 0.5, y: 0.6 }, { x: 0.2, y: 1.4 }), { x: 0.2, y: 0.6, w: 0.3, h: 0.4 })
  near(areaOf({ x: -0.5, y: 0.1 }, { x: 0.2, y: 0.3 }), { x: 0, y: 0.1, w: 0.2, h: 0.2 })
  assert.deepEqual(boxIn(area, { width: 1000, height: 500 }), { x: 100, y: 100, width: 300, height: 50 })
})

test('she is held alike when she looks the same, whatever the light', () => {
  assert.equal(heldAlike(AT_REST, { ...AT_REST, hand: 'L', light: 'warm', headYaw: 0.01 }), true)
  assert.equal(heldAlike(AT_REST, { ...AT_REST, headYaw: 0.1 }), false)
  assert.equal(heldAlike(AT_REST, { ...AT_REST, fine: { iris: 0.6 } }), false)
  assert.equal(heldAlike({ ...AT_REST, fine: { iris: 0.6 } }, { ...AT_REST, fine: { iris: 0.6 }, talks: true }), true)
  assert.equal(heldAlike({ ...AT_REST, gesture: 'wave', hand: 'L' }, { ...AT_REST, gesture: 'wave', hand: 'R' }), false)
})

test('what is in a box is told by how much of it is there', () => {
  assert.deepEqual(thereIn((x, y) => (y > 0.8 ? null : x > 0.7 ? 'bow' : 'hair')), ['hair', 'bow'])
})
