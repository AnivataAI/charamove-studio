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
  keepCode('dyed', 'two', { from: { image: 'hand', left: 0, top: 0 } })
  keepCode('big', 'x'.repeat(499_000))
  assert.equal(codeOf('big')?.code?.length, 499_000)
  // Without its code, what is known of a picture stays: that code drew it, and over what.
  assert.deepEqual([codeOf('a'), codeOf('b'), codeOf('dyed')], [{ code: null }, { code: null, frame: { width: 9, height: 8, left: 1, top: 2 } }, { code: null, from: { image: 'hand', left: 0, top: 0 } }])
  forgetCode()
  assert.deepEqual([codeOf('big'), codeOf('dyed')?.from?.image], [{ code: null }, 'hand'])
  for (let at = 0; at < 1000; at += 1) keepCode(`p${at}`, `c${at}`)
  forgetCode()
  assert.deepEqual([codeOf('p0'), codeOf('p999')], [undefined, { code: null }], 'not for ever')
  keepCode('big', 'x')
  there.set([...there.keys()][0], 'not json')
  assert.equal(codeOf('big'), undefined)
})
