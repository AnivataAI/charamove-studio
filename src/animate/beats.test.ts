import type { Asked } from './commands.ts'
import type { Beats } from './beats.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findBeats } from './beats.ts'
import { offBeat } from './checking.ts'
import { done } from './commands.ts'
import { newFilm, readFilm } from './document.ts'
import { draft } from './draft.ts'
import { FilmStore } from './filmStore.ts'
import { BEAT_FIXES, mendable, mended, nearest, partsOf, pulseOf, withMusic } from './pulse.ts'
import { chances, NOD_PEAK } from './sample.ts'
import { draftShots } from './shots.ts'

const RATE = 24000

/** A drum on every beat, a low one and another chord where a bar of `bar` begins, `loudAt` how loud. */
function played(times: readonly number[], bar: number, seconds: number, loudAt: (time: number) => number = () => 1): Float32Array {
  const made = new Float32Array(Math.round(seconds * RATE))
  const chance = chances(5)
  for (const [index, time] of times.entries()) {
    const [from, opens, next] = [Math.round(time * RATE), index % bar === 0, times[index + 1] ?? time + 0.5]
    const root = 220 * 2 ** ([0, 5, 7, 3][Math.floor(index / bar) % 4] / 12)
    for (let at = 0; at < (next - time) * RATE && from + at < made.length; at += 1) {
      const t = at / RATE
      const noise = (chance() * 2 - 1) * Math.exp(-t / 0.02) * 0.3
      const drum = opens ? Math.sin(2 * Math.PI * 60 * t) * Math.exp(-t / 0.08) * 0.8 : 0
      made[from + at] += loudAt(time) * (noise + drum + 0.08 * Math.sin(2 * Math.PI * root * t) + 0.06 * Math.sin(2 * Math.PI * root * 1.5 * t))
    }
  }
  return made
}
const every = (each: number, from: number, to: number) => Array.from({ length: Math.floor((to - from) / each) }, (_, index) => from + index * each)

test('beats are found where they are, with their bars and how loud those are', () => {
  for (const [each, bar] of [[60 / 140, 4], [0.6, 3]] as const) {
    const times = every(each, 0.4, 40)
    const found = findBeats(played(times, bar, 41, time => (time > 0.4 + each * bar * 8 ? 1 : 0.2)), RATE)!
    assert.equal(found.bar, bar)
    const inside = found.at.filter(at => at > 1 && at < 39)
    for (const at of inside) assert.ok(Math.abs(nearest(times, at, 1)! - at) < 0.02, `${at}`)
    assert.ok(Math.abs(inside.length - times.filter(at => at > 1 && at < 39).length) <= 1)
    assert.equal(Math.abs(Math.round((found.at[found.first] - 0.4) / each) % bar), 0)
    assert.deepEqual([found.loud[2], found.loud[12]], [0, 2])
  }
})

test('music that goes slower and faster is followed; what is no music has no beats', () => {
  const times: number[] = []
  for (let at = 0.5; at < 50; at += 0.5 * (1 + 0.06 * Math.sin(at / 8))) times.push(at)
  const found = findBeats(played(times, 4, 51), RATE)!
  const near = found.at.filter(at => nearest(times, at, 0.07) !== null).length / found.at.length
  assert.ok(near > 0.9, `${near}`)
  const chance = chances(3)
  assert.equal(findBeats(Float32Array.from({ length: 20 * RATE }, () => chance() * 0.4 - 0.2), RATE), null)
  assert.equal(findBeats(new Float32Array(20 * RATE), RATE), null)
  assert.equal(findBeats(new Float32Array(RATE), RATE), null)
  // Struck at any time, as steps or a door are.
  const struck: number[] = []
  for (let at = 0.3; at < 30; at += 0.25 + 1.1 * chance()) struck.push(at)
  assert.equal(findBeats(played(struck, 4, 31), RATE), null)
})

const beats: Beats = { at: every(0.5, 0.2, 40.2), bar: 4, first: 1, loud: Array.from({ length: 20 }, (_, index) => (index < 8 ? 0 : index < 12 ? 1 : 2)) }
const SOUND = { hash: 'a'.repeat(64), ext: 'wav', name: 'm', kind: 'sound' as const, bytes: 1, seconds: 41 }
function film(own: Partial<Asked> = {}): Film {
  return done({ ...newFilm('f', 'f'), seconds: 44, media: { m1: { ...SOUND, beats } } }, [{ do: 'add', segment: { row: 'sound', kind: 'backing', start: 0, duration: 41, media: 'm1', ...own } }], 'hand')
}

