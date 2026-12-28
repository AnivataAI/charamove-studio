import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { StudioHost } from '../host.ts'
import { Bench } from './bench.ts'

// What becomes of a film whose figures lose their graphics. Nothing is drawn, and nothing heard.
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
Object.assign(globalThis, { requestAnimationFrame: (then: (now: number) => void) => setTimeout(() => then(performance.now()), 5) })

class Figure {
  size = { width: 100, height: 100 }
  taken = false
  over = false
  get gone() { return !this.over && this.taken }
  setFilm() {}
  fit() {}
  go() {
    if (this.gone) throw new Error('figure-lost')
    return true
  }
  dispose() { this.over = true }
}
/** A film with two of them. */
const open = async () => {
  const errors: string[] = []
  const bench = new Bench({ writeFilm: async () => {}, films: async () => [] } as unknown as StudioHost, error => { errors.push((error as Error).message) })
  const made: string[] = []
  const none = new Set<string>()
  Object.assign(bench, {
    ours: async (id: string) => {
      await wait(20)
      if (none.has(id)) throw new Error('unreadable')
      made.push(id)
      const run = new Figure()
      return { package: id, made: null, gestures: { L: [], R: [] }, waves: [], without: [], run, make: async () => run, leave() {} }
    }
  })
  const one = (key: string) => ({ figure: { key, package: key, name: key }, stand: { x: 0.5, y: 1, size: 1 }, canvas: { width: 100, height: 100 } })
  await bench.create('x', one('a') as never)
  await bench.joinFigure(one('b') as never)
  await bench.loaded()
  const [other] = bench.state.others.keys()
  const figures = () => ({ her: bench.state.her?.run as unknown as Figure, other: bench.state.others.get(other)?.run as unknown as Figure | undefined })
  return { bench, errors, made, none, figures }
}

test('played, whoever lost their graphics is there again first, and stays in the film meanwhile', async () => {
  const { bench, errors, made, figures } = await open()
  figures().other!.taken = true
  bench.revive()
  assert.ok(figures().other, 'not taken out before the new one is there')
  assert.ok(bench.complete)
  await bench.play()
  assert.equal(figures().other!.gone, false)
  assert.deepEqual([bench.state.playing, made], [true, ['a', 'b', 'b']])
  // Another at once after: asked for, it is made too.
  bench.pause()
  figures().her.taken = true
  await bench.play()
  assert.deepEqual([bench.state.playing, figures().her.gone, made, errors], [true, false, ['a', 'b', 'b', 'a'], []])
  bench.pause()
  await bench.write()
})

test('lost again at once, they are not made on and on: it is told once', async () => {
  const { bench, errors, made, figures } = await open()
  figures().her.taken = true
  bench.revive()
  await bench.loaded()
  figures().her.taken = true
  for (let frame = 0; frame < 10; frame += 1) bench.revive()
  await bench.loaded()
  assert.deepEqual([made, errors], [['a', 'b', 'a'], ['figure-lost']])
  await bench.write()
})

test('one who cannot be made anew leaves, and is told of', async () => {
  const { bench, errors, none, figures } = await open()
  figures().other!.taken = true
  none.add('b')
  bench.revive()
  await bench.loaded()
  assert.deepEqual([figures().other, errors], [undefined, ['unreadable']])
  await bench.write()
})

test('nor does one stay whose graphics were taken, in place of another who could not be loaded', async () => {
  const { bench, errors, none, figures } = await open()
  none.add('c')
  const [who] = bench.state.others.keys()
  await bench.putFigure({ figure: { key: 'c', package: 'c', name: 'c' }, stand: { x: 0.5, y: 1, size: 1 }, canvas: { width: 100, height: 100 } } as never, { who })
  await bench.loaded()
  assert.ok(figures().other, 'the one before stands there still')
  figures().other!.taken = true
  await bench.play()
  assert.deepEqual([figures().other, bench.state.playing, errors], [undefined, true, ['unreadable']])
  bench.pause()
  await bench.write()
})

test('a film that cannot be played does not seem to play', async () => {
  const { bench, figures } = await open()
  figures().her.go = () => { throw new Error('figure-lost') }
  await assert.rejects(bench.play(), /figure-lost/)
  assert.equal(bench.state.playing, false)
  await bench.write()
})
