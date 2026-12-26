import type { Frame, Moving } from './backdrops.ts'
import type { Asked } from './commands.ts'
import type { Film, Media } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Backdrops } from './backdrops.ts'
import { done } from './commands.ts'
import { endOf, newFilm, readFilm } from './document.ts'
import { roomFor } from './room.ts'

const later = () => new Promise<void>(resolve => { setImmediate(resolve) })

/** A video whose frames come at `times`, and what became of them. */
function video(times: readonly number[], seconds: number) {
  const told = { open: 0, most: 0, begun: 0, decoded: 0, broken: false }
  const moving: Moving = {
    seconds,
    async *frames(from) {
      told.begun += 1
      const first = Math.max(0, times.findLastIndex(time => time <= from))
      for (const at of times.slice(first)) {
        await later()
        if (told.broken) throw new Error('broken')
        told.decoded += 1
        told.most = Math.max(told.most, ++told.open)
        let closed = false
        yield { at, width: 16, height: 9, draw() {}, close() { assert.ok(!closed); closed = true; told.open -= 1 } }
      }
    },
  }
  return { moving, told }
}
const evenly = (count: number, rate: number) => Array.from({ length: count }, (_, index) => Math.round(index / rate * 1000) / 1000)
const media: Media = { hash: 'a'.repeat(64), ext: 'mp4', name: 'sea.mp4', kind: 'video', bytes: 9, seconds: 2, width: 16, height: 9 }
const behind = (more: Partial<Asked> = {}): Asked => ({ id: 'v', row: 'backdrop', kind: 'video', start: 0, duration: 10, media: 'm1', ...more } as Asked)
const film = (...segments: Asked[]): Film => done(newFilm('f', ''), [{ do: 'media', id: 'm1', media }, { do: 'media', id: 'm2', media: { ...media, name: 'sky.png', kind: 'picture' } }, ...segments.map(segment => ({ do: 'add' as const, segment }))], 'hand')
const none = () => assert.fail('lost')
const seen = (backdrops: Backdrops, on: Film) => (backdrops.still(on.segments[0]) as Frame | null)?.at

test('every frame of an export has the video’s own of that moment, round after round, each decoded once', async () => {
  const { moving, told } = video(evenly(60, 30), 2)
  const on = film(behind())
  const backdrops = new Backdrops(new Map(), new Map([['m1', moving]]), none)
  for (let index = 0; index < 300; index += 1) {
    await backdrops.ready(on, index / 30)
    // Its times are rounded in the file, to either side.
    assert.ok(Math.abs(seen(backdrops, on)! - index / 30) < 0.002, `${index}`)
  }
  assert.ok(told.begun <= 6 && told.decoded <= 310 && told.most <= 8, JSON.stringify(told))
  backdrops.dispose()
  for (let index = 0; index < 5; index += 1) await later()
  assert.equal(told.open, 0)
})

test('frames that come seldom stay until the next, and one frame alone stays for good', async () => {
  const seldom = video([0, 3, 3.5], 8)
  const on = film(behind())
  const backdrops = new Backdrops(new Map(), new Map([['m1', seldom.moving]]), none)
  const got: number[] = []
  for (const time of [0, 1, 2.5, 2.9, 3, 3.4, 3.6, 7.9, 8, 9]) {
    await backdrops.ready(on, time)
    got.push(seen(backdrops, on)!)
  }
  assert.deepEqual(got, [0, 0, 0, 0, 3, 3, 3.5, 3.5, 8, 8])
  assert.ok(seldom.told.begun <= 4)
  const one = video([0], 0.04)
  const still = new Backdrops(new Map(), new Map([['m1', one.moving]]), none)
  for (const time of [0, 1, 9, 0.5]) await still.ready(on, time)
  assert.ok(one.told.begun <= 2)
  assert.ok(seen(still, on)! < 0.05)
})