test('beats go where their sound is put, and only so far as it is heard', () => {
  const pulse = pulseOf(film({ start: 2, into: 1, duration: 10 }))!
  assert.ok(Math.abs(pulse.beats[0] - 2.2) < 1e-9)
  assert.ok(pulse.beats.at(-1)! < 12 && pulse.beats.at(-1)! >= 11.4)
  assert.ok(Math.abs(pulse.bars[0].start - 3.7) < 1e-9, `${pulse.bars[0].start}`)
  assert.equal(pulseOf({ ...film(), media: { m1: { ...SOUND, beats: null } } }), null)
  assert.equal(pulseOf(newFilm('f', 'f')), null)
  // Cut in two and one half moved on, each has its own.
  const one = film()
  const cut = done(one, [{ do: 'split', id: one.segments[0].id, at: 20 }], 'hand')
  const moved = done(cut, [{ do: 'change', id: cut.segments[1].id, set: { start: 22 } }], 'hand')
  assert.ok(pulseOf(moved)!.beats.every(at => at < 20 || at >= 22))
  assert.ok(nearest(pulseOf(moved)!.beats, 22.2, 0.001) !== null)
})

test('what was heard wrong is put right by one step, and that is undone by who did it', () => {
  const next = mended(beats, 'next')
  assert.deepEqual([next.first, next.at === beats.at], [2, true])
  assert.equal((['next', 'next', 'next', 'next'] as const).reduce((now, fix) => mended(now, fix), beats).first, 1)
  const half = mended(beats, 'half')
  assert.ok(Math.abs(half.at[0] - 0.45) < 0.002)
  assert.deepEqual(mended(half, 'half').at.slice(0, 5), beats.at.slice(0, 5).map(at => Math.round(at * 1000) / 1000))
  const slower = mended(beats, 'slower')
  assert.ok(Math.abs(slower.at[slower.first] - beats.at[1]) < 1e-9)
  const twice = mended(slower, 'twice')
  assert.ok(Math.abs(twice.at[1] - twice.at[0] - 0.5) < 0.002)
  // The loud part is where it was, however bars are counted.
  for (const fix of BEAT_FIXES) {
    if (!mendable(beats, fix)) continue
    const now = pulseOf({ ...film(), media: { m1: { ...SOUND, beats: mended(beats, fix) } } })!
    assert.deepEqual([now.bars.find(({ start }) => start > 10)!.loud, now.bars.find(({ start }) => start > 32)!.loud], [0, 2], fix)
  }
  assert.throws(() => done(film(), [{ do: 'beats', media: 'm1', fix: 'four' }], 'hand'), /so already/)
  assert.throws(() => done({ ...film(), media: { m1: SOUND } }, [{ do: 'beats', media: 'm1', fix: 'next' }], 'hand'), /no beats/)

  const [agent, hand] = [{ source: 'agent' as const, id: 1 }, { source: 'hand' as const }]
  const store = new FilmStore(film())
  store.perform([{ do: 'beats', media: 'm1', fix: 'next' }], { by: agent, label: 'beats' })
  store.perform([{ do: 'film', set: { name: 'other' } }], { by: hand, label: 'name' })
  store.undoOwn(agent)
  assert.deepEqual([store.film.media.m1.beats!.first, store.film.name], [1, 'other'])
  store.perform([{ do: 'beats', media: 'm1', fix: 'next' }], { by: agent, label: 'beats' })
  store.perform([{ do: 'beats', media: 'm1', fix: 'half' }], { by: hand, label: 'beats' })
  assert.throws(() => store.undoOwn(agent), /conflict/)
})

