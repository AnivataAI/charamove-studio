import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Pulse } from './pulse.ts'
import type { Phrase } from './draft.ts'
import { behindParts, colour, huesOf, mayStand, twoHues } from './behind.ts'
import { done } from './commands.ts'
import { newFilm } from './document.ts'
import { draftShots } from './shots.ts'
import { partAt, songParts } from './songParts.ts'

/** Bars of two seconds, each so loud. */
const pulse = (louds: readonly number[]): Pulse => ({
  bar: 4, each: 0.5, beats: louds.flatMap((_, bar) => [0, 1, 2, 3].map(beat => bar * 2 + beat / 2)),
  bars: louds.map((loud, bar) => ({ start: bar * 2, end: bar * 2 + 2, beats: [0, 1, 2, 3].map(beat => bar * 2 + beat / 2), loud })),
})
const many = (loud: number, bars: number) => Array.from({ length: bars }, () => loud)
/** Verse, quiet, chorus, verse, chorus. */
const song = pulse([...many(1, 8), ...many(0, 4), ...many(2, 8), ...many(1, 8), ...many(2, 8)])

test('a song goes by its parts, and a bar unlike the others is none', () => {
  assert.deepEqual(songParts(song, 73).map(({ start, end, loud }) => [start, end, loud]), [[0, 16, 1], [16, 24, 0], [24, 40, 2], [40, 56, 1], [56, 73, 2]])
  assert.deepEqual(songParts(pulse([...many(1, 5), 2, ...many(1, 5)]), 22), [{ start: 0, end: 22, loud: 1 }])
  // One too short goes with the one more like it, or else the longer.
  assert.deepEqual(songParts(pulse([...many(0, 5), 1, 1, ...many(2, 5), 1]), 26).map(({ start, end, loud }) => [start, end, loud]).at(-1), [10, 26, 2])
  assert.deepEqual(songParts(null, 9), [{ start: 0, end: 9, loud: 1 }])
  assert.equal(partAt(songParts(song, 72), 23.99).loud, 2)
})

test('the shots go by them: a chorus opens with all of them, and changes sooner', () => {
  const phrases: Phrase[] = Array.from({ length: 24 }, (_, index) => ({ start: index * 3 + 0.2, end: index * 3 + 2.6, loud: -12 }))
  for (let seed = 1; seed <= 20; seed += 1) {
    const shots = draftShots(phrases, { seconds: 72, seed, lively: 1, framings: { whole: 1, waist: 1.7, bust: 2.6, close: 4 }, wide: true, hands: [], pulse: song })
    for (const at of [16, 24, 40, 56]) assert.ok(shots.some(({ start }) => Math.abs(start - at) < 0.001), `${seed}: ${at}`)
    for (const at of [24, 56]) assert.equal(shots.find(({ start }) => Math.abs(start - at) < 0.001)!.kind, 'whole')
    for (const [index, { start, duration }] of shots.entries()) {
      assert.ok(duration > 1.5)
      if (index > 0) assert.ok(Math.abs(shots[index - 1].start + shots[index - 1].duration - start) < 0.001)
    }
    const long = (from: number, to: number) => { const own = shots.filter(({ start }) => start >= from - 0.001 && start < to - 0.001); return (to - from) / own.length }
    assert.ok(long(24, 40) < long(16, 24) + 0.001, `${seed}: ${long(24, 40)} ${long(16, 24)}`)
  }
})

test('the colours of a figure are told, and skin and greys are none', () => {
  const picture = (...parts: [number, number, number, number][]) => new Uint8ClampedArray(parts.flatMap(([r, g, b, count]) => Array.from({ length: count }, () => [r, g, b, 255]).flat()))
  const hues = huesOf(picture([255, 225, 210, 500], [40, 40, 42, 400], [240, 130, 170, 200], [120, 110, 210, 120]))
  assert.equal(hues.length, 2)
  assert.ok(Math.abs(hues[0].hue - 355) < 12 && Math.abs(hues[1].hue - 283) < 12, JSON.stringify(hues))
  assert.deepEqual(twoHues([hues]), hues.map(({ hue }) => hue))
  // Of several figures those there are most of, and a clasp is none; where there is one, or none, there are two all the same.
  assert.deepEqual(twoHues([[{ hue: 340, much: 0.09 }], [{ hue: 100, much: 0.01 }, { hue: 10, much: 0.05 }]]), [340, 285])
  assert.deepEqual(twoHues([[{ hue: 340, much: 0.05 }], [{ hue: 220, much: 0.07 }]]), [220, 340])
  assert.equal(new Set(twoHues([[], []])).size, 2)
  // Every hue is a colour of the screen, as light as the others.
  for (let hue = 0; hue < 360; hue += 15) assert.match(colour(hue, 0.78, 0.1), /^#[0-9a-f]{6}$/)
  assert.equal(colour(0, 1, 0), '#ffffff')
})

test('each part has a backdrop, the same when it comes again, and none where there is another or they were taken out', async () => {
  const film = { ...newFilm('f', 'f'), seconds: 72 }
  const parts = songParts(song, 72)
  assert.ok(mayStand(film))
  const made = done(film, await behindParts(film, parts, [340, 250], 0, id => id), 'hand')
  const behind = made.segments.filter(({ row }) => row === 'backdrop')
  assert.deepEqual(behind.map(({ start, duration }) => [start, start + duration]), parts.map(({ start, end }) => [start, end]))
  assert.deepEqual([behind[0].scene === behind[3].scene, behind[2].scene === behind[4].scene, new Set(behind.map(({ scene }) => scene)).size], [true, true, 3])
  assert.ok(behind.every(({ source }) => source === 'auto') && mayStand(made))
  // Again it is of others, in place of these; back to the first, what there is of scenes is used again.
  const again = done(made, await behindParts(made, parts, [340, 250], 1, id => id), 'hand')
  assert.equal(again.segments.filter(({ row }) => row === 'backdrop').length, 5)
  const back = done(again, await behindParts(again, parts, [340, 250], 0, id => id), 'hand')
  assert.equal(Object.keys(back.scenes!).length, Object.keys(again.scenes!).length)
  const own = done(made, [{ do: 'change', id: behind[0].id, set: { duration: 5 } }], 'hand')
  assert.equal(mayStand(own), false)
  const none = done(done(made, [{ do: 'redo', rows: ['her'], segments: [{ row: 'her', part: 'head', kind: 'nod', start: 1, duration: 1 }] }], 'hand'), behind.map(({ id }) => ({ do: 'remove' as const, id })), 'hand')
  assert.equal(mayStand(none), false)
  assert.equal(mayStand({ ...film, frame: { ...film.frame, background: '#00ff00' } }), false)
})
