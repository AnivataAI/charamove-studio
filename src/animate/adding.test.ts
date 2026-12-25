import type { Film, Part, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addedAt, usual } from './adding.ts'
import { KINDS, newFilm } from './document.ts'
import { momentOf, SWING_LEADS, swings } from './sample.ts'

const DRIVEN: Partial<Record<Part, string[]>> = { head: ['headYaw', 'headPitch', 'headRoll'], body: ['bodyLean', 'bodyPitch', 'bodyLift'], gaze: ['gazeX', 'gazeY'] }

/** `film` with `kind` put on it at `time`, and when it is to be looked at. */
function put(film: Film, part: Part, kind: string, time: number): { film: Film, seen: number } {
  const asked = usual(part, kind, 0)
  const { start, seen } = addedAt(film, asked, time)
  return { film: { ...film, segments: [...film.segments, { amount: 1, ...asked, start, id: `s${film.segments.length + 1}`, source: 'hand' } as Segment] }, seen }
}
const empty: Film = { ...newFilm('f', 'f'), seconds: 20 }
/** How far from how she would be without it, of all that `part` moves. */
const off = (film: Film, bare: Film, part: Part, time: number) => {
  const [a, b] = [film, bare].map(each => momentOf(each, time).driver as Record<string, number>)
  return Math.max(...DRIVEN[part]!.map(name => Math.abs(a[name] - b[name])))
}

test('whatever is put at the playhead is at its fullest there', () => {
  for (const part of ['head', 'body', 'gaze'] as const) {
    for (const kind of KINDS[part]) {
      const { film, seen } = put(empty, part, kind, 5)
      assert.equal(seen, 5, kind)
      const most = Math.max(...[...Array(250).keys()].map(i => off(film, empty, part, 3 + i / 50)))
      // What goes to and fro is asked for as much earlier as the player is late with it.
      const there = off(film, empty, part, swings(kind) ? seen - (SWING_LEADS[part] ?? 0) : seen)
      assert.ok(there > 0.75 * most, `${kind}: ${there} of ${most}`)
    }
  }
})

test('with no room before the playhead it is looked at once it is there', () => {
  const { film, seen } = put(empty, 'head', 'up', 0)
  assert.equal(film.segments[0].start, 0)
  assert.ok(seen > 0.2)
})

test('the one put last is the one seen, whatever was put there before', () => {
  for (const [part, first, second, name, way] of [['head', 'nod', 'turn-left', 'headYaw', -1], ['head', 'shake', 'nod', 'headPitch', -1], ['body', 'lean-left', 'sway', 'bodyLean', 1]] as const) {
    const had = put(empty, part, first, 5)
    const { film, seen } = put(had.film, part, second, had.seen)
    const value = (momentOf(film, seen).driver as Record<string, number>)[name]
    assert.ok(value * way > 0.25, `${second} after ${first}: ${value}`)
  }
})

test('one that begins just after does not hide it either', () => {
  const value = (film: Film, name: string, time: number) => (momentOf(film, time).driver as Record<string, number>)[name]
  const begun = (part: Part, kind: string, start: number, side?: 'L') => ({ ...empty, segments: [{ amount: 1, ...usual(part, kind, start), id: 's1', source: 'auto', ...(side ? { side } : {}) } as Segment] })
  const turned = put(begun('head', 'nod', 0.15), 'head', 'turn-left', 0)
  assert.ok(value(turned.film, 'headYaw', turned.seen) < -0.35)
  const [smiled, alone] = [put(begun('face', 'smile', 0.15), 'face', 'surprised', 0), put(empty, 'face', 'surprised', 0)]
  assert.ok(Math.abs(value(smiled.film, 'eyeSmile', smiled.seen) - value(alone.film, 'eyeSmile', alone.seen)) < 0.1)
  const raised = put(begun('gesture', 'chest', 5.2, 'L'), 'gesture', 'wave', 5)
  assert.equal(value(raised.film, 'handWaveL', raised.seen), 1)
})
