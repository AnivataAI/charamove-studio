import type { Figure } from './host.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeOf, keepCode } from './animate/paintCode.ts'
import { forgetDrafts, keepDraft, namedIn, namedInDrafts } from './drafts.ts'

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

test('the code pictures were drawn by makes room for a draft, before it is given up', () => {
  const kept = new Map<string, string>()
  const most = 1000
  Object.assign(globalThis, { localStorage: {
    getItem: (key: string) => kept.get(key) ?? null,
    removeItem: (key: string) => kept.delete(key),
    setItem: (key: string, value: string) => {
      if ([...kept].reduce((many, [name, value]) => many + (name === key ? 0 : value.length), value.length) > most) throw new Error('full')
      kept.set(key, value)
    },
  } })
  const figure: Figure = { key: id('1'), name: '', versions: [id('1')] }
  const draft = (letters: number) => ({ changes: { a: { name: 'x'.repeat(letters) } }, unmatched: [] })
  keepCode('a', 'y'.repeat(600))
  assert.equal(keepDraft(figure, id('1'), draft(100)), true)
  assert.equal(codeOf('a')?.code?.length, 600, 'while there is room it stays')
  assert.equal(keepDraft(figure, id('1'), draft(700)), true)
  assert.equal(codeOf('a')?.code, null)
  assert.equal(keepDraft(figure, id('1'), draft(2000)), false)
})
