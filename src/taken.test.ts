import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keepTaken, layerOfFile, takenOf } from './taken.ts'

test('each saved picture is told by its file; one saved under another name goes by the last', () => {
  const kept = new Map<string, string>()
  Object.assign(globalThis, { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
  assert.equal(takenOf('b', 'topwear', '/a.png'), undefined)
  keepTaken({ base: 'b', layer: 'topwear', path: '/a.png', of: '1' })
  keepTaken({ base: 'b', layer: 'topwear', path: '/a 2.png', of: '2' })
  keepTaken({ base: 'b', layer: 'neckwear', path: '/n.png', of: '3' })
  assert.equal(takenOf('b', 'topwear', '/a.png'), '1')
  assert.equal(takenOf('b', 'topwear', '/a 2.png'), '2')
  assert.equal(takenOf('b', 'topwear', '/drawn.png'), '2')
  assert.equal(layerOfFile('b', '/n.png'), 'neckwear')
  assert.equal(layerOfFile('b', '/drawn.png'), undefined)
  assert.equal(takenOf('other', 'topwear', '/a.png'), undefined)
  // The first file is gone and its name used again.
  keepTaken({ base: 'b', layer: 'topwear', path: '/a.png', of: '4' })
  assert.equal(takenOf('b', 'topwear', '/a.png'), '4')
  kept.set('studio-taken', '{')
  assert.equal(takenOf('b', 'topwear', '/a.png'), undefined)
})
