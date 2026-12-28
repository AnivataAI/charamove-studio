// How the scenes of a film are asked for, with a room that answers at once in place of the browser's.

import { lightAt } from './lights.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import type { Film } from '../animate/document.ts'
import type { Around } from './scenes.ts'
import { done } from '../animate/commands.ts'
import { newFilm } from '../animate/document.ts'
import { sceneIn } from '../animate/sceneSteps.ts'
import { shifted } from '../animate/shots.ts'
import { viewAt } from '../animate/camera.ts'

interface Asked { id: number, load?: string, tune?: { values?: Record<string, number> }, told?: { what: string, count: number }, draw?: { time: number, cut?: number, figures: { x: number }[], pictures?: Record<string, object> } }
const asked: Asked[] = []
let [rooms, slow, loading, set] = [0, 0, 0, 1]
/** What the next pictures end in, one after another. */
const faults: object[] = []
const heard = new Set<(event: object) => void>()
class Picture { width = 1; height = 1; drawn = ''; close() {} }
class Port {
  other: Port | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  postMessage(data: unknown) { queueMicrotask(() => this.other!.onmessage?.({ data })) }
  close() {}
}
/** A canvas that only gives pictures, and knows of them how she stood in them. */
class Page {
  drawn = ''
  constructor(public width: number, public height: number) {}
  getContext() {
    const draw = ({ pose }: { pose?: number }) => { if (pose !== undefined) this.drawn = String(pose) }
    return new Proxy({ canvas: this, drawImage: draw, createLinearGradient: () => ({ addColorStop() {} }), getImageData: (_: number, __: number, width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }) } as Record<PropertyKey, unknown>, { get: (own, name) => (name in own ? own[name] : () => {}) })
  }
  transferToImageBitmap() { return Object.assign(new Picture(), { drawn: this.drawn }) }
}
Object.assign(globalThis, {
  OffscreenCanvas: Page,
  window: globalThis,
  addEventListener: (_: string, hear: (event: object) => void) => heard.add(hear), removeEventListener: (_: string, hear: (event: object) => void) => heard.delete(hear),
  localStorage: { getItem: () => null, setItem() {} }, ImageBitmap: Picture, createImageBitmap: async () => new Picture(),
  MessageChannel: class { port1 = new Port(); port2 = new Port(); constructor() { [this.port1.other, this.port2.other] = [this.port2, this.port1] } },
  document: {
    createElement: () => ({
      style: {}, setAttribute() {}, remove() { rooms -= 1 },
      contentWindow: { postMessage: (_: unknown, __: unknown, [port]: Port[]) => {
        port.onmessage = ({ data }) => {
          const ask = data as Asked
          if (ask.load?.includes('BAD')) return void port.postMessage({ id: ask.id, said: [], wrong: { message: 'bad' } })
          if (ask.tune) set = ask.tune.values?.much ?? 1
          if (ask.told && set === 0) return void port.postMessage({ id: ask.id, said: [], wrong: { message: 'camera gave zoom Infinity' } })
          asked.push(ask)
          const fault = ask.draw && faults.shift()
          if (fault) return void port.postMessage({ id: ask.id, said: [], wrong: fault })
          setTimeout(() => port.postMessage({ id: ask.id, said: [], ...(ask.load ? { loaded: [], captions: !ask.load.includes('captions = false'), camera: ask.load.includes('camera'), light: ask.load.includes('light('), draws: ask.load.includes('draw') } : ask.tune ? { tuned: true } : ask.told ? { told: new Float32Array(Array.from({ length: ask.told.count }, () => (ask.told!.what === 'camera' ? [0, 0, 2] : [0.5, 0.5, 0.5, 0.2, 0.2, 1, 0, 1, 0, 0, 0, 0, 1])).flat()) } : { picture: new Picture(), took: 1 }) }), ask.draw ? slow : ask.load ? loading : 0)
        }
      } },
    }),
    body: { append: (frame: { contentWindow: object }) => { rooms += 1; setTimeout(() => { for (const hear of [...heard]) hear({ source: frame.contentWindow, data: { room: 'open' } }) }) } },
  },
})
const { Scenes } = await import('./scenes.ts')
const { roomFor } = await import('../animate/room.ts')
const { AgentScenes } = await import('../animate/agentScenes.ts')
const { FilmWorks } = await import('../animate/works.ts')

