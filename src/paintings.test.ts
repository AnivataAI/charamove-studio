import type { Change } from './edits.ts'
import type { Figure } from './host.ts'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { forgetDrafts, namedInDrafts } from './drafts.ts'
import { isTintedTwice, keepPainting, PAINTED, paintingsOf, withPainting } from './paintings.ts'

const id = (letter: string) => letter.repeat(64)
const of = (image: string, layer = 'bow') => ({ layer, of: id('0'), image: id(image), words: image })

const kept: Record<string, string> = {}
let full = false
beforeEach(() => {
  for (const key of Object.keys(kept)) delete kept[key]
  full = false
  for (const [name, does] of Object.entries({
    getItem: (key: string) => kept[key] ?? null,
    setItem: (key: string, value: string) => { if (full) throw new Error('full'); kept[key] = value },
    removeItem: (key: string) => { delete kept[key] },
  })) Object.defineProperty(kept, name, { value: does, configurable: true, enumerable: false })
  Object.assign(globalThis, { localStorage: kept })
})

test('what was drawn is kept by its figure, the latest first and each once', () => {
  keepPainting('her', of('a'))
  keepPainting('her', of('b'))
  keepPainting('other', of('c'))
  keepPainting('her', of('a'))
  assert.deepEqual(paintingsOf('her').map(({ words }) => words), ['a', 'b'])
  for (let at = 0; at < 50; at += 1) keepPainting('her', { ...of('d', 'hat'), image: String(at) })
  assert.equal(paintingsOf('her').filter(({ layer }) => layer === 'hat').length, 40)
  assert.equal(paintingsOf('her').filter(({ layer }) => layer === 'bow').length, 2)
  kept[`${PAINTED}her`] = '[{"layer":1},null]'
  assert.deepEqual(paintingsOf('her'), [])
  kept[`${PAINTED}her`] = '{'
  assert.deepEqual(paintingsOf('her'), [])
})

test('one that cannot be written down is there while the window is open', () => {
  keepPainting('full', of('a'))
  full = true
  keepPainting('full', of('b'))
  assert.deepEqual(paintingsOf('full').map(({ words }) => words), ['b', 'a'])
})

test('its pictures go with its figure, and not with another', () => {
  keepPainting(id('1'), of('a'))
  keepPainting(id('2'), of('b'))
  const figure = { key: id('1') } as Figure
  assert.deepEqual(namedInDrafts(figure).own.filter(name => name !== id('0')), [id('a')])
  assert.ok(namedInDrafts(figure).others.includes(id('b')))
  forgetDrafts(figure)
  assert.deepEqual([paintingsOf(id('1')).length, paintingsOf(id('2')).length], [0, 1])
})

test('a colour that is in the pictures is not put on them again, and what was changed since stays', () => {
  const recolor = { hue: 40, saturation: 0, lightness: 0 }
  const from = { knot: { of: 'k', image: 'old' } }
  const was = { name: 'Bow', recolor, redrawn: from } as Change
  const redrawn = { knot: { of: 'k', image: 'tinted' } }
  const tinted = { ...of('a'), baked: { recolor, from, redrawn } }
  const made = { of: id('0'), image: id('a') }
  assert.deepEqual(withPainting(was, tinted), { name: 'Bow', recolor: undefined, redrawn: { ...redrawn, bow: made } })
  assert.equal(isTintedTwice(was, tinted), false)
  // Another colour since, or another layer drawn by hand.
  const other = { ...was, recolor: { ...recolor, hue: 100 } }
  assert.deepEqual(withPainting(other, tinted), { ...other, redrawn: { ...from, bow: made } })
  const byHand = { ...was, redrawn: { knot: { of: 'k', image: 'hand' } } }
  assert.deepEqual(withPainting(byHand, tinted), { ...byHand, redrawn: { ...byHand.redrawn, bow: made } })
  assert.ok(isTintedTwice(other, tinted) && isTintedTwice(byHand, tinted))
  // Its own layer drawn over once more is what it takes the place of.
  assert.equal(withPainting({ ...was, redrawn: { ...from, bow: { of: id('0'), image: 'x' } } }, tinted).recolor, undefined)
  // Taken once the colour is gone.
  const plain = { ...was, recolor: undefined }
  assert.deepEqual(withPainting(plain, tinted).redrawn, { ...from, bow: made })
  assert.equal(isTintedTwice(plain, tinted), false)
  assert.deepEqual(withPainting(was, of('a')), { ...was, redrawn: { ...from, bow: made } })
})
