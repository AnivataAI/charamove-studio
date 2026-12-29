import type { Film, Segment } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { facesOf } from '../faces.ts'
import { done, Refused } from './commands.ts'
import { curveAt, CURVES } from './curve.ts'
import { CURVE_SINCE, type Curve, newFilm, readFilm, wrongWith } from './document.ts'
import { AT_EASE } from './motion.ts'
import { blinksIn, facesAt, momentOf, peakOf, SWING_LEADS } from './sample.ts'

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

test('the curves of what is there to pick are the same as it', () => {
  const own = { soft: (x: number) => x * x * (3 - 2 * x), crisp: (x: number) => 1 - (1 - x) ** 3, even: (x: number) => x }
  for (const ease of ['soft', 'crisp', 'even'] as const) for (let x = 0; x <= 1; x += 0.01) near(curveAt(CURVES[ease], x), own[ease](x), 1e-9)
  // Its points as far as they may go: it still goes from 0 to 1, and never back in time.
  for (const curve of [[0, 1.5, 0, 1.5], [1, -0.5, 0, 1.5], [1, 0, 1, 0], [0, 0, 1, 1]] as Curve[]) {
    assert.deepEqual([curveAt(curve, 0), curveAt(curve, 1)], [0, 1])
    for (let x = 0; x <= 1; x += 0.01) assert.ok(curveAt(curve, x) > -0.6 && curveAt(curve, x) < 1.6)
  }
})

const PAST: Curve = [0.3, 0, 0.6, 1.5]

test('by a curve a move goes a little past and comes back, both ways', () => {
  // Without her own sway, which is there before and after.
  const own = (f: Film, time: number, name: string) => at(f, time)[name] - at(film(), time)[name]
  const times = (from: number, to: number) => Array.from({ length: Math.round((to - from) * 100) }, (_, index) => from + index / 100)
  const f = film(seg({ part: 'body', kind: 'lean-right', amount: 0.5, start: 1, duration: 4, fadeIn: 1, fadeOut: 1, curve: PAST }))
  assert.ok(Math.max(...times(1, 2).map(time => at(f, time).bodyLean)) > 0.55)
  near(at(f, 3).bodyLean, 0.5, 0.04)
  // Back at rest it goes past that as much, and is still at its end.
  assert.ok(Math.min(...times(4, 5).map(time => own(f, time, 'bodyLean'))) < -0.02)
  near(own(f, 5.1, 'bodyLean'), 0, 0.001)
  let last = at(f, 0.9).bodyLean
  for (const time of times(0.9, 5.2)) {
    assert.ok(Math.abs(at(f, time).bodyLean - last) < 0.03, `${time}`)
    last = at(f, time).bodyLean
  }
})

test('past its end nothing is set to what it cannot be, alone or as one move passes into another', () => {
  const both = ['headYaw', 'headPitch', 'headRoll', 'gazeX', 'gazeY', 'lipCurve', 'browLift']
  const unmoved = new Set<string>(['bangL', 'bangC', 'bangR', 'fhAmp', 'fhSoft', 'rearHairSway', 'soft', 'torsoFollow', 'torsoTurn', 'armY', 'armPos', 'armRaiseL', 'armRaiseR', 'irisScale', 'eyeScaleL', 'eyeScaleR', 'eyeCY', 'eyeCAng', 'mouthScale', 'mouthCY', 'mouthCAng'])
  const fades = { fadeIn: 0.8, fadeOut: 0.8, duration: 2 }
  for (const curve of [PAST, [0, 1.5, 0.2, 1.5], [0.5, -0.5, 0.5, 1.5], [1, -0.5, 1, -0.5]] as Curve[]) {
    const f = film(...(['smile', 'shut', 'surprised', 'angry', 'blush', 'sad'] as const).map((kind, index) => seg({ part: 'face', kind, start: 1 + 2 * index, ...fades, curve })),
      ...(['turn-right', 'up-left', 'tilt-left'] as const).map((kind, index) => seg({ kind, start: 1 + 3 * index, ...fades, curve })),
      ...(['left', 'down'] as const).map((kind, index) => seg({ part: 'gaze', kind, start: 1 + 2 * index, ...fades, curve })),
      ...(['lean-left', 'forward', 'sink'] as const).map((kind, index) => seg({ part: 'body', kind, start: 1 + 3 * index, ...fades, curve })))
    for (let time = 0; time < 15; time += 0.02) {
      const driver = at(f, time)
      for (const [name, value] of Object.entries(driver)) {
        if (typeof value !== 'number') continue
        // What nothing here moves is as it rests.
        if (unmoved.has(name)) {
          assert.equal(value, AT_EASE[name as keyof typeof AT_EASE], name)
          continue
        }
        // Of her body as far as before: her own sway comes over it.
        const least = both.includes(name) ? -1 : name.startsWith('body') ? -1.15 : 0
        assert.ok(value >= least && value <= (name.startsWith('body') ? 1.15 : 1), `${name} ${value} at ${time}`)
      }
      for (const share of facesAt(f, time, () => 1).values()) assert.ok(share >= 0 && share <= 1)
    }
  }
})