test('beats are kept with the film, and what is none is not', () => {
  const kept = (own: unknown) => readFilm(JSON.parse(JSON.stringify({ ...film(), media: { m1: { ...SOUND, beats: own } } })))!.film.media.m1
  assert.deepEqual(kept(beats).beats, beats)
  assert.equal(kept(null).beats, null)
  for (const wrong of [undefined, 5, {}, { ...beats, at: [1, 0.5] }, { ...beats, at: [1, 'x'] }, { ...beats, first: 4 }, { ...beats, bar: 7 }, { ...beats, loud: [9] }]) assert.equal('beats' in kept(wrong), false, JSON.stringify(wrong))
})

const phrases = [{ start: 9, end: 13, loud: -20 }, { start: 13.6, end: 17, loud: -18 }, { start: 17.5, end: 21, loud: -19 }, { start: 21.4, end: 25.5, loud: -12 }, { start: 26, end: 30, loud: -10 }]

test('with music she goes with its beats, farther where it is louder, and not all along', () => {
  const pulse = pulseOf(film())!
  let [swayed, bars] = [0, 0]
  for (let seed = 1; seed <= 40; seed += 1) {
    const all = withMusic(phrases, pulse, 44)
    assert.ok(all.some(({ start }) => start < 2) && all.some(({ start }) => start > 30), 'the music by itself is moved to')
    const made = draft(all, { seconds: 44, seed, lively: 1, gestures: { L: ['wave'], R: ['point'] } as never, pulse })
    const sways = made.filter(({ kind }) => kind === 'sway')
    for (const { start, duration, repeat } of sways) {
      const each = duration / repeat!
      for (let time = 0; time < repeat!; time += 1) for (const way of [0.25, 0.75]) assert.ok(nearest(pulse.beats, start + (time + way) * each, 0.03) !== null, `${seed} sway ${start}`)
    }
    for (const { start, duration, repeat = 1 } of made.filter(({ kind }) => kind === 'nod')) for (let time = 0; time < repeat; time += 1) assert.ok(nearest(pulse.beats, start + (time + NOD_PEAK) * duration / repeat, 0.03) !== null, `${seed} nod ${start}`)
    for (const { start, side } of made.filter(({ part }) => part === 'gesture')) assert.ok(side && start >= 0)
    const mean = (from: number, to: number) => { const own = sways.filter(({ start }) => start >= from && start < to); return own.reduce((sum, { amount }) => sum + amount!, 0) / own.length }
    if (sways.some(({ start }) => start < 15) && sways.some(({ start }) => start > 25)) assert.ok(mean(25, 44) > mean(0, 15))
    swayed += sways.reduce((sum, { duration }) => sum + duration, 0)
    bars += 40
    // Her body does one thing at a time, and all of it is in the film.
    const body = made.filter(({ part }) => part === 'body').sort((a, b) => a.start - b.start)
    for (const [index, each] of body.entries()) assert.ok(index === 0 || body[index - 1].start + body[index - 1].duration <= each.start + 0.03)
    assert.ok(made.every(({ start, duration }) => start >= 0 && start + duration <= 44.001))
    assert.deepEqual(offBeat(done(film(), made.map(segment => ({ do: 'add', segment })), 'auto'), 0, 44), [])
  }
  assert.ok(swayed / bars > 0.5 && swayed / bars < 0.9, `${swayed / bars}`)
})

test('without music the draft is as it was, and with music alone there is one too', () => {
  const settings = { seconds: 44, seed: 7, lively: 1, gestures: { L: [], R: [] } as never }
  assert.deepEqual(draft(phrases, settings), draft(phrases, { ...settings, pulse: null }))
  assert.ok(draft(phrases, settings).every(({ kind }) => kind !== 'sway'))
  const pulse = pulseOf(film())!
  assert.ok(draft(withMusic([], pulse, 44), { ...settings, pulse }).length > 10)
  assert.ok(partsOf(pulse).every(part => part.length <= 4 && part.every(({ loud }) => loud === part[0].loud)))
})

test('another shot comes with a bar', () => {
  const pulse = pulseOf(film())!
  const opens = pulse.bars.map(({ start }) => start)
  for (let seed = 1; seed <= 20; seed += 1) {
    const shots = draftShots(withMusic(phrases, pulse, 44), { seconds: 44, seed, lively: 1, framings: { whole: 1, waist: 1.7, bust: 2.6, close: 4 }, wide: true, hands: [], pulse })
    assert.ok(shots.length > 3)
    for (const { start } of shots.slice(1)) assert.ok(nearest(opens, start, 0.002) !== null, `${start}`)
  }
})

