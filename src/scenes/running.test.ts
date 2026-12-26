// How the scenes of a film are asked for, with a room that answers at once in place of the browser's.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import type { Film } from '../animate/document.ts'
import type { Around } from './scenes.ts'
import { done } from '../animate/commands.ts'
import { newFilm } from '../animate/document.ts'
import { sceneIn } from '../animate/sceneSteps.ts'
import { shifted } from '../animate/shots.ts'

interface Asked { id: number, load?: string, tune?: object, draw?: { time: number, figures: { x: number }[] } }
const asked: Asked[] = []
let [rooms, slow] = [0, 0]
const heard = new Set<(event: object) => void>()
class Picture { width = 1; height = 1; close() {} }
class Port {
  other: Port | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  postMessage(data: unknown) { queueMicrotask(() => this.other!.onmessage?.({ data })) }
  close() {}
}
Object.assign(globalThis, {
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
          asked.push(ask)
          setTimeout(() => port.postMessage({ id: ask.id, said: [], ...(ask.load ? { loaded: [] } : ask.tune ? { tuned: true } : { picture: new Picture(), took: 1 }) }), ask.draw ? slow : 0)
        }
      } },
    }),
    body: { append: (frame: { contentWindow: object }) => { rooms += 1; setTimeout(() => { for (const hear of [...heard]) hear({ source: frame.contentWindow, data: { room: 'open' } }) }) } },
  },
})
const { Scenes } = await import('./scenes.ts')

const plain = { ...newFilm('f', ''), seconds: 20, figure: { key: 'k', package: 'p', name: 'n' } } as unknown as Film
const put = (film: Film, name: string, row: 'backdrop' | 'front', time: number, passing = false) => {
  const { id, steps } = sceneIn(film, { name, code: `export function draw() { /* ${name} */ }` }, row, time, passing)
  return { id, film: done(film, steps, 'hand') }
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

test('one before everyone is moved and leaves those under it as they are', () => {
  const under = put(plain, 'glints', 'front', 0)
  const over = put(under.film, 'wipe', 'front', 5, true)
  const moved = done(over.film, shifted(over.film, new Set([over.id]), 0.1), 'hand')
  const [was, now] = [over.film, moved].map(({ segments }) => segments.find(({ id }) => id === under.id)!)
  assert.deepEqual([now.start, now.duration], [was.start, was.duration])
  assert.notEqual(moved.segments.find(({ id }) => id === over.id)!.start, over.film.segments.find(({ id }) => id === over.id)!.start)
})
