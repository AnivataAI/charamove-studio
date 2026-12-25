import type { Item } from './menuItems.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { LINE, placed, tidied } from './menuItems.ts'

const item = (name: string): Item => ({ name, run: () => {} })

test('lines stand only between two groups', () => {
  const [a, b] = [item('a'), item('b')]
  assert.deepEqual(tidied([LINE, a, false, LINE, null, LINE, b, LINE, undefined]), [a, LINE, b])
  assert.deepEqual(tidied([LINE, false, LINE]), [])
})

test('a menu opens down and to the right, and the other way at the edge', () => {
  const [size, room] = [{ width: 200, height: 100 }, { width: 1000, height: 600 }]
  assert.deepEqual(placed({ x: 300, y: 200 }, size, room), { left: 300, top: 200 })
  assert.deepEqual(placed({ x: 950, y: 580 }, size, room), { left: 750, top: 480 })
  assert.deepEqual(placed({ x: 0, y: 0 }, size, room), { left: 8, top: 8 })
})

test('a menu higher than there is room for either way is still all in the window', () => {
  assert.deepEqual(placed({ x: 100, y: 200 }, { width: 200, height: 380 }, { width: 1000, height: 400 }), { left: 100, top: 12 })
})

test('the window on Windows is the same one, without the system\'s frame', () => {
  const windowOf = (file: string) => JSON.parse(readFileSync(new URL(`../src-tauri/${file}`, import.meta.url), 'utf8')).app.windows
  const { titleBarStyle, hiddenTitle, trafficLightPosition, ...same } = windowOf('tauri.conf.json')[0]
  assert.ok(titleBarStyle && hiddenTitle && trafficLightPosition)
  assert.deepEqual(windowOf('tauri.windows.conf.json'), [{ ...same, decorations: false }])
})
