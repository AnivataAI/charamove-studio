import assert from 'node:assert/strict'
import test from 'node:test'
import { done, Refused } from './commands.ts'
import { fadedAt } from './compose.ts'
import { along, pointAt, shareAt, simpler, type Outline } from './covers.ts'
import { COVERS_SINCE, mediaOf, newFilm, readFilm, type Film } from './document.ts'

const picture = (hash: string) => ({ hash: hash.repeat(64), ext: 'png', name: 'p', kind: 'picture' as const, bytes: 1, width: 2000, height: 1000 })
const DESK: Outline = [[0, 0.7], [1, 0.72], [1, 1], [0, 1]]
const film = (): Film => done({ ...newFilm('f', 'f'), seconds: 10, media: { m1: picture('a'), m2: picture('b') } }, [{ do: 'add', segment: { id: 'b', row: 'backdrop', kind: 'picture', media: 'm1', start: 0, duration: 10 } }], 'hand')
const seg = (film: Film) => film.segments.find(({ id }) => id === 'b')!
const refused = (set: object, of = film()) => assert.throws(() => done(of, [{ do: 'change', id: 'b', set }], 'agent'), Refused)

test('what of a backdrop stands before them is kept, read back, and needs a newer Studio', () => {
  const next = done(film(), [{ do: 'change', id: 'b', set: { covers: [DESK.map(([x, y]) => [x, y + 0.00001 > 1 ? 1 : y + 0.00001] as const)] } }], 'agent')
  assert.deepEqual(seg(next).covers, [DESK])
  assert.equal(next.version, COVERS_SINCE)
  const read = readFilm(JSON.parse(JSON.stringify(next)))!
  assert.equal(read.lost, 0)
  assert.deepEqual(seg(read.film).covers, [DESK])
  assert.equal(seg(done(next, [{ do: 'change', id: 'b', set: { covers: 'none' } }], 'agent')).covers, undefined)
})

test('a picture it goes by is one of the film’s, and stays while it is needed', () => {
  const next = done(film(), [{ do: 'change', id: 'b', set: { covers: 'm2' } }], 'agent')
  assert.deepEqual(mediaOf(seg(next)), ['m1', 'm2'])
  assert.throws(() => done(next, [{ do: 'media', id: 'm2', media: null }], 'agent'), Refused)
  refused({ covers: 'm9' })
  refused({ covers: [[[0, 0], [1, 1]]] })
  refused({ covers: [[[0, 0], [1, 1], [2, 0]]] })
})

test('outlines go with another picture and with the row; all of it stays', () => {
  const next = done(film(), [{ do: 'change', id: 'b', set: { covers: [DESK] } }], 'agent')
  assert.equal(seg(done(next, [{ do: 'change', id: 'b', set: { media: 'm2' } }], 'hand')).covers, undefined)
  assert.equal(seg(done(next, [{ do: 'change', id: 'b', set: { row: 'front' } }], 'hand')).covers, undefined)
  assert.deepEqual(seg(done(next, [{ do: 'change', id: 'b', set: { media: 'm1', dim: 0.5 } }], 'hand')).covers, [DESK])
  const all = done(film(), [{ do: 'change', id: 'b', set: { covers: 'all' } }], 'agent')
  assert.equal(seg(done(all, [{ do: 'change', id: 'b', set: { media: 'm2' } }], 'hand')).covers, 'all')
  assert.throws(() => done(film(), [{ do: 'add', segment: { row: 'front', kind: 'picture', media: 'm1', start: 0, duration: 1, covers: 'all' } }], 'agent'), Refused)
})

test('how dark it is made is one value or set at moments', () => {
  const next = done(film(), [{ do: 'change', id: 'b', set: { keys: { dim: [{ at: 0, value: 0 }, { at: 2, value: 0.6 }] } } }], 'agent')
  assert.equal(next.version, COVERS_SINCE)
  assert.equal(seg(done(film(), [{ do: 'change', id: 'b', set: { dim: 0 } }], 'agent')).dim, undefined)
  refused({ dim: 1.5 })
  const visit = done(film(), [{ do: 'add', segment: { id: 'v', row: 'show', kind: 'on', start: 0, duration: 10, dim: 0.4 } }], 'agent')
  assert.equal(visit.segments.at(-1)!.dim, 0.4)
  assert.equal(visit.version, COVERS_SINCE)
})

test('their shadow is on what stands before them, and goes with it', () => {
  refused({ contact: 0.5 })
  const next = done(film(), [{ do: 'change', id: 'b', set: { covers: 'all', contact: 0.5 } }], 'agent')
  assert.equal(seg(next).contact, 0.5)
  assert.equal(seg(done(next, [{ do: 'change', id: 'b', set: { covers: 'none' } }], 'agent')).contact, undefined)
})

test('a point is where it was, however the backdrop lies', () => {
  const [size, frame] = [{ width: 2000, height: 1000 }, { width: 1920, height: 1080 }]
  for (const place of [null, { x: 0.3, y: 0.6, size: 0.7 }, { x: 0.8, y: 0.2, size: 1.4, angle: 33, flip: true }]) {
    for (const share of [[0, 0], [1, 1], [0.2, 0.9]] as const) {
      const back = shareAt(size, place, frame, pointAt(size, place, frame, share))
      assert.ok(Math.abs(back[0] - share[0]) < 1e-9 && Math.abs(back[1] - share[1]) < 1e-9, JSON.stringify([place, share, back]))
    }
  }
  // It fills the frame, cut off evenly at its sides.
  assert.deepEqual(pointAt(size, null, frame, [0.5, 1]), { x: 960, y: 1080 })
  assert.equal(pointAt(size, null, frame, [0, 0]).x, -120)
})

test('outlines all go round one way, for none to undo another', () => {
  const said: string[] = []
  const page = { beginPath: () => {}, moveTo: (x: number, y: number) => said.push(`m${x},${y}`), lineTo: (x: number, y: number) => said.push(`l${x},${y}`), closePath: () => said.push('z') }
  const round: Outline = [[0, 0], [1, 0], [1, 1]]
  along(page, [round, [...round].reverse()], 0, 0, 10, 10)
  assert.equal(said.slice(0, 4).join(), said.slice(4).join())
})

test('a line that was traced keeps its corners and little else', () => {
  const way = [...Array.from({ length: 50 }, (_, index) => [index / 100, 0.5] as const), ...Array.from({ length: 50 }, (_, index) => [0.5, 0.5 + index / 100] as const)]
  assert.deepEqual(simpler(way, 0.001), [[0, 0.5], [0.5, 0.5], [0.5, 0.99]])
})

test('a film comes from its colour and goes into it, its last frame that alone', () => {
  const next = done(film(), [{ do: 'film', set: { fades: { in: 2, out: 1 } } }], 'agent')
  assert.deepEqual(next.fades, { in: 2, out: 1 })
  assert.equal(next.version, COVERS_SINCE)
  assert.deepEqual([0, 1, 2, 5, 10 - 1 / 30].map(time => Math.round(fadedAt(next, time) * 100) / 100), [1, 0.5, 0, 0, 1])
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(next)))!.film.fades, { in: 2, out: 1 })
  assert.deepEqual(done(next, [{ do: 'film', set: { fades: { in: 0, colour: '#ffffff' } } }], 'agent').fades, { out: 1, colour: '#ffffff' })
  assert.equal(done(next, [{ do: 'film', set: { fades: { in: 0, out: 0 } } }], 'agent').fades, undefined)
  assert.throws(() => done(film(), [{ do: 'film', set: { fades: { in: 99 } } }], 'agent'), Refused)
  assert.equal(fadedAt(film(), 0), 0)
})