const plain = { ...newFilm('f', ''), seconds: 20, figure: { key: 'k', package: 'p', name: 'n' } } as unknown as Film
const put = (film: Film, name: string, row: 'backdrop' | 'front', time: number, passing = false) => {
  const { id, steps } = sceneIn(film, { name, code: `export function draw() { /* ${name} */ }` }, row, time, passing)
  const over = done(film, steps, 'hand')
  // Of backdrops one begins where the other ends.
  return { id, film: done(over, roomFor(film, over.segments.find(each => each.id === id)!, [], true), 'hand') }
}
const kept = { sounds: new Map(), pictures: new Map<string, ImageBitmap>() }
const run = { canvas: { width: 100, height: 200 }, size: { width: 100, height: 200 }, face: { x: 40, y: 10, width: 20, height: 20 }, leans: {} } as unknown as Around['run']

test('a scene is drawn again once the figures are there or stand elsewhere, though the time is the same', async () => {
  const { film } = put(plain, 'rays', 'backdrop', 0)
  const scenes = new Scenes(kept)
  const draws = () => asked.flatMap(({ draw }) => (draw ? [draw.figures.map(({ x }) => Math.round(x))] : []))
  const got = async (film: Film, run: Around['run']) => { await scenes.ready(film, 1, { run, high: 1080 }); return draws().at(-1) }
  assert.deepEqual(await got(film, null), [])
  const [there] = (await got(film, run))!
  assert.equal(typeof there, 'number')
  const many = draws().length
  await got(film, run)
  assert.equal(draws().length, many)
  const [moved] = (await got(done(film, [{ do: 'film', set: { stand: { ...film.stand, x: 0.1 } } }], 'hand'), run))!
  assert.notEqual(moved, there)
  scenes.dispose()
  assert.equal(rooms, 0)
})

test('nothing is begun again for what was let go of while it was waited for', async () => {
  const { film } = put(plain, 'rays', 'backdrop', 0)
  slow = 60
  const scenes = new Scenes(kept, { needed: true, whole: true })
  const ready = assert.rejects(scenes.ready(film, 0, { run, high: 1080 }), /stopped/)
  await wait(30)
  scenes.dispose()
  await ready
  await wait(100)
  assert.equal(rooms, 0)
  slow = 0
})

test('one that only took too long is begun again where a film is to be had whole, and no other', async () => {
  const { film } = put(plain, 'busy', 'backdrop', 0)
  const late = { message: 'the graphics card takes too long over one frame', late: true }
  const patient = { needed: true, patient: true, whole: true }
  const tried = async (as: object, ...with_: object[]) => {
    faults.push(...with_)
    const scenes = new Scenes(kept, as)
    try {
      return await scenes.ready(film, 1, { run, high: 1080 }).then(() => scenes.known(film.segments.find(({ kind }) => kind === 'code')!.id)!.trouble?.kind ?? 'there', error => error.message)
    } finally {
      faults.length = 0
      scenes.dispose()
    }
  }
  assert.equal(await tried(patient, late, late), 'there')
  assert.equal(await tried({ needed: true, whole: true }, late), 'scene-stopped')
  assert.equal(await tried(patient, { message: 'x is not defined' }), 'scene-stopped')
  assert.equal(await tried(patient, { message: 'the graphics card was reset', reset: true }), 'scene-stopped')
  assert.equal(await tried({ needed: true }, late), 'wrong')
  assert.equal(rooms, 0)
})