test('dragged to and fro it shows where it is let go, and what was there until then', async () => {
  const { moving, told } = video(evenly(3000, 30), 100)
  const on = film(behind({ duration: 100, start: 0 }))
  const backdrops = new Backdrops(new Map(), new Map([['m1', moving]]), none)
  await backdrops.ready(on, 50)
  for (const time of [20, 90, 3, 70, 41]) {
    assert.equal(backdrops.ask(on, time), false)
    assert.notEqual(seen(backdrops, on), undefined)
    await later()
  }
  await backdrops.ready(on, 41)
  assert.ok(Math.abs(seen(backdrops, on)! - 41) < 0.002)
  await backdrops.ready(on, 40.9)
  assert.ok(Math.abs(seen(backdrops, on)! - 40.9) < 0.002)
  assert.ok(told.most <= 14, `${told.most}`)
})

test('a video soon to be seen is made ready, one gone by is let go, and one that breaks is told of', async () => {
  const [first, second] = [video(evenly(60, 30), 2), video(evenly(60, 30), 2)]
  const on = done(film(behind({ duration: 5 })), [{ do: 'media', id: 'm3', media }, { do: 'add', segment: behind({ id: 'w', start: 5, duration: 5, media: 'm3' }) }], 'hand')
  const lost: string[] = []
  const backdrops = new Backdrops(new Map(), new Map([['m1', first.moving], ['m3', second.moving]]), id => lost.push(id))
  await backdrops.ready(on, 3)
  assert.equal(second.told.begun, 0)
  backdrops.ask(on, 4.2)
  for (let index = 0; index < 9; index += 1) await later()
  assert.deepEqual([second.told.begun, second.told.open > 1], [1, true], JSON.stringify([second.told, on.segments]))
  assert.equal(backdrops.ask(on, 5), true)
  for (let index = 0; index < 5; index += 1) await later()
  assert.equal(first.told.open, 0)
  second.told.broken = true
  backdrops.ask(on, 9)
  for (let index = 0; index < 5; index += 1) await later()
  // Once may be the system’s doing: it is tried again.
  assert.deepEqual([backdrops.ask(on, 9), lost.length], [false, 0])
  for (let index = 0; index < 5; index += 1) await later()
  assert.equal(backdrops.ask(on, 9), true)
  assert.deepEqual(lost.slice(0, 1), ['m3'])
  await assert.rejects(backdrops.ready(on, 9), /media-lost/)
})

test('a decoder taken back once is asked for again, and nothing is lost', async () => {
  const { moving, told } = video(evenly(60, 30), 2)
  const on = film(behind())
  const backdrops = new Backdrops(new Map(), new Map([['m1', moving]]), none)
  await backdrops.ready(on, 0.5)
  told.broken = true
  const ready = backdrops.ready(on, 1.5)
  while (told.begun < 2) await later()
  told.broken = false
  await ready
  assert.ok(Math.abs(seen(backdrops, on)! - 1.5) < 0.002)
})

test('a video whose first frame is late, or whose times do not round well, does not wait for ever', async () => {
  const late = video([0.4, 0.5, 1], 2)
  const on = film(behind())
  const backdrops = new Backdrops(new Map(), new Map([['m1', late.moving]]), none)
  for (const time of [0, 0.1, 0.45, 2, 2.1, 0.05]) await backdrops.ready(on, time)
  assert.ok(late.told.begun <= 5, `${late.told.begun}`)
  const short = video(evenly(6, 28), 0.214)
  const odd = new Backdrops(new Map(), new Map([['m1', short.moving]]), none)
  await odd.ready(on, 7.058)
  assert.ok(short.told.begun <= 2)
})

/** Draws of `every` seconds, `turns` decoded frames between two; how far behind each was. */
async function played(moving: Moving, from: number, count: number, step: number, turns: number) {
  const on = film(behind({ duration: 100 }))
  const backdrops = new Backdrops(new Map(), new Map([['m1', moving]]), none)
  const lags: number[] = []
  const shown = new Set<number>()
  for (let index = 0; index < count; index += 1) {
    const time = from + index * step
    backdrops.ask(on, time)
    const at = seen(backdrops, on)
    if (at !== undefined) shown.add(at)
    lags.push(at === undefined ? Infinity : time - at)
    for (let turn = 0; turn < turns; turn += 1) await later()
  }
  backdrops.dispose()
  return { lags, shown }
}

