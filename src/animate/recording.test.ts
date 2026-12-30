import type { Film, Segment } from './document.ts'
import type { Curve, Recording } from './recording.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { facesOf } from '../faces.ts'
import { changedFrom } from './changes.ts'
import { done } from './commands.ts'
import { newFilm, readFilm, wrongWith } from './document.ts'
import { FilmStore } from './filmStore.ts'
import { partOf } from './lines.ts'
import { lengthFor, recordedAt, RECORDED_RATE, wrongRecording } from './recording.ts'
import { blinksIn, facesAt, heldAt, momentOf, quietAt } from './sample.ts'

/** Ten seconds in which each curve is what `of` says at its time. */
const recording = (of: Partial<Record<Curve, (time: number) => number>>, blinks: number[] = [], seconds = 10): Recording => ({
  name: 'me.mov', seconds, blinks,
  curves: Object.fromEntries(Object.entries(of).map(([curve, value]) => [curve, Array.from({ length: lengthFor(seconds) }, (_, index) => Math.round(value(index / RECORDED_RATE) * 1000))])),
})
let ids = 0
const seg = (over: Partial<Segment>): Segment => ({ id: `t${++ids}`, row: 'her', part: 'performance', kind: 'recorded', recording: 'r1', start: 5, duration: 10, amount: 1, source: 'hand', ...over })
const film = (recorded: Recording, ...segments: Segment[]): Film => ({ ...newFilm('f', 'f'), seconds: 30, recordings: { r1: recorded }, segments })
const at = (f: Film, time: number) => momentOf(f, time).driver as Record<string, number>
const near = (a: number, b: number, by = 0.03) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`)

const plain = recording({ headYaw: () => 0.5, headPitch: () => -0.3, lipCurve: () => 0.4, jaw: () => 0.6, gazeX: () => 0.4, lidL: () => 0.5, browLift: time => time / 10 }, [2, 4])

test('she does what was recorded, no more and no less, from where it is put', () => {
  const f = film(plain, seg({}))
  assert.equal(wrongRecording(plain), null)
  for (const [name, value] of Object.entries({ headYaw: 0.5, headPitch: -0.3, headRoll: 0, lipCurve: 0.4, jaw: 0.6, gazeX: 0.4, lidL: 0.5, lidR: 1, browLift: 0.5 })) near(at(f, 10)[name], value, name === 'browLift' ? 0.01 : 1e-9)
  // Asked for a little ahead of it, as the player is that late.
  assert.ok(at(f, 10).browLift > 0.5)
  // From two seconds in; twice as far; hardly at all, and shut eyes are shut all the same.
  near(at(film(plain, seg({ into: 2, duration: 8 })), 10).browLift, 0.71)
  near(at(film(plain, seg({ amount: 2 })), 10).headYaw, 1, 0.31)
  near(at(film(plain, seg({ amount: 2 })), 10).jaw, 1)
  near(at(film(plain, seg({ amount: 0.5 })), 10).jaw, 0.3)
  near(at(film(plain, seg({ amount: 0.5 })), 10).lidL, 0.5)
  assert.deepEqual(momentOf(film(plain, seg({ amount: 0 })), 10).driver.lidL, 1)
  // Before it and after it she is as she would be without.
  const bare = film(plain)
  assert.deepEqual(momentOf(f, 4), momentOf(bare, 4))
  assert.deepEqual(momentOf(f, 16), momentOf(bare, 16))
})

test('her own blinks give way to those that were recorded', () => {
  const f = film(plain, seg({}))
  const shut = (g: Film) => Array.from({ length: 30 * 60 }, (_, step) => step / 60).filter(time => blinksIn(g, time - 1 / 60, time))
  const during = (times: number[]) => times.filter(time => time > 4.6 && time < 15)
  assert.equal(during(shut(f)).length, 2)
  near(during(shut(f))[0], 7 - 5 / 60, 0.02)
  near(during(shut(f))[1], 9 - 5 / 60, 0.02)
  assert.deepEqual(shut(f).filter(time => time > 16), shut(film(plain)).filter(time => time > 16))
  // One cut off goes; one put there by hand stays, and one made by itself does not.
  assert.equal(during(shut(film(plain, seg({ into: 3, duration: 7 })))).filter(time => time < 12).length, 1)
  assert.equal(during(shut(film(plain, seg({}), seg({ part: 'face', kind: 'blink', recording: undefined, start: 12, duration: 0.3 })))).length, 3)
  assert.equal(during(shut(film(plain, seg({}), seg({ part: 'face', kind: 'blink', recording: undefined, start: 12, duration: 0.3, source: 'auto' })))).length, 2)
})

test('what was made by itself gives way to it; what is put there goes over it, in what it is for', () => {
  const turn = { part: 'head', kind: 'turn-left', recording: undefined, start: 8, duration: 4 } as const
  near(at(film(plain, seg({}), seg({ ...turn, source: 'auto' })), 10).headYaw, 0.5)
  const put = film(plain, seg({}), seg(turn))
  near(at(put, 10).headYaw, -1, 0.08)
  near(at(put, 10).headPitch, -0.3)
  near(at(put, 13).headYaw, 0.5)
  near(at(film(plain, seg({}), seg({ ...turn, source: 'auto', locked: true })), 10).headYaw, -1, 0.08)
  // A smile over someone talking does not shut the mouth.
  const smile = film(plain, seg({}), seg({ part: 'face', kind: 'smile', recording: undefined, start: 8, duration: 4 }))
  near(at(smile, 10).jaw, 0.6)
  assert.ok(at(smile, 10).lipCurve > 0.6)
  // One held from before it is over once it begins, and one held within it stays.
  near(at(film(plain, seg({}), seg({ ...turn, start: 1, duration: 1, then: 'hold' })), 10).headYaw, 0.5)
  near(at(film(plain, seg({}), seg({ ...turn, start: 7, duration: 1, then: 'hold' })), 14).headYaw, -1, 0.08)
  // Lights, hands and how she leans are as they are.
  near(at(film(plain, seg({}), seg({ part: 'body', kind: 'lean-left', recording: undefined, start: 8, duration: 4, source: 'auto' })), 10).bodyLean, -1, 0.08)
})

test('where something is said the voice shapes the mouth, unless the recorded one is to', () => {
  const said = { row: 'mouth', part: undefined, kind: 'u', recording: undefined, start: 9, duration: 1 } as const
  const voice = film(plain, seg({}), seg(said))
  assert.equal(at(voice, 9.5).mouthRound, at(film(plain, seg(said)), 9.5).mouthRound)
  assert.ok(at(voice, 9.5).mouthRound > 0.7)
  near(at(voice, 9.5).lipCurve, 0.4)
  near(at(voice, 13).jaw, 0.6)
  assert.equal(momentOf(voice, 9.5).mouth, 'u')
  const own = film(plain, seg({ mouth: 'own' }), seg(said))
  near(at(own, 9.5).jaw, 0.6)
  near(at(own, 9.5).mouthRound, 0)
  assert.equal(momentOf(own, 9.5).mouth, null)
})

test('nothing jumps: where it begins and ends, where no face was seen, and where one follows another', () => {
  const gone = recording({ headYaw: () => 0.8, jaw: () => 0.5, here: time => Math.max(0, Math.min(1, Math.abs(time - 5) - 1)) })
  const films = [
    film(plain, seg({})), film(gone, seg({})), film(gone, seg({ duration: 5 }), seg({ start: 10, duration: 5, into: 5, amount: 0.4 })),
    film(gone, seg({}), seg({ part: 'head', kind: 'turn-left', recording: undefined, start: 1, duration: 2, then: 'hold' }), seg({ part: 'head', kind: 'up', recording: undefined, start: 9, duration: 1, then: 'hold' }), seg({ part: 'face', kind: 'smile', recording: undefined, start: 3, duration: 5, source: 'auto' }), seg({ part: 'face', kind: 'angry', recording: undefined, start: 4, duration: 4 })),
  ]
  for (const [index, f] of films.entries()) for (let time = 0; time < 20; time += 1 / 60) {
    const [a, b] = [at(f, time), at(f, time + 1 / 60)]
    for (const name of ['headYaw', 'headPitch', 'jaw', 'lipCurve', 'eyeSmile', 'lidL', 'gazeX', 'browLift']) assert.ok(Math.abs(a[name] - b[name]) < 0.16, `${index}: ${name} jumps at ${time}: ${a[name]} to ${b[name]}`)
  }
  near(at(films[1], 10).headYaw, 0, 0.15)
})

test('one whose smile is a picture smiles as recorded, and not as was made for her', () => {
  const faces = (g: Film, time: number) => facesAt(g, time, ({ kind, amount }) => (kind === 'smile' && amount < 0.75 ? 0.5 : 1))
  const sad = { part: 'face', kind: 'sad', recording: undefined, start: 7, duration: 5 } as const
  near(faces(film(plain, seg({})), 10).get('smile')!, 0.2)
  assert.equal(faces(film(plain), 10).size, 0)
  near(faces(film(plain, seg({}), seg({ ...sad, source: 'auto' })), 10).get('sad')!, 0)
  const put = faces(film(plain, seg({}), seg(sad)), 10)
  assert.deepEqual([put.get('sad'), put.get('smile')], [1, 0])
})

test('one take passes into another, though no face is seen at first in the later one', () => {
  const [one, late] = [recording({ headYaw: () => 0.8, jaw: () => 0.8 }), recording({ headYaw: () => -0.5, here: time => Math.max(0, Math.min(1, time - 2)) })]
  const segments = [seg({ start: 2, duration: 6, mouth: 'own' }), seg({ start: 8, duration: 8, recording: 'r2' })]
  const f: Film = { ...film(one, ...segments), recordings: { r1: one, r2: late } }
  for (let time = 0; time < 20; time += 1 / 60) for (const name of ['headYaw', 'jaw']) assert.ok(Math.abs(at(f, time)[name] - at(f, time + 1 / 60)[name]) < 0.16, `${name} jumps at ${time}`)
  near(at(f, 9.5).headYaw, 0, 0.15)
  near(at(f, 13).headYaw, -0.5)
  // Split where a face is half seen, it is as it was.
  const half = film(recording({ headYaw: () => 0.8, here: () => 0.6 }), seg({ id: 'p' }))
  const two = done(half, [{ do: 'split', id: 'p', at: 9 }], 'hand')
  for (let time = 7; time < 11; time += 0.05) near(at(two, time).headYaw, at(half, time).headYaw, 1e-3)
})

test('nothing jumps where a move that is put there is followed by one that is not, or by one that is held', () => {
  const move = (over: Partial<Segment>) => seg({ part: 'head', recording: undefined, ...over })
  const left = { kind: 'turn-left', start: 8, duration: 2 }
  const films = [
    film(plain, seg({}), move(left), move({ kind: 'up', start: 10, duration: 2, source: 'auto' })),
    film(plain, seg({}), move(left), move({ kind: 'up', start: 10, duration: 2, then: 'hold' })),
    film(plain, seg({}), move({ ...left, then: 'hold' }), move({ kind: 'up', start: 12, duration: 2, source: 'auto' })),
    film(plain, seg({}), move({ ...left, start: 3, then: 'hold' }), move({ kind: 'up', start: 10, duration: 2 })),
  ]
  for (const [index, f] of films.entries()) for (let time = 0; time < 20; time += 1 / 60) for (const name of ['headYaw', 'headPitch']) {
    const [a, b] = [at(f, time)[name], at(f, time + 1 / 60)[name]]
    assert.ok(Math.abs(a - b) < 0.16, `${index}: ${name} jumps at ${time}: ${a} to ${b}`)
  }
  // One held goes on over what was made by itself.
  near(at(films[2], 13).headYaw, -1, 0.08)
  // The mouth passes from what was recorded to what is said.
  const loud = film(recording({ jaw: () => 0.8 }), seg({}), seg({ row: 'mouth', part: undefined, kind: 'a', recording: undefined, start: 10, duration: 0.3 }))
  for (let time = 8; time < 9.6; time += 1 / 60) assert.ok(Math.abs(at(loud, time).jaw - at(loud, time + 1 / 60).jaw) < 0.16, `the mouth jumps at ${time}`)
})

test('she shuts her eyes by herself where no face was seen, and as recorded under what gives way', () => {
  const during = (g: Film) => Array.from({ length: 30 * 60 }, (_, step) => step / 60).filter(time => time > 5.5 && time < 14.5 && blinksIn(g, time - 1 / 60, time)).length
  const bare = film(plain)
  assert.ok(during(bare) > 0)
  assert.equal(during(film(recording({ here: time => (time > 0.3 && time < 9.7 ? 0 : 1) }), seg({}))), during(bare))
  assert.equal(during(film(plain, seg({ amount: 0 }))), during(bare))
  const shut = { part: 'face', kind: 'shut', recording: undefined, start: 6, duration: 4 } as const
  assert.equal(during(film(plain, seg({}), seg({ ...shut, source: 'auto' }))), 2)
  assert.equal(during(film(plain, seg({}), seg(shut))), 0)
})

test('it is cut, split and kept as sounds are, and a change is seen no sooner than it is said to be', () => {
  const f = film(plain, seg({ id: 'p' }))
  const two = done(f, [{ do: 'split', id: 'p', at: 8 }], 'hand')
  assert.deepEqual(two.segments.map(({ start, duration, into = 0 }) => [start, duration, into]), [[5, 3, 0], [8, 7, 3]])
  near(at(two, 11).browLift, at(f, 11).browLift, 0.001)
  assert.throws(() => done(f, [{ do: 'change', id: 'p', set: { into: 3 } }], 'hand'), /within the 10 seconds/)
  assert.match(wrongWith(seg({ recording: 'r2' }), f)!, /recording must name/)
  assert.match(wrongWith(seg({ recording: 'toString' }), f)!, /recording must name/)
  assert.match(wrongWith(seg({ recording: ['r1'] as never }), f)!, /recording must name/)
  assert.match(wrongWith(seg({ then: 'hold' }), f)!, /not held/)
  assert.match(wrongWith(seg({ amount: 2.1 }), f)!, /0 to 2/)
  assert.match(wrongWith(seg({ part: 'head', kind: 'nod' }), f)!, /for the part performance/)
  assert.throws(() => done(f, [{ do: 'recording', id: 'r1', recording: plain }], 'hand'), /already/)
  assert.throws(() => done(f, [{ do: 'recording', id: 'r2', recording: { ...plain, curves: { jaw: [1, 2] } } }], 'hand'), /jaw is no curve/)
  for (const after of [film(plain, seg({ id: 'p', start: 6 })), film(plain, seg({ id: 'p', amount: 0.5 })), film(plain, seg({ id: 'p' }), seg({ part: 'face', kind: 'blink', recording: undefined, start: 12, duration: 0.3 })), film(plain)]) {
    const from = changedFrom(f, after)
    assert.ok(from > 0 && from < Infinity)
    for (let time = 0; time < from; time += 1 / 60) {
      assert.deepEqual(momentOf(f, time), momentOf(after, time), `at ${time}, said ${from}`)
      assert.equal(blinksIn(f, time - 1 / 60, time), blinksIn(after, time - 1 / 60, time), `blink at ${time}, said ${from}`)
    }
  }
})

test('a film is read back with what was recorded, and without what is no longer used or is broken', () => {
  const f = done({ ...newFilm('f', 'f'), seconds: 30 }, [{ do: 'recording', id: 'r1', recording: plain }, { do: 'recording', id: 'r2', recording: plain }, { do: 'add', segment: { row: 'her', part: 'performance', kind: 'recorded', recording: 'r1', start: 0, duration: 10 } }], 'hand')
  assert.equal(f.version, 11)
  const back = readFilm(JSON.parse(JSON.stringify(f)))!
  assert.deepEqual([Object.keys(back.film.recordings!), back.lost], [['r1'], 0])
  assert.deepEqual(momentOf(back.film, 5), momentOf(f, 5))
  const broken = readFilm({ ...f, recordings: { r1: { ...plain, blinks: [3, 1] } } })!
  assert.deepEqual([broken.film.recordings, broken.lost], [undefined, 1])
})

test('a laugh that is put there goes over it, and one that was made by itself does not', () => {
  const faces = facesOf({ layers: [{ role: 'eye-squeeze' }, { role: 'mouth-maniac' }], madeFrom: { format: 'livliv' } })
  const laughing = (source: Segment['source'], ...more: Segment[]) => {
    const f = film(plain, seg({}), seg({ part: 'face', kind: 'laugh', recording: undefined, start: 8, duration: 4, source }), ...more)
    return (time: number) => momentOf(f, time, faces).driver as Record<string, number>
  }
  const put = laughing('hand')(10)
  near(put.eyeSqueeze, 1, 1e-6)
  near(put.maniac, 1, 1e-6)
  near(put.headYaw, 0.5, 1e-6)
  const made = laughing('auto')(10)
  assert.deepEqual([made.eyeSqueeze, made.maniac], [0, 0])
  near(made.jaw, 0.6, 1e-6)
  // A drawn mouth is no mouth to speak with.
  const said = laughing('hand', { id: 'm1', row: 'mouth', kind: 'a', start: 9.8, duration: 0.5, amount: 1, source: 'auto' })(10)
  assert.deepEqual([said.maniac, said.eyeSqueeze > 0.99], [0, true])
})

test('two who record are not in each other’s way, and what one takes back leaves the other’s', () => {
  const store = new FilmStore({ ...newFilm('f', 'f'), seconds: 30 })
  const take = (id: string, start: number) => [{ do: 'recording', id, recording: plain }, { do: 'add', segment: { id: `s_${id}`, row: 'her', part: 'performance', kind: 'recorded', recording: id, start, duration: 10 } }] as const
  store.perform(take('r1', 0), { by: { source: 'agent', id: 1 }, label: 'performance' })
  store.perform(take('r2', 15), { by: { source: 'hand' }, label: 'performance', read: 1 })
  store.undoOwn({ source: 'agent', id: 1 })
  assert.deepEqual(store.film.segments.map(({ id }) => id), ['s_r2'])
  store.undoOwn({ source: 'agent', id: 1 }, true)
  assert.deepEqual(store.film.segments.map(({ id }) => id).sort(), ['s_r1', 's_r2'])
  near(at(store.film, 5).headYaw, 0.5)
})

test('in a line of dialogue it goes on from where the line begins', () => {
  const voice = seg({ id: 'v', row: 'sound', part: undefined, recording: undefined, kind: 'voice', media: 'm', start: 7, duration: 4 })
  const f: Film = { ...film(plain, seg({ start: 6.9, duration: 8 }), voice), action: { clip: 'a', loop: false, lines: { language: 'zh', writes: 'cues' } } }
  const [part] = partOf(f, voice).segments
  assert.deepEqual([part.start, part.duration, part.into], [0, 4, 0.1])
})

test('what is known of it goes evenly from one to the next, and stays as it is beyond its ends', () => {
  const r = recording({ jaw: time => time / 10 })
  near(recordedAt(r, 'jaw', 5.017), 0.5017, 0.001)
  assert.deepEqual([recordedAt(r, 'jaw', -1), recordedAt(r, 'jaw', 99), recordedAt(r, 'lidL', 3), recordedAt(r, 'here', 3)], [0, 1, 1, 1])
})

test('a face that was held together with others is not drawn into it either', () => {
  const f = film(plain, seg({}), seg({ part: 'face', kind: 'blush', recording: undefined, start: 1, duration: 1, then: 'hold', together: true }))
  const drawn = (time: number) => facesAt(f, time, () => 1).get('blush') ?? 0
  near(drawn(4), 1)
  near(drawn(10), 0)
})

test('what was held before it began is over then, what goes along with others and what is written too', () => {
  const held = (over: Partial<Segment>) => seg({ part: 'head', kind: 'tilt-left', recording: undefined, start: 1, duration: 1, then: 'hold', ...over })
  const turned = recording({ headRoll: () => 0.3 })
  for (const each of [held({}), held({ together: true }), held({ part: 'motion', kind: 'curves', values: { tilt: -0.8 } })]) {
    near(at(film(turned, seg({}), each), 10).headRoll, at(film(turned, seg({})), 10).headRoll, 1e-9)
    // It is there before, and what is put over it is.
    assert.ok(Math.abs(at(film(turned, seg({}), each), 4).headRoll) > 0.5)
    assert.ok(Math.abs(at(film(turned, seg({}), { ...each, start: 7 }), 10).headRoll - 0.3) > 0.5)
  }
})

test('what is recorded has the mouth, and the curves under it hold nothing', () => {
  const jaw = recording({ jaw: () => 0.6, here: () => 1 })
  const raised = seg({ part: 'motion', kind: 'curves', start: 0, duration: 1, fadeIn: 0, fadeOut: 0, values: { up: 0.8 }, then: 'hold' })
  const f = film(jaw, raised, seg({ start: 5, duration: 10 }))
  assert.deepEqual([quietAt(f, 3), heldAt(f, 3).get('headPitch')], [1, 1])
  assert.ok(quietAt(f, 10) < 1e-6 && (heldAt(f, 10).get('headPitch') ?? 0) < 1e-6)
})