test('one that is let go of while it waits to be begun again is not', async () => {
  const { film } = put(plain, 'busy', 'backdrop', 0)
  faults.push({ message: 'late', late: true })
  const scenes = new Scenes(kept, { needed: true, patient: true, whole: true })
  const ready = assert.rejects(scenes.ready(film, 1, { run, high: 1080 }), /stopped/)
  await wait(100)
  scenes.dispose()
  await ready
  await wait(1100)
  assert.equal(rooms, 0)
})

test('one before everyone is moved and leaves those under it as they are', () => {
  const under = put(plain, 'glints', 'front', 0)
  const over = put(under.film, 'wipe', 'front', 5, true)
  const moved = done(over.film, shifted(over.film, new Set([over.id]), 0.1), 'hand')
  const [was, now] = [over.film, moved].map(({ segments }) => segments.find(({ id }) => id === under.id)!)
  assert.deepEqual([now.start, now.duration], [was.start, was.duration])
  assert.notEqual(moved.segments.find(({ id }) => id === over.id)!.start, over.film.segments.find(({ id }) => id === over.id)!.start)
})

const takes = (uses: string[], more = '') => `export const uses = ${JSON.stringify(uses)}\nexport function draw() {}${more}`
const lay = (film: Film, uses: string[], start: number, duration: number, more = '') => {
  const { id, steps } = sceneIn(film, { name: `${uses} ${start}`, code: takes(uses, more) }, 'front', start)
  return { id, film: done(film, [...steps, { do: 'change', id, set: { start, duration } }], 'hand') }
}

test('what lies over one that is given up is not drawn for a film to be had whole', async () => {
  const under = put(plain, 'broken', 'backdrop', 0)
  const { film } = lay(under.film, ['picture'], 0, 5)
  faults.push({ message: 'x is not defined' })
  const scenes = new Scenes(kept, { needed: true, patient: true, whole: true })
  const before = asked.length
  await assert.rejects(scenes.ready(film, 1, { run, high: 1080 }), /scene-stopped/)
  assert.equal(asked.slice(before).filter(({ draw }) => draw).length, 1)
  scenes.dispose()
})

test('what works on the picture is given it, the lowest first, and again only when the picture is another', async () => {
  const first = put(plain, 'behind', 'backdrop', 0)
  const under = lay(first.film, ['picture', 'behind'], 2, 10)
  const { film } = lay(under.film, ['picture', 'people'], 3, 5)
  asked.length = 0
  const scenes = new Scenes(kept)
  await scenes.ready(film, 4, { run, high: 1080 })
  const given = () => asked.flatMap(({ draw }) => (draw ? [Object.keys(draw.pictures ?? {}).join()] : []))
  assert.deepEqual(given(), ['', 'picture,behind', 'picture,people'])
  // For the eye alone: the same picture is not worked on twice.
  const around = { run, high: 1080, look: 'a' }
  const settled = async (film: Film, around: Around) => { while (!scenes.ask(film, 4, around) || !scenes.work(film, 4, around)) await wait(2) }
  await settled(film, around)
  const worked = () => given().filter(Boolean).length
  const many = worked()
  await settled(film, around)
  assert.equal(worked(), many)
  await settled(film, { ...around, look: 'b' })
  assert.equal(worked(), many + 2)
  // Something else in the film is changed: it may be of the picture.
  await settled(done(film, [{ do: 'film', set: { stand: { ...film.stand, x: 0.2 } } }], 'hand'), { ...around, look: 'b' })
  assert.equal(worked(), many + 4)
  scenes.dispose()
})

test('over a cut both backdrops are there, each at the time next to it, and it is told when the cut is', async () => {
  const first = put(plain, 'one', 'backdrop', 0)
  const second = put(first.film, 'two', 'backdrop', 6)
  const { film } = lay(second.film, ['before', 'after'], 5.5, 1)
  for (const [time, times, names] of [[5.8, [5.8, 0], 'picture,after'], [6.2, [0.2, 5.999], 'picture,before']] as const) {
    asked.length = 0
    const scenes = new Scenes(kept)
    await scenes.ready(film, time, { run, high: 1080 })
    const draws = asked.flatMap(({ draw }) => (draw ? [draw] : []))
    assert.deepEqual(draws.filter(({ pictures }) => !pictures).map(({ time }) => Math.round(time * 1000) / 1000).sort(), [...times].sort())
    const [over] = draws.filter(({ pictures }) => pictures)
    assert.equal(Object.keys(over.pictures!).join(), names)
    assert.ok(Math.abs(over.cut! - 0.5) < 1e-9)
    scenes.dispose()
  }
})

