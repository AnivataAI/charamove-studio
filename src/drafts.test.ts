import type { Figure } from './host.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { forgetDrafts, namedIn, namedInDrafts } from './drafts.ts'

const id = (letter: string) => letter.repeat(64)

test('what is named is a whole SHA-256, once', () => {
  assert.deepEqual(namedIn({ a: id('a'), b: [`x:${id('b')}`, id('a')], c: `${id('c')}0`, d: 'abc' }), [id('a'), id('b')])
  assert.deepEqual(namedIn(undefined), [])
})

test('a figure’s drafts are told from the others’, and forgotten alone', () => {
  const kept: Record<string, string> = {
    [`studio-draft:${id('1')}:${id('1')}`]: JSON.stringify({ image: id('a') }),
    [`studio-draft:${id('1')}:${id('2')}`]: JSON.stringify({ image: id('b') }),
    [`studio-draft:${id('3')}:${id('4')}`]: JSON.stringify({ image: id('a') }),
    [`studio-remarks:figure:${id('1')}`]: '{}',
    [`studio-remarks:figure:${id('3')}`]: '{}',
    'studio-panels': id('f'),
  }
  Object.defineProperties(kept, { getItem: { value: (key: string) => kept[key] ?? null }, removeItem: { value: (key: string) => { delete kept[key] } } })
  Object.assign(globalThis, { localStorage: kept })
  const figure: Figure = { key: id('1'), name: '', versions: [id('1')] }
  assert.deepEqual(namedInDrafts(figure), { own: [id('a'), id('b')], others: [id('3'), id('4'), id('a')] })
  forgetDrafts(figure)
  assert.deepEqual(Object.keys(kept), [`studio-draft:${id('3')}:${id('4')}`, `studio-remarks:figure:${id('3')}`, 'studio-panels'])
})
