import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeOf, forgetCode, keepCode } from './paintCode.ts'

const there = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => there.get(key) ?? null, setItem: (key: string, value: string) => there.set(key, value), removeItem: (key: string) => there.delete(key) } })

test('the code of a picture is kept once for all it drew, the last drawn longest', () => {
  keepCode('a', 'one')
  keepCode('b', 'one', { frame: { width: 9, height: 8, left: 1, top: 2 } })
  assert.deepEqual([codeOf('a'), codeOf('b')], [{ code: 'one' }, { code: 'one', frame: { width: 9, height: 8, left: 1, top: 2 } }])
  assert.equal(JSON.parse([...there.values()][0]).length, 1)
  assert.deepEqual([codeOf('c'), codeOf(undefined)], [undefined, undefined])
  keepCode('big', 'x'.repeat(499_900))
  assert.deepEqual([codeOf('a'), codeOf('big')?.code.length], [undefined, 499_900])
  forgetCode()
  assert.equal(codeOf('big'), undefined)
  keepCode('big', 'x')
  there.set([...there.keys()][0], 'not json')
  assert.equal(codeOf('big'), undefined)
})