test('a blur behind them is on both sides of a cut, and a look over what comes of it', async () => {
  const first = put(plain, 'one', 'backdrop', 0)
  const second = put(first.film, 'two', 'backdrop', 6)
  const look = lay(second.film, ['picture'], 0, 20)
  const blur = lay(look.film, ['behind', 'people'], 0, 20)
  const { film } = lay(blur.film, ['before', 'after'], 5.5, 1)
  asked.length = 0
  const scenes = new Scenes(kept)
  await scenes.ready(film, 5.8, { run, high: 1080 })
  const works = asked.flatMap(({ draw }) => (draw?.pictures ? [[Object.keys(draw.pictures).join(), Math.round(draw.time * 1000) / 1000]] : []))
  // The side that is on is the picture, blurred already; the other is blurred by itself, at the cut.
  assert.deepEqual(works, [['picture,behind,people', 5.8], ['picture,behind,people', 6], ['picture,after', 0.3], ['picture', 5.8]])
  const [low] = film.segments.filter(({ id }) => id === blur.id)
  assert.ok(scenes.still(low))
  await scenes.ready(film, 8, { run, high: 1080 })
  assert.equal(rooms, 3)
  scenes.dispose()
  assert.equal(rooms, 0)
})

test('what only draws is laid over a side of a cut as it is over the film', async () => {
  const back = put(put(plain, 'one', 'backdrop', 0).film, 'two', 'backdrop', 8).film
  const { film } = lay(done(back, [{ do: 'scene', id: 'p', scene: { name: 'p', code: 'export function draw() {}' } }, { do: 'add', segment: { row: 'front', kind: 'code', scene: 'p', start: 0, duration: 20, mask: 'around', blend: 'screen' } }], 'hand'), ['before', 'after'], 7.5, 1)
  asked.length = 0
  const scenes = new Scenes(kept)
  await scenes.ready(film, 7.7, { run, high: 1080 })
  const draws = asked.flatMap(({ draw }) => (draw ? [Object.keys(draw.pictures ?? {}).join()] : []))
  // Behind them two, itself now and at the cut; and what goes over it, with all it needs.
  assert.deepEqual([draws.filter(given => given !== ''), draws.length], [['picture,after'], 5])
  scenes.dispose()
})

/** One who stands as `pose` says. */
const posed = { canvas: { width: 100, height: 200, pose: 0 }, size: { width: 100, height: 200 }, face: { x: 40, y: 10, width: 20, height: 20 }, leans: {} }
const stood = () => asked.flatMap(({ draw }) => { const people = (draw?.pictures as Record<string, Picture> | undefined)?.people; return people ? [Number(people.drawn)] : [] })
const seenAs = { run: posed as unknown as Around['run'], high: 1080, look: 'a' }

test('she moves on in both sides of a cut', async () => {
  const two = put(put(plain, 'one', 'backdrop', 0).film, 'two', 'backdrop', 6)
  const { film } = lay(lay(two.film, ['behind', 'people'], 0, 20).film, ['before', 'after'], 5.5, 1)
  const scenes = new Scenes(kept)
  for (const time of [5.6, 5.7, 5.6]) {
    asked.length = 0
    posed.canvas.pose = time
    while (!scenes.ask(film, time, seenAs) || !scenes.work(film, time, seenAs)) await wait(2)
    assert.deepEqual(stood(), [time, time])
  }
  scenes.dispose()
})