test('nods that go on beside the beats are told of, one by itself is not', () => {
  const of = (own: Partial<Asked>) => offBeat(done(film(), [{ do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 10.8, duration: 4, repeat: 4, amount: 0.3, ...own } as Asked }], 'hand'), 0, 44)
  // Lowest at 0.4 of each second: on 11.2, a beat.
  assert.deepEqual(of({}), [])
  const [found] = of({ start: 10.55 })
  assert.equal(found.what, 'off_beat')
  assert.deepEqual(of({ start: Number(/begin at (\d+(?:\.\d+)?)/.exec(found.how)![1]), duration: Number(/duration (\d+(?:\.\d+)?)/.exec(found.how)![1]) }), [])
  assert.deepEqual(of({ start: 10.55, duration: 1, repeat: undefined }), [])
})

test('a sway goes on its beats to the end, wherever the music is cut short, and in three she nods on the first', () => {
  for (const seconds of [37.1, 38.4, 39.9]) for (const bar of [3, 4] as const) {
    const own = { ...film(), seconds, media: { m1: { ...SOUND, beats: { at: every(0.7, 0.3, 60), bar, first: 2, loud: every(0.7, 0.3, 60).map(() => 1) } } } }
    const pulse = pulseOf(own)!
    let nods = 0
    for (let seed = 1; seed <= 30; seed += 1) {
      const made = draft(withMusic([], pulse, seconds), { seconds, seed, lively: 1, gestures: { L: [], R: [] } as never, pulse })
      assert.deepEqual(offBeat({ ...own, segments: done({ ...own, segments: [] }, made.map(segment => ({ do: 'add', segment })), 'auto').segments }, 0, seconds), [], `${seconds} ${bar} ${seed}`)
      for (const { start, duration, repeat = 1 } of made.filter(({ kind }) => kind === 'nod')) {
        nods += repeat
        if (bar === 3) for (let time = 0; time < repeat; time += 1) assert.ok(nearest(pulse.bars.map(({ start }) => start), start + (time + NOD_PEAK) * duration / repeat, 0.01) !== null)
      }
    }
    assert.ok(nods > 10, `${nods}`)
  }
})

test('half a beat over and over again it is as it was, wherever the first beat is', () => {
  for (const begin of [0, 0.1, 0.3, 0.5, 1, 1.2, 1.7, 2]) {
    const own = { ...beats, at: every(0.5, begin, 40) }
    const again = mended(mended(own, 'half'), 'half')
    assert.ok(again.at.slice(0, -1).every((time, index) => Math.abs(time - own.at[index]) < 0.002) && again.first === own.first, `${begin}`)
  }
})

test('beats the user has put right since are not put right again by one who read them before', () => {
  const store = new FilmStore(film())
  const read = store.rev
  store.perform([{ do: 'film', set: { name: 'other' } }], { by: { source: 'hand' }, label: 'name' })
  store.perform([{ do: 'beats', media: 'm1', fix: 'next' }], { by: { source: 'agent', id: 1 }, label: 'beats', read })
  store.perform([{ do: 'beats', media: 'm1', fix: 'next' }], { by: { source: 'hand' }, label: 'beats' })
  assert.throws(() => store.perform([{ do: 'beats', media: 'm1', fix: 'next' }], { by: { source: 'agent', id: 1 }, label: 'beats', read: read + 2 }), /conflict/)
  assert.equal(store.film.media.m1.beats!.first, 3)
  assert.equal('beats' in store.film, false)
})

test('two sounds at once have the beats of the one there first', () => {
  const both = done(film(), [{ do: 'add', segment: { row: 'sound', kind: 'backing', start: 5.1, duration: 30, media: 'm1' } }], 'hand')
  assert.deepEqual(pulseOf(both), pulseOf(film()))
  const next = pulseOf(done(film({ duration: 20 }), [{ do: 'add', segment: { row: 'sound', kind: 'backing', start: 19, duration: 25, media: 'm1' } }], 'hand'))!
  assert.ok(next.beats.every((at, index) => index === 0 || at > next.beats[index - 1]) && next.beats.some(at => at > 20 && at < 20.8) && next.beats.at(-1)! > 43)
})