test('dragged backwards the picture goes along', async () => {
  const { moving } = video(evenly(3000, 30), 100)
  const { shown } = await played(moving, 60, 120, -0.05, 3)
  assert.ok(shown.size > 30, `${shown.size}`)
})

test('gone on fast and a little back again, it shows the frame of where it stands', async () => {
  for (let back = 0.2; back < 0.9; back += 0.05) {
    const { moving } = video(evenly(3000, 30), 100)
    const on = film(behind({ duration: 100 }))
    const backdrops = new Backdrops(new Map(), new Map([['m1', moving]]), none)
    await backdrops.ready(on, 10)
    backdrops.ask(on, 10.9)
    for (let turn = 0; turn < 20; turn += 1) await later()
    await backdrops.ready(on, 10 + back)
    const off = 10 + back - seen(backdrops, on)!
    assert.ok(off > -0.005 && off < 0.036, `${back}: ${off}`)
  }
})

test('one with many frames a second does not fall behind', async () => {
  const { lags } = await played(video(evenly(2400, 240), 10).moving, 0, 200, 1 / 30, 12)
  assert.ok(Math.max(...lags.slice(5)) < 0.1, `${Math.max(...lags.slice(5))}`)
})

test('split, or cut short by another, a video goes on as it did', () => {
  const on = film(behind({ into: 0.5 }))
  const split = done(on, [{ do: 'split', id: 'v', at: 4.2 }], 'hand').segments
  assert.deepEqual(split.map(({ start, duration, into }) => [start, Math.round(duration * 1000) / 1000, into]), [[0, 4.2, 0.5], [4.2, 5.8, 0.7]])
  const over = { ...on.segments[0], id: 'w', duration: 6 }
  assert.deepEqual(roomFor({ media: on.media, segments: [on.segments[0]] }, { ...over, start: 0 }, [], true)[0], { do: 'change', id: 'v', set: { start: 6, duration: 4, into: 0.5, locked: false } })
  // A picture has nothing to go on from.
  const picture = film(behind({ kind: 'picture', media: 'm2' }))
  assert.ok(done(picture, [{ do: 'split', id: 'v', at: 4 }], 'hand').segments.every(({ into }) => into === undefined))
})

test('a film with a video is of a version older studios do not open, and reads back whole', () => {
  assert.equal(film(behind({ kind: 'picture', media: 'm2' })).version, 1)
  const on = film(behind())
  assert.equal(on.version, 4)
  assert.equal(done(film(behind({ kind: 'picture', media: 'm2' })), [{ do: 'change', id: 'v', set: { kind: 'video', media: 'm1' } }], 'hand').version, 4)
  const back = readFilm(JSON.parse(JSON.stringify(on)))!
  assert.deepEqual([back.lost, back.film.segments, back.film.media], [0, on.segments, on.media])
  assert.throws(() => film(behind({ kind: 'picture' })), /m1 is a video/)
  assert.throws(() => film(behind({ media: 'm2' })), /m2 is a picture/)
  // One without its length could not go round.
  const { seconds: _, ...short } = media
  assert.equal(readFilm({ ...JSON.parse(JSON.stringify(on)), media: { m1: short } })!.lost, 1)
})

test('a backdrop up to the film’s end still goes to it when the film is made longer', () => {
  const longer = done(film(behind()), [{ do: 'film', set: { seconds: 30 } }], 'hand')
  assert.equal(endOf(longer.segments[0]), 30)
  assert.equal(endOf(done(film(behind({ duration: 6 })), [{ do: 'film', set: { seconds: 30 } }], 'hand').segments[0]), 6)
})

test('a backdrop put after the last one as the film is made longer meets it', () => {
  const both = done(film(behind()), [{ do: 'film', set: { seconds: 30 } }, { do: 'add', segment: behind({ id: 'w', start: 10, duration: 20 }) }], 'hand')
  assert.deepEqual(both.segments.map(segment => [segment.start, endOf(segment)]), [[0, 10], [10, 30]])
  const said = done(film(behind()), [{ do: 'change', id: 'v', set: { duration: 15 } }, { do: 'film', set: { seconds: 30 } }], 'hand')
  assert.equal(endOf(said.segments[0]), 15)
})