test('what works on the picture is never given her as she stands at another moment', async () => {
  const { film } = lay(put(plain, 'one', 'backdrop', 0).film, ['picture', 'people'], 0, 20)
  const scenes = new Scenes(kept)
  const at = async (time: number) => { while (!scenes.ask(film, time, seenAs)) await wait(1) }
  loading = 50
  posed.canvas.pose = 1
  await at(1)
  asked.length = 0
  scenes.work(film, 1, seenAs)
  // Looked on before it was there, and back: she is on her way.
  posed.canvas.pose = 2
  await at(2)
  await at(1)
  await wait(100)
  assert.deepEqual(stood(), [])
  posed.canvas.pose = 1
  while (!scenes.work(film, 1, seenAs)) await wait(1)
  assert.deepEqual(stood(), [1])
  scenes.dispose()
  loading = 0
})

test('that one over it shows the words itself is known to what lies under it from the first picture on', async () => {
  const low = lay(put(plain, 'one', 'backdrop', 0).film, ['behind', 'people'], 0, 20)
  const { film } = lay(low.film, ['picture'], 0, 20, '\nexport const captions = false')
  const scenes = new Scenes(kept)
  const told: boolean[] = []
  const stills = { still: scenes.still.bind(scenes), says: (film: Film, time: number) => { told.push(scenes.says(film, time)); return told.at(-1)! } }
  await scenes.ready(film, 1, { ...seenAs, stills })
  assert.equal(told.at(-1), true)
  told.length = 0
  await scenes.ready(film, 1.04, { ...seenAs, stills })
  assert.deepEqual([...new Set(told)], [true])
  scenes.dispose()
})

test('what works on the picture is told again while another scene is set, for they stand as they did', async () => {
  const { film, id } = lay(put(plain, 'one', 'backdrop', 0).film, ['picture'], 0, 20)
  const scenes = new Scenes(kept)
  const settled = async (film: Film) => { while (!scenes.ask(film, 1, seenAs) || !scenes.work(film, 1, seenAs)) await wait(1) }
  await settled(film)
  asked.length = 0
  const set = (a: number): Film => ({ ...film, segments: film.segments.map(segment => (segment.id === id ? { ...segment, values: { a } } : segment)) })
  scenes.ask(set(1), 1, seenAs)
  scenes.work(set(1), 1, seenAs)
  scenes.ask(set(2), 1, seenAs)
  await wait(30)
  assert.equal(asked.filter(({ draw }) => draw).length, 1)
  scenes.dispose()
})

test('what an AI writes to work on the picture goes before everyone, and what was refused takes nothing from the film', async () => {
  const begun = put(plain, 'one', 'backdrop', 0).film
  const writer = () => {
    const store = { film: begun, opening: 'o', rev: 1, refuseStale() {} }
    const bench = { ...kept, state: { her: null, store }, scenes: { known: () => null }, perform(steps: never[]) { store.film = done(store.film, steps, 'agent') } }
    const agent = new AgentScenes(bench as never, {} as never)
    return { store, write: (what: object) => agent.write({ look: [], ...what } as never, { store: new FilmWorks(bench as never, store as never), read: undefined, by: { id: 1 } } as never) }
  }
  const rows = ({ segments }: Film) => segments.map(({ row, start, duration }) => `${row} ${start}+${duration}`)
  const one = writer()
  await assert.rejects(one.write({ code: `${takes(['picture'])} // BAD` }), /scene x2/)
  // It works on nothing now: it would be a backdrop, and there is one.
  await assert.rejects(one.write({ scene: 'x2', code: 'export function draw() {}' }), /Give place/)
  assert.deepEqual(rows(one.store.film), ['backdrop 0+20'])
  await one.write({ scene: 'x2', code: takes(['picture']) })
  assert.deepEqual(rows(one.store.film), ['backdrop 0+20', 'front 0+20'])
  const other = writer()
  await assert.rejects(other.write({ code: takes(['picture']), place: { row: 'backdrop', start: 4, duration: 1 } }), /row front/)
  await other.write({ scene: 'x2', place: { row: 'front' } })
  assert.deepEqual(rows(other.store.film), ['backdrop 0+20', 'front 4+1'])
})

