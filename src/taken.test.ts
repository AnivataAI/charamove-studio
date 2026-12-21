import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keepTaken, layerOfFile } from './taken.ts'

test('each saved picture is told by its file', () => {
  const kept = new Map<string, string>()
  Object.assign(globalThis, { localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } })
  assert.equal(layerOfFile('b', '/a.png'), undefined)
  keepTaken({ base: 'b', layer: 'topwear', path: '/a.png' })
  keepTaken({ base: 'b', layer: 'neckwear', path: '/n.png' })
  assert.equal(layerOfFile('b', '/a.png'), 'topwear')
  assert.equal(layerOfFile('b', '/drawn.png'), undefined)
  assert.equal(layerOfFile('other', '/a.png'), undefined)
  // The first file is gone and its name used again.
  keepTaken({ base: 'b', layer: 'neckwear', path: '/a.png' })
  assert.equal(layerOfFile('b', '/a.png'), 'neckwear')
  kept.set('studio-taken', '{')
  assert.equal(layerOfFile('b', '/a.png'), undefined)
})
