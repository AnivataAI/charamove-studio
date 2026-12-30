import assert from 'node:assert/strict'
import test from 'node:test'
import { moved } from './places.ts'

const at = (...rows: string[]) => new Map(rows.map((row, index) => [row, index * 40]))

test('rows close up over one that is gone, and make room for one that came', () => {
  assert.deepEqual(moved(at('a', 'b', 'c'), at('a', 'c')), { came: [], from: new Map([['c', 40]]) })
  assert.deepEqual(moved(at('a', 'b'), at('n', 'a', 'b')), { came: ['n'], from: new Map([['a', -40], ['b', -40]]) })
  assert.deepEqual(moved(at(), at('a')), { came: ['a'], from: new Map() })
})

test('rows that change places go to them', () => {
  assert.deepEqual(moved(at('a', 'b'), at('b', 'a')), { came: [], from: new Map([['b', 40], ['a', -40]]) })
})

test('nothing moves when only something above grew, or it is another list', () => {
  assert.equal(moved(at('a', 'b'), new Map([['a', 90], ['b', 130]])), null)
  assert.equal(moved(at('a', 'b'), at('c', 'd')), null)
  assert.equal(moved(at('a'), at('a', 'b', 'c', 'd', 'e')), null)
})
