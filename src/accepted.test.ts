import type { Step } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lacking } from './accepted.ts'

test('what the site does not take is told, a dye apart from a colour change', () => {
  const steps: Step[] = [
    { op: 'remove', target: 'a' },
    { op: 'recolor', target: 'b', hue: 0, saturation: 0, lightness: 0, tint: { color: '#112233', strength: 100 } },
    { op: 'recolor', target: 'c', hue: 1, saturation: 0, lightness: 0 },
    { op: 'rename', target: 'c', label: 'x' },
  ]
  assert.deepEqual(lacking(steps, ['remove', 'recolor']), ['tint', 'rename'])
  assert.deepEqual(lacking(steps, ['remove', 'recolor', 'tint', 'rename']), [])
})
