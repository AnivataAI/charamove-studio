import type { Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changedFrom } from './changes.ts'
import { newFilm } from './document.ts'
import { FIGURE_LIGHT_PRESETS, resolveFigureLight } from '@myriad-you/figure-player'
import { asked } from './figureRun.ts'
import { beginFrom } from './runUp.ts'
import { momentOf } from './sample.ts'

const seg = (id: string, over: Partial<Segment>): Segment => ({ id, row: 'her', part: 'head', kind: 'turn-left', start: 10, duration: 2, amount: 1, source: 'hand', ...over })

test('she moves the same until a change is said to be seen', () => {
  const base = [seg('a', { start: 2, then: 'hold', duration: 1 }), seg('b', { start: 10 }), seg('m', { row: 'mouth', part: undefined, kind: 'a', start: 12, duration: 0.3 }), seg('w', { part: 'gesture', kind: 'wave', side: 'L', start: 8 }), seg('n', { start: 12.05, kind: 'nod' }), seg('long', { part: 'body', kind: 'forward', start: 3, duration: 6, fadeOut: 4 }), seg('next', { part: 'body', kind: 'back', start: 9.05 })]
  const film = { ...newFilm('f', 'f'), seconds: 20, segments: base }
  const changes: Segment[][] = [
    base.map(each => (each.id === 'b' ? { ...each, start: 11 } : each)),
    base.map(each => (each.id === 'b' ? { ...each, fadeIn: 1 } : each)),
    base.filter(({ id }) => id !== 'n'),
    base.filter(({ id }) => id !== 'next'),
    base.filter(({ id }) => id !== 'w'),
    [...base, seg('m2', { row: 'mouth', part: undefined, kind: 'closed', start: 12.3, duration: 0.1 })],
    [...base, seg('k', { part: 'face', kind: 'blink', start: 9, duration: 0.3 })],
    [...base, seg('g', { part: 'gesture', kind: 'chin', side: 'both', start: 9 })],
  ]
  for (const [index, segments] of changes.entries()) {
    const after = { ...film, segments }
    const from = changedFrom(film, after)
    assert.ok(from > 0 && from < Infinity, `${index}: ${from}`)
    for (let time = 0; time < from; time += 1 / 60) assert.deepEqual(momentOf(film, time), momentOf(after, time), `${index} at ${time}, said ${from}`)
  }
  assert.equal(changedFrom(film, { ...film, segments: [...base, seg('s', { row: 'backdrop', part: undefined, kind: 'picture' })] }), Infinity)
  assert.equal(changedFrom(film, { ...film, seed: 9 }), 0)
})

test('on her way to a time she gets there, a hand that was up before it or not', () => {
  const film = { ...newFilm('a', 'a'), segments: [{ id: 'g', row: 'her', part: 'gesture', kind: 'wave', start: 5.5, duration: 2.6, amount: 1, source: 'hand' } as const] }
  const step = 11 * 60
  const start = beginFrom(film, step, null, 0)!
  assert.equal(start, 5 * 60, 'from before it was raised')
  for (let at = start; at < step; at += 1) assert.equal(beginFrom(film, step, at, start), null)
  // From far before, from after, and from between what she goes through there and the time.
  assert.deepEqual([60, step + 1, start - 1].map(at => beginFrom(film, step, at, 0)), [start, start, start])
  assert.equal(beginFrom(film, 60, null, 0), -204, 'she stood a breath before the film begins')
})

test('she is the same wherever she came from, and a light has passed into the next', () => {
  const film = { ...newFilm('a', 'a'), segments: [{ id: 'l', row: 'her', part: 'light', kind: 'lit', start: 5, duration: 5, amount: 1, source: 'hand' } as const] }
  // Gone toward one time and then asked for a nearer one: begun too late for it.
  assert.equal(beginFrom(film, 40 * 60, 38 * 60, 37 * 60 + 30), 37 * 60)
  assert.equal(beginFrom(film, 40 * 60, 38 * 60, 36 * 60), null)
  // The light went out at 10: until 17 she is run up from before that.
  assert.ok(beginFrom(film, 16 * 60, null, 0)! < 10 * 60)
  assert.equal(beginFrom(film, 18 * 60, null, 0), 15 * 60)
})

test('a light drawn is asked for again as it was', () => {
  for (const preset of Object.values(FIGURE_LIGHT_PRESETS)) {
    const light = resolveFigureLight({ ...preset, angle: 200 })
    const again = resolveFigureLight(asked(light))
    for (const [name, value] of Object.entries(light)) assert.ok([value].flat().every((each, index) => Math.abs(each - [again[name as keyof typeof again]].flat()[index]) < 1e-9), name)
  }
})