test('a film whose moves have a curve is of the version that has it; picking an ease puts it away', () => {
  const add = (more: Partial<Segment>) => ({ do: 'add', segment: seg(more) }) as const
  const of = done(film(), [add({ id: 'a', curve: [0.33333, 0, 0.66667, 1.2] })], 'hand')
  assert.deepEqual([of.version, of.segments[0].curve, done(film(), [add({ ease: 'crisp' })], 'hand').version], [CURVE_SINCE, [0.333, 0, 0.667, 1.2], 1])
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(of)))!.film.segments, of.segments)
  assert.equal(readFilm(JSON.parse(JSON.stringify({ ...of, version: 1 })))!.film.version, CURVE_SINCE)
  const change = (set: object) => done(of, [{ do: 'change', id: 'a', set }], 'hand').segments[0]
  assert.deepEqual([change({ ease: 'soft' }).curve, change({ amount: 0.5 }).curve, change({ curve: PAST }).curve], [undefined, [0.333, 0, 0.667, 1.2], PAST])
  for (const curve of [[0, 0, 1], [-0.1, 0, 1, 1], [0, 0, 1, 1.6], [0, Number.NaN, 1, 1], 'soft']) assert.throws(() => change({ curve }), Refused)
  // A shot, a light and a hand do not come by one.
  for (const other of [{ row: 'camera', part: undefined, kind: 'close' }, { part: 'light', kind: 'warm' }, { part: 'gesture', kind: 'wave' }] as Partial<Segment>[]) assert.throws(() => done(film(), [add({ ...other, curve: PAST })], 'agent'), /curve is for the parts/)
})

test('a beam shuts her eyes over shut lips, blinks no more, and needs a studio that knows it', () => {
  const at = (layers: { role: string }[]) => {
    const film = done({ ...newFilm('a', ''), seconds: 10 }, [{ do: 'add', segment: { row: 'her', part: 'face', kind: 'beam', start: 1, duration: 4 } }], 'hand')
    assert.deepEqual([film.version, blinksIn(film, 1.2, 4.8)], [23, false])
    return momentOf(film, 3, facesOf({ layers, madeFrom: { format: 'livliv' } })).driver as Record<string, number>
  }
  const own = at([])
  assert.deepEqual([own.lidL, own.lidR, own.jaw, own.maniac], [0, 0, 0, 0])
  assert.ok(own.eyeSmile > 0.99 && own.lipCurve > 0.8)
  const drawn = at([{ role: 'eye-squeeze' }])
  assert.ok(drawn.eyeSqueeze > 0.99 && drawn.lidL === 1)
})

test('a mouth of another size opens farther in all that is said, past speaking too, and not where nothing is', () => {
  const said = done({ ...newFilm('a', ''), seconds: 10 }, [{ do: 'add', segment: { row: 'mouth', kind: 'a', start: 2, duration: 0.3, amount: 1 } }, { do: 'add', segment: { row: 'mouth', kind: 'i', start: 2.3, duration: 0.3, amount: 0.5 } }, { do: 'add', segment: { row: 'mouth', kind: 'closed', start: 2.6, duration: 0.3 } }], 'hand')
  const seen = (size: number | undefined, time: number) => momentOf(size === undefined ? said : done(said, [{ do: 'film', set: { mouthSize: size } }], 'hand'), time).driver as Record<string, number>
  assert.equal(said.version, 1)
  assert.equal(done(said, [{ do: 'film', set: { mouthSize: 1.5 } }], 'hand').version, 23)
  assert.deepEqual([seen(undefined, 2.15).mouthScale, seen(1, 2.15), seen(1.5, 0.5).mouthScale, seen(1.5, 2.7).mouthScale], [1, seen(undefined, 2.15), 1, 1])
  assert.ok(seen(1.5, 2.15).mouthScale > 1.4 && seen(1.5, 2.15).jaw <= 0.85)
  // One said softly opens farther before it grows.
  assert.ok(seen(1.5, 2.45).jaw > 1.4 * seen(1, 2.45).jaw && seen(1.5, 2.45).mouthScale === 1)
  assert.ok(seen(0.5, 2.15).jaw < 0.6 * seen(1, 2.15).jaw && seen(0.5, 2.15).mouthScale === 1)
  assert.throws(() => done(said, [{ do: 'film', set: { mouthSize: 1.6 } }], 'hand'), Refused)
})

test('a laugh is all there from its first moment, gives way to what is said, and needs a studio that knows it', () => {
  const faces = facesOf({ layers: [{ role: 'eye-squeeze' }, { role: 'mouth-maniac' }], madeFrom: { format: 'livliv' } })
  const laughing = done({ ...newFilm('a', ''), seconds: 10 }, [{ do: 'add', segment: { row: 'her', part: 'face', kind: 'laugh', start: 1, duration: 4, amount: 0.3, fadeIn: 0.2, fadeOut: 0.2 } }, { do: 'add', segment: { row: 'mouth', kind: 'a', start: 3, duration: 0.5, amount: 1 } }], 'hand')
  const seen = (time: number) => momentOf(laughing, time, faces).driver as Record<string, number>
  assert.deepEqual([seen(0.5).eyeSqueeze, seen(0.5).maniac], [0, 0])
  assert.ok(seen(1.6).eyeSqueeze > 0.99 && seen(1.6).maniac > 0.99 && seen(1.6).accentBlush < 0.1)
  assert.equal(seen(3.25).maniac, 0)
  assert.ok(seen(3.25).eyeSqueeze > 0.99)
  assert.equal(blinksIn(laughing, 1.2, 4.8), false)
  assert.equal(laughing.version, 9)
  // One with no such drawings shuts its own eyes.
  assert.ok((momentOf(laughing, 1.6).driver as Record<string, number>).eyeSqueeze === 0)
})
