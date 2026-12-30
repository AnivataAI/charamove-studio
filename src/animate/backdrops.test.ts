import type { Frame, Moving } from './backdrops.ts'
import type { Asked } from './commands.ts'
import type { Film, Media } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Backdrops } from './backdrops.ts'
import { done } from './commands.ts'
import { shareOf } from './compose.ts'
import { endOf, intoAfter, newFilm, readFilm, seenIn } from './document.ts'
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

/** What is drawn of the first segment of `on` at `time`: which frame of the video, and how much of it. */
async function drawn(moving: Moving, on: Film, times: readonly number[]) {
  const context = { globalAlpha: 1, globalCompositeOperation: 'source-over' }
  let told: [number, number][] = []
  const watched: Moving = {
    seconds: moving.seconds,
    async *frames(from) { for await (const frame of moving.frames(from)) yield { ...frame, draw: () => { told.push([frame.at, context.globalAlpha]) } } },
  }
  const backdrops = new Backdrops(new Map(), new Map([['m1', watched]]), none)
  const all: [number, number][][] = []
  for (const time of times) {
    await backdrops.ready(on, time)
    told = []
    const segment = on.segments.find(each => time >= each.start && time < endOf(each))!
    backdrops.still(segment)!.draw(context as never, 0, 0, 1, 1)
    assert.deepEqual(context, { globalAlpha: 1, globalCompositeOperation: 'source-over' })
    all.push(told.map(([at, much]) => [Math.round(at * 100) / 100, Math.round(much * 100) / 100]))
  }
  backdrops.dispose()
  return all
}

test('a video goes as fast as it is told, and stands still at 0', async () => {
  const { moving, told } = video(evenly(20, 10), 2)
  assert.deepEqual(await drawn(moving, film(behind({ rate: 0.5 })), [0, 1, 3, 4, 5]), [[[0, 1]], [[0.5, 1]], [[1.5, 1]], [[0, 1]], [[0.5, 1]]])
  assert.deepEqual(await drawn(moving, film(behind({ rate: 2, into: 0.5 })), [0, 0.5, 1]), [[[0.5, 1]], [[1.5, 1]], [[0.5, 1]]])
  told.begun = 0
  assert.deepEqual(await drawn(moving, film(behind({ rate: 0, into: 1.2 })), [0, 4, 9.9]), [[[1.2, 1]], [[1.2, 1]], [[1.2, 1]]])
  assert.equal(told.begun, 1)
})

test('with an overlap the end of a video passes into its beginning, every time round, each decoded once', async () => {
  const { moving, told } = video(evenly(20, 10), 2)
  const on = film(behind({ overlap: 0.5 }))
  // It is at its beginning again after 1.5 s.
  assert.deepEqual(await drawn(moving, on, [0, 1.4, 1.5, 1.7, 2, 3, 3.2]), [[[0, 1]], [[1.4, 1]], [[0, 0], [1.5, 1]], [[0.2, 0.4], [1.7, 0.6]], [[0.5, 1]], [[0, 0], [1.5, 1]], [[0.2, 0.4], [1.7, 0.6]]])
  told.begun = 0
  const all = await drawn(moving, on, evenly(100, 10))
  assert.ok(told.begun <= 14, `${told.begun}`)
  // Nothing jumps: what is seen most goes on by a frame, or gives way to what was there a while.
  for (const [index, now] of all.entries()) if (index > 0 && now.length === 1 && all[index - 1].length === 1) assert.ok(Math.abs(now[0][0] - all[index - 1][0][0] - 0.1) < 0.02, `${index}`)
})

test('a layer split between its fades still fades only at its original ends', () => {
  for (const row of ['backdrop', 'front'] as const) {
    const on = film(behind({ row, start: 0.1, duration: 9, fadeIn: 0.2, fadeOut: 0.3 }))
    const at = (film: Film, time: number) => shareOf(film.segments.find(each => time >= each.start && time < endOf(each))!, time)
    for (const split of [0.3, 5, 8.8]) {
      const cut = done(on, [{ do: 'split', id: 'v', at: split }], 'hand')
      for (const time of [0.2, split - 0.1, split, split + 0.1, 9]) assert.ok(Math.abs(at(cut, time) - at(on, time)) < 1e-9, `${row} at ${time}`)
    }
  }
})

