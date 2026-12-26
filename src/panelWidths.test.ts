import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { dragged, keptWidths, LIMITS, MIDDLE } from './panelWidths.ts'

test('a panel follows its edge, within its limits, and leaves the middle its room', () => {
  const usual = { left: 236, right: 336 }
  assert.deepEqual(dragged('left', usual, [236, 708, 336], 40), { left: 276, right: 336 })
  assert.deepEqual(dragged('right', usual, [236, 708, 336], 20), { left: 236, right: 316 }, 'to the right, the right one is narrower')
  assert.deepEqual(dragged('right', usual, [236, 708, 336], -40), { left: 236, right: 376 })
  assert.equal(dragged('left', usual, [236, 708, 336], -500).left, LIMITS.left.least)
  assert.equal(dragged('right', usual, [236, 1200, 336], -900).right, LIMITS.right.most)
  assert.equal(dragged('left', usual, [236, MIDDLE + 20, 336], 300).left, 256)
})

test('the other panel stays as it is shown, and one that is folded as it was', () => {
  const wide = { left: 420, right: 460 }
  assert.deepEqual(dragged('right', wide, [298, 400, 402], 22), { left: 298, right: 380 }, 'a narrow window shows both narrower than they were left')
  assert.deepEqual(dragged('right', wide, [0, 500, 460], 20), { left: 420, right: 440 })
})

test('what was kept is taken as far as it can be', () => {
  const usual = { left: LIMITS.left.usual, right: LIMITS.right.usual }
  for (const kept of [null, '', '{', 'null', '[]', '{"left":"300"}', '{"right":null}']) assert.deepEqual(keptWidths(kept), usual)
  assert.deepEqual(keptWidths('{"left":300,"right":9999}'), { left: 300, right: LIMITS.right.most })
})

test('the style sheet has the same least widths', () => {
  const css = readFileSync(new URL('./studio.css', import.meta.url), 'utf8')
  assert.ok(css.includes(`minmax(${LIMITS.left.least}px, var(--left-panel)) minmax(${MIDDLE}px, 1fr) minmax(${LIMITS.right.least}px, var(--right-panel))`))
})
