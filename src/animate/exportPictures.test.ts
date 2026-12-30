import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onceAt } from './atOnce.ts'
import { done } from './commands.ts'
import { newFilm } from './document.ts'
import { cellsOf, changesOf, sheetsOf } from './exportPictures.ts'

const film = done({ ...newFilm('f', ''), seconds: 10 }, [
  { do: 'add', segment: { row: 'camera', kind: 'bust', start: 0, duration: 4 } },
  { do: 'add', segment: { row: 'camera', kind: 'close', start: 4, duration: 3 } },
  { do: 'add', segment: { row: 'her', part: 'head', kind: 'up', start: 5.01, duration: 1, cut: 'in' } },
] as never, 'hand')

test('a sheet has every so many frames, from the first to the last asked for', () => {
  const times = (from: number, to: number, every: number) => cellsOf(film, { what: 'sheet', from, to, every }, 30).map(({ time }) => Math.round(time * 30))
  assert.deepEqual(times(1, 1.2, 2), [30, 32, 34, 36])
  assert.deepEqual(times(1.01, 1.01, 3), [31])
  assert.equal(times(0, 10, 3).length, 100)
  // The film's last frame is before its end.
  assert.equal(times(0, 10, 1).at(-1), 299)
  assert.equal(sheetsOf(100), 2)
})

test('each cut has the frames next to it, and the first after it is of what is cut to', () => {
  assert.deepEqual(changesOf(film), [4, 5.01, 7])
  const cells = cellsOf(film, { what: 'cuts' }, 30)
  assert.equal(cells.length, 18)
  assert.deepEqual(cells.slice(0, 6).map(({ time }) => Math.round(time * 30)), [117, 118, 119, 120, 121, 122])
  assert.ok(cells[9].after && cells[9].time >= 5.01 && cells[8].time < 5.01)
  // Of two shots that were each rounded, one under the next or a thousandth before it: as the renderer shows them together.
  for (const [start, long, first] of [[2 / 3, 2 / 3, 40], [1 / 3, 4 / 3, 50]]) {
    const next = done({ ...newFilm('h', ''), seconds: 10 }, [[start, long], [start + long, 2]].map(([start, duration]) => ({ do: 'add', segment: { row: 'camera', kind: 'bust', start, duration } })) as never, 'hand')
    assert.equal(changesOf(next).length, 3)
    assert.equal(Math.round(cellsOf(next, { what: 'cuts' }, 30).filter(({ after }) => after)[1].time * 30), first)
    assert.ok(onceAt(next, first / 30) >= next.segments[1].start)
  }
  assert.equal(cellsOf(newFilm('g', ''), { what: 'cuts' }, 30).length, 0)
})

test('a cut rendered at once gets one row, with the first frame of the next backdrop marked', () => {
  for (const start of [1, 1.001, 1.008, 1.015, 1.025]) {
    const next = done({ ...newFilm('f', ''), seconds: 2 }, [
      { do: 'media', id: 'm1', media: { name: 'a.png', hash: 'a'.repeat(64), bytes: 42, kind: 'picture', ext: 'png', width: 160, height: 90 } },
      { do: 'add', segment: { row: 'backdrop', kind: 'picture', media: 'm1', start: 0, duration: 1 } },
      { do: 'add', segment: { row: 'backdrop', kind: 'picture', media: 'm1', start, duration: 2 - start } },
    ], 'hand')
    for (const fps of [24, 30, 60]) {
      const marked = cellsOf(next, { what: 'cuts' }, fps).filter(cell => cell.after)
      assert.deepEqual(marked.map(cell => cell.time), start === 1.025 ? [1, Math.ceil(start * fps) / fps] : [1])
      const after = marked.at(-1)!.time
      assert.ok(onceAt(next, after - 1 / fps) < start && onceAt(next, after) >= start)
    }
  }
})

test('a pose cut rounded to the next unmarked pose still shares a row with the shot', () => {
  const next = done({ ...newFilm('f', ''), seconds: 2 }, [
    { do: 'add', segment: { row: 'camera', kind: 'bust', start: 1, duration: 1 } },
    { do: 'add', segment: { row: 'her', part: 'head', kind: 'up', start: 0, duration: 1, cut: 'out' } },
    { do: 'add', segment: { row: 'her', part: 'head', kind: 'up', start: 1.001, duration: 0.999 } },
  ], 'hand')
  assert.deepEqual(changesOf(next), [1])
})
