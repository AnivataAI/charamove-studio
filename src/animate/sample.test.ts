import type { Film, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newFilm, readFilm, wrongWith } from './document.ts'
import { blinksIn, momentOf, peakOf, SWING_LEADS } from './sample.ts'

let ids = 0
const seg = (over: Partial<Segment>): Segment => ({ id: `t${++ids}`, row: 'her', part: 'head', kind: 'turn-left', start: 1, duration: 2, amount: 1, source: 'hand', ...over })
const film = (...segments: Segment[]): Film => ({ ...newFilm('f', 'f'), seconds: 30, segments })
const at = (f: Film, time: number) => momentOf(f, time).driver as Record<string, number>
const near = (a: number, b: number, by = 0.06) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('a part goes to what is asked, stays and comes back; the same film gives the same moment', () => {
  const f = film(seg({}))
  near(at(f, 0.5).headYaw, 0, 0.15)
  near(at(f, 2).headYaw, -1)
  near(at(f, 3.2).headYaw, 0, 0.15)
  assert.deepEqual(momentOf(f, 2.2), momentOf(film(...f.segments), 2.2))
})

test('one right after another of its part passes into it, and one held stays until then', () => {
  const f = film(seg({}), seg({ kind: 'turn-right', start: 3, duration: 1 }))
  // Never back to the front between them for longer than it takes to pass.
  near(at(f, 2.9).headYaw, -1)
  near(at(f, 3.5).headYaw, 1)
  const held = film(seg({ then: 'hold', duration: 0.5 }), seg({ kind: 'up', start: 6, duration: 1 }))
  near(at(held, 5).headYaw, -1)
  near(at(held, 6.6).headYaw, 0, 0.1)
  near(at(held, 6.6).headPitch, 1, 0.1)
})

test('parts go on at once; a nod is lowest at its peak', () => {
  const nod = seg({ kind: 'nod', amount: 0.5, start: 1, duration: 1, peak: 0.3, fadeIn: 0.01, fadeOut: 0.01 })
  const f = film(nod, seg({ part: 'face', kind: 'smile', amount: 1 }))
  const lowest = [...Array(100).keys()].map(i => 1 + i / 100).reduce((a, b) => (at(f, a).headPitch <= at(f, b).headPitch ? a : b))
  // Asked for as much earlier as the player is late.
  near(lowest + 0.05 + SWING_LEADS.head!, peakOf(nod), 0.03)
  assert.ok(at(f, 2).eyeSmile > 0.8)
})

test('lips are shut before an m is heard and until it bursts, whatever its loudness; at rest in a pause', () => {
  const say = (kind: string, start: number, duration: number, amount = 0.8) => seg({ row: 'mouth', part: undefined, kind, start, duration, amount })
  const f = film(say('a', 1, 0.2), say('closed', 1.2, 0.1, 0.1), say('a', 1.3, 0.2), say('o', 3, 0.2))
  assert.equal(at(f, 1.1).mouthSeal, 0)
  for (const time of [1.16, 1.2, 1.28]) assert.deepEqual([at(f, time).mouthSeal, at(f, time).jaw], [1, 0])
  assert.ok(at(f, 1.35).jaw > 0.3)
  assert.equal(at(f, 2.2).jaw, 0)
  assert.ok(at(f, 2.9).mouthRound > 0)
  // Surprised, but talking: the mouth is what is said.
  const both = film(...f.segments, seg({ part: 'face', kind: 'surprised', start: 0, duration: 10 }))
  assert.equal(at(both, 1.25).jaw, 0)
  assert.ok(at(both, 8).jaw > 0.3)
})

test('a hand is lowered before another gesture raises it', () => {
  const hand = (kind: string, start: number, duration: number) => seg({ part: 'gesture', kind, side: 'L', start, duration })
  const f = film(hand('wave', 1, 3), hand('chin', 3, 2))
  assert.deepEqual([at(f, 2).handWaveL, at(f, 2.8).handWaveL, at(f, 2.8).handChinL, at(f, 3.1).handChinL, at(f, 4.8).handChinL], [1, 0, 0, 1, 0])
  assert.equal(at(f, 2).handWaveR, 0)
})

test('blinks are the seed’s, none near one put by hand or while the eyes are shut', () => {
  const blinks = (f: Film) => [...Array(3000).keys()].map(i => i / 100).filter(t => blinksIn(f, t - 0.01, t))
  const [own, shut] = [blinks(film()), blinks(film(seg({ part: 'face', kind: 'shut', start: 0, duration: 30, amount: 1 })))]
  assert.ok(own.length > 4 && own.length < 12)
  assert.deepEqual(blinks({ ...film(), seed: 1 }), own)
  assert.notDeepEqual(blinks({ ...film(), seed: 2 }), own)
  assert.ok(shut.length <= 1)
})

test('a film is read back with what is not sound left out, and what is not known kept', () => {
  const f = { ...film(seg({ id: 'ok' }), { ...seg({ id: 'later' }), glow: 3 } as Segment, seg({ id: 'bad', kind: 'fly' }), seg({ id: 'ok' }), seg({ id: 'none', row: 'sound', part: undefined, kind: 'voice', media: 'm9' })), more: { kept: true } }
  const read = readFilm(JSON.parse(JSON.stringify(f)))!
  assert.deepEqual([read.lost, read.film.segments.map(({ id }) => id)], [3, ['ok', 'later']])
  assert.deepEqual([(read.film as unknown as typeof f).more, (read.film.segments[1] as unknown as { glow: number }).glow], [{ kept: true }, 3])
  assert.equal(readFilm({ format: 'other' }), null)
  assert.match(wrongWith(seg({ duration: Number.NaN }), film())!, /duration/)
})