test('a split inside a fade keeps the existing fade on both pieces', () => {
  for (const fades of [{ fadeIn: 6 }, { fadeOut: 6 }, { fadeIn: 6, fadeOut: 6 }]) {
    const cut = done(film(behind(fades)), [{ do: 'split', id: 'v', at: 5 }], 'hand')
    for (const piece of cut.segments) assert.deepEqual([piece.fadeIn, piece.fadeOut], [fades.fadeIn, fades.fadeOut])
  }
})

test('cut in two, or begun earlier, a video is seen as it was', async () => {
  const { moving } = video(evenly(20, 10), 2)
  for (const more of [{}, { overlap: 0.5 }, { rate: 0.5, overlap: 0.5 }, { rate: 2 }, { rate: 0, into: 0.7 }, { rate: 1.5, into: 1, overlap: 0.4 }]) {
    const on = film(behind(more))
    const times = evenly(40, 4).map(time => time + 0.01)
    const was = await drawn(moving, on, times)
    for (const at of [0.8, 1.6, 4.9, 7.2]) assert.deepEqual(await drawn(moving, done(on, [{ do: 'split', id: 'v', at }], 'hand'), times), was, JSON.stringify({ more, at }))
    const later = film(behind({ ...more, start: 3, duration: 7 }))
    const [one] = later.segments
    const sooner = done(later, [{ do: 'change', id: 'v', set: { start: 0.5, duration: 9.5, ...intoAfter(one, -2.5, later) } }], 'hand')
    // Its very beginning comes out of its end now.
    const after = times.filter(time => time > 4.1)
    assert.deepEqual((await drawn(moving, sooner, after)).map(all => all[0]), (await drawn(moving, later, after)).map(all => all[0]), JSON.stringify(more))
  }
})

test('what passes over is never more than whole, and a cut where it begins again changes nothing', () => {
  for (let overlap = 0.1; overlap < 1; overlap += 0.1) for (let index = 0; index < 3000; index += 1) {
    const { at, out } = seenIn({ overlap }, index / 30, 2)
    assert.ok(at >= 0 && (!out || (out.share >= 0 && out.share <= 1)), `${overlap} ${index}`)
  }
  const cut = film(behind({ overlap: 0.3, start: 0.6, duration: 9 }))
  assert.deepEqual(done(cut, [{ do: 'split', id: 'v', at: 2.3 }], 'hand').segments.map(({ into }) => into), [undefined, 1.7])
  // Made shorter at its beginning and drawn out again it is as it was.
  for (let start = 0; start < 1; start += 0.1) for (let to = start + 0.1; to < start + 1.4; to += 0.1) {
    const was = { ...cut.segments[0], start, overlap: 0.5 }
    const trimmed = { ...was, start: to, ...intoAfter(was, to - start, cut) }
    assert.equal(intoAfter(trimmed, start - to, cut).into, 0, `${start} ${to}`)
  }
})

test('where a video begins stays within it however it is cut, and one made a picture is one', () => {
  const on = film(behind({ overlap: 0.5 }))
  for (const at of [1.2, 1.6, 1.9, 2.6, 3.1, 6.3]) assert.ok(done(on, [{ do: 'split', id: 'v', at }], 'hand').segments.every(({ into = 0 }) => into <= 2), `${at}`)
  const [picture] = done(film(behind({ overlap: 0.5, rate: 2 })), [{ do: 'change', id: 'v', set: { kind: 'picture', media: 'm2' } }], 'hand').segments
  assert.deepEqual([picture.kind, picture.overlap, picture.rate], ['picture', undefined, undefined])
  // One that stands still passes into nothing.
  assert.deepEqual(intoAfter(film(behind({ rate: 0, into: 1.8, overlap: 0.5 })).segments[0], 3, on), { into: 1.8 })
})

test('how fast a video goes and how it begins again are for videos, and older studios are told', () => {
  assert.equal(film(behind()).version, 4)
  for (const more of [{ rate: 0 }, { rate: 4 }, { overlap: 1 }]) assert.equal(film(behind(more)).version, 30)
  assert.throws(() => film(behind({ rate: 5 })), /rate of a video must be 0 to 4/)
  assert.throws(() => film(behind({ overlap: 6 })), /overlap must be 0 to 5/)
  assert.throws(() => film(behind({ kind: 'picture', media: 'm2', overlap: 1 })), /overlap is for a video only/)
  assert.throws(() => film(behind({ kind: 'picture', media: 'm2', rate: 1 })), /only/)
})
