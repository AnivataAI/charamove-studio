import type { Film, Part, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isAct } from '../livliv/acts.ts'
import { actionAt, addedAt, lengthFor, seenAt, toSee, usual } from './adding.ts'
import { KINDS, newFilm } from './document.ts'
import { momentOf, SWING_LEADS, swings } from './sample.ts'

const DRIVEN: Partial<Record<Part, string[]>> = { head: ['headYaw', 'headPitch', 'headRoll'], body: ['bodyLean', 'bodyPitch', 'bodyLift', 'armRaiseR'], gaze: ['gazeX', 'gazeY'] }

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
      // How far LivLiv's own go only its player knows (../livliv/acts.test.ts).
      if (isAct(kind)) continue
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

test('one is put after another of its kind that someone put there, and the film gets longer for it', () => {
  const film: Film = { ...empty, seconds: 3.4, action: { clip: 'a', loop: true } }
  const first = put(film, 'head', 'up', 0)
  const second = addedAt(first.film, usual('head', 'down', 0), first.seen)
  assert.deepEqual([second.start, second.seconds], [1.6, 3.4])
  const third = addedAt({ ...first.film, segments: [...first.film.segments, { ...first.film.segments[0], id: 's2', start: 1.6 }] }, usual('head', 'down', 0), second.seen)
  assert.deepEqual([third.start, third.seconds], [3.2, 6.8])
  // Another part goes on beside it.
  assert.ok(addedAt(first.film, usual('body', 'forward', 0), first.seen).start < 0.5)
  // What was made by itself is gone over, and no film gets longer than what is heard in it.
  const auto = { ...first.film, segments: first.film.segments.map(segment => ({ ...segment, source: 'auto' as const })) }
  assert.ok(addedAt(auto, usual('head', 'down', 0), first.seen).start < 0.5)
  const sound: Segment = { id: 'v', row: 'sound', kind: 'voice', media: 'm', start: 0, duration: 1.7, amount: 1, source: 'hand' }
  assert.equal(addedAt({ ...empty, seconds: 1.7, segments: [...first.film.segments, sound] }, usual('head', 'down', 0), 0.4).seconds, 1.7)
})

test('nor does one made by itself that begins right after that hide it', () => {
  const head = (id: string, kind: string, start: number, source: Segment['source']): Segment => ({ id, row: 'her', part: 'head', kind, start, duration: 2, amount: 1, source })
  const film = { ...empty, segments: [head('o', 'up', 0, 'hand'), head('x', 'turn-left', 2.1, 'auto')] }
  const { film: after, seen } = put(film, 'head', 'turn-right', 1)
  assert.ok((momentOf(after, seen).driver as Record<string, number>).headYaw > 0.35)
})

test('a loop gets longer by whole pictures too', () => {
  const film: Film = { ...empty, frame: { ...empty.frame, fps: 24 }, seconds: 17, action: { clip: 'a', loop: true } }
  assert.equal(lengthFor(film, 18), 17)
  assert.equal(lengthFor({ ...film, frame: { ...empty.frame, fps: 30 } }, 18), 20.4)
})

test('an action of the user’s own is put in a film once through', () => {
  const own = (segments: Partial<Segment>[]): Film => ({ ...empty, seconds: 3.4, action: { clip: 'a', loop: true }, segments: segments.map((each, index) => ({ id: `s${index}`, row: 'her', part: 'head', kind: 'up', start: 0, duration: 1, amount: 1, source: 'hand', ...each }) as Segment) })
  const action = own([{ kind: 'left', then: 'hold' }, { start: 2, duration: 5 }, { row: 'mouth', part: undefined, kind: 'a', start: 1, duration: 0.2 }, { start: 3.38 }])
  const first = actionAt({ ...empty, seconds: 5 }, action, 2)
  assert.deepEqual([first.start, first.seconds], [2, 5.4])
  assert.deepEqual(first.segments.map(({ start, duration, then }) => [start, Math.round(duration * 1000) / 1000, then]), [[2, 2, undefined], [4, 1.4, undefined], [3, 0.2, undefined]])
  // Put there again, it comes after itself; what is said there already stays.
  const film = { ...empty, segments: first.segments.map((each, index) => ({ ...each, id: `t${index}`, source: 'hand' }) as Segment) }
  assert.equal(actionAt(film, action, 2.5).start, 5.4)
  const said = { ...empty, segments: [{ id: 'm', row: 'mouth', kind: 'o', start: 0, duration: 9, amount: 1, source: 'auto' } as Segment] }
  assert.equal(actionAt(said, action, 1).segments.length, 2)
  // Nothing of it lies beyond the end, and what is made by itself in the midst of it gives way.
  const heard = { ...said, seconds: 10, segments: [{ id: 'v', row: 'sound', kind: 'voice', media: 'm', start: 0, duration: 10, amount: 1, source: 'hand' } as Segment] }
  const late = actionAt(heard, action, 9)
  assert.ok(late.segments.length > 0 && late.segments.every(({ start, duration }) => start + duration <= 10.0005))
  const auto = (id: string, start: number, more: Partial<Segment> = {}) => ({ id, row: 'her', part: 'head', kind: 'down', start, duration: 1, amount: 1, source: 'auto', ...more }) as Segment
  assert.deepEqual(actionAt({ ...empty, segments: [auto('a', 1), auto('b', 3), auto('c', 5), auto('d', 3, { part: 'body', kind: 'left' })] }, action, 2).steps, [
    { do: 'remove', id: 'b' },
    { do: 'change', id: 'c', set: { start: 5.4, duration: 0.6 }, beside: true },
  ].map(step => ('set' in step ? { ...step, set: { start: 5.4, duration: 6 - 5.4 } } : step)))
})

test('one that is chosen is gone to, unless it is seen already', () => {
  const nod = { id: 'a', row: 'her', part: 'head', kind: 'up', source: 'hand', start: 4, duration: 2, amount: 1 } as Segment
  assert.equal(toSee(nod, 0), seenAt(nod))
  assert.equal(toSee(nod, 4), seenAt(nod), 'just begun, she has not moved')
  assert.equal(toSee(nod, 4.5), null)
  assert.equal(toSee(nod, 6), seenAt(nod), 'at its end it is over')
  const voice = { id: 'b', row: 'sound', kind: 'voice', source: 'hand', start: 3, duration: 5 } as Segment
  assert.equal(toSee(voice, 0), 3)
  assert.equal(toSee(voice, 3), null)
})

test('what is carried to a time begins there, and still after one of its kind that someone put there', () => {
  const asked = usual('face', 'beam', 0)
  assert.equal(addedAt(empty, asked, 5, true).start, 5)
  assert.ok(addedAt(empty, asked, 5).start < 5)
  assert.equal(addedAt(empty, asked, 0, true).start, 0)
  // At the very end there is still something of it to be seen.
  const { start, seen } = addedAt(empty, asked, 20, true)
  assert.ok(start < 19.85 && seen < 20)
  const { film } = put(empty, 'face', 'smile', 5)
  const [had] = film.segments
  assert.ok(addedAt(film, asked, 5.5, true).start >= had.start + had.duration - 1e-6)
})