const CAMERA = 'export function camera() { return { zoom: 2 } }'
const moves = (film: Film, code = CAMERA) => {
  const { id, steps } = sceneIn(film, { name: 'near', code }, 'front', 0)
  return { id, film: done(film, steps, 'hand') }
}

test('where the camera goes is known before the first picture, and what is behind is as large as it is seen then', async () => {
  const { film } = moves(put(plain, 'under', 'backdrop', 0).film)
  const scenes = new Scenes(kept, { needed: true, whole: true })
  const own = await scenes.steered(film)
  assert.equal(rooms, 0)
  assert.equal(viewAt(own, 5, run).width, viewAt(film, 5, null).width)
  assert.equal(viewAt(own, 5, null).width, film.frame.width / 2)
  asked.length = 0
  await scenes.ready(own, 0, { run, high: 1080 })
  const wide = asked.flatMap(({ draw }) => (draw ? [(draw as unknown as { across: number }).across] : []))
  // What only moves the camera has nothing drawn.
  assert.deepEqual(wide.sort((a, b) => a - b), [1, 3840])
  scenes.dispose()
})

test('a camera taken out of the code moves nothing any more', async () => {
  const { film, id } = moves(plain, `${CAMERA}\nexport function draw() {}`)
  const scenes = new Scenes(kept)
  await scenes.ready(film, 5, { run, high: 1080 })
  assert.equal(viewAt(film, 5, null).width, film.frame.width / 2)
  const { scene } = film.segments.find(each => each.id === id)!
  const without = done(film, [{ do: 'scene', id: scene!, scene: { name: 'near', code: 'export function draw() {}' } }], 'hand')
  await scenes.ready(without, 5, { run, high: 1080 })
  assert.equal(viewAt(without, 5, null).width, film.frame.width)
  scenes.dispose()
})

test('one whose camera went wrong is told how it is set again once that is put right', async () => {
  const { film, id } = moves(plain, `${CAMERA}\nexport function draw() {}`)
  const scenes = new Scenes(kept)
  const much = (value: number) => done(film, [{ do: 'change', id, set: { values: { much: value } } }], 'hand')
  for (const [value, trouble] of [[1, undefined], [0, 'wrong'], [1, undefined]] as const) {
    await scenes.ready(much(value), 5, { run, high: 1080 })
    assert.deepEqual([scenes.known(id)?.trouble?.kind, set], [trouble, value])
  }
  scenes.dispose()
})

test('what works on the picture has it whole though it draws nothing', async () => {
  const { film } = moves(plain, `export const uses = ['picture']\n${CAMERA}`)
  const scenes = new Scenes(kept)
  asked.length = 0
  await scenes.ready(film, 5, { run, high: 1080 })
  assert.deepEqual(asked.flatMap(({ draw }) => (draw ? [(draw as unknown as { across: number }).across] : [])), [1920])
  scenes.dispose()
})

test('no more cameras are read once it is stopped', async () => {
  let film = plain
  for (let index = 0; index < 4; index += 1) ({ film } = moves(film, `${CAMERA} // ${index}`))
  ;[asked.length, loading] = [0, 40]
  const stopping = new AbortController()
  const reading = new Scenes(kept).steered(film, true, stopping.signal)
  await wait(20)
  stopping.abort()
  await reading
  loading = 0
  assert.equal(asked.filter(({ load }) => load).length, 1)
  assert.equal(rooms, 0)
})

test('how a scene lights her is known before anything is drawn', async () => {
  const { film, id } = moves(plain, 'export function light() { return {} }')
  const scenes = new Scenes(kept)
  assert.equal(lightAt(film, 5), null)
  const own = await scenes.steered(film)
  assert.equal(lightAt(own, 5)!.angle, 0)
  // The one it was made of is another film's.
  await scenes.ready(film, 5, { run, high: 1080 })
  assert.equal(scenes.known(id)?.trouble, null)
  assert.ok(scenes.lightOf(id))
  assert.equal(scenes.wayOf(id), null)
  scenes.dispose()
})
