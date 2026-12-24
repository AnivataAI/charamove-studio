import assert from 'node:assert/strict'
import { test } from 'node:test'
import { keepTaken, layerOfFile, layersOfFiles } from './taken.ts'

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

test('files taken in together are told by where they were saved, or by their names', () => {
  keepTaken({ base: 'h', layer: 'hair-1', path: '/a/front 1.png' })
  keepTaken({ base: 'h', layer: '', path: '/a/front 1 guide.png' })
  keepTaken({ base: 'h', layer: 'hair-2', path: '/a/front 2.png' })
  keepTaken({ base: 'h', layer: 'hat', path: '/a/hat.png' })
  const { found, unknown } = layersOfFiles('h', ['/a/front 1.png', '/a/front 1 guide.png', 'C:\\done\\front 2.png', '/a/hat.png', '/x/other.png'], ['hair-1', 'hair-2'])
  assert.deepEqual([...found], [['hair-1', '/a/front 1.png'], ['hair-2', 'C:\\done\\front 2.png']])
  assert.deepEqual(unknown, ['hat.png', 'other.png'])
  keepTaken({ base: 'h', layer: 'hair-1', path: '/a/front 1 2.png' })
  const again = layersOfFiles('h', ['/a/front 1.png', '/a/front 1 2.png', '/a/front 2.png'], ['hair-1', 'hair-2'])
  assert.deepEqual([[...again.found.keys()], again.twice], [['hair-2'], ['hair-1']])
})
