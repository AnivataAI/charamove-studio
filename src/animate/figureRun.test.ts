import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveFigureLight, type FigureLight, type ResolvedFigureLight } from '@myriad-you/figure-player'
import { easeFigureLight } from '../../player/src/light/light.ts'
import { LIT, lights, litOf } from '../scenes/lights.ts'
import type { Film, Segment } from './document.ts'
import { FigureRun, turnedLight } from './figureRun.ts'
import { raisedBy } from './runUp.ts'

// How she is lit on her way through a film. Her player's lights are its own; nothing is drawn.
class Player {
  asked = resolveFigureLight(null)
  now = resolveFigureLight(null)
  setLight(light: FigureLight | null, { immediate = false } = {}) {
    this.asked = resolveFigureLight(light)
    if (immediate) this.now = structuredClone(this.asked)
  }
  light() { return this.now }
  tick(seconds: number) { for (let left = seconds; left > 1e-9; left -= 0.1) easeFigureLight(this.now, this.asked, Math.min(0.1, left)) }
  getPose() { return { driver: {} } }
  renderPose() { return true }
  set() {}
  blinkNow() {}
}
Object.assign(globalThis, { document: { createElement: () => ({}) } })
const made = () => {
  const player = new Player()
  const run = Reflect.construct(FigureRun, [{ anime25dPlayback: { pixelCanvas: { width: 100, height: 100 } } }, '', player]) as FigureRun
  return { player, run }
}
/** As she is lit in `film` at `time`, come to it for the first time: so it is in a file. */
const fresh = (film: Film, time: number): ResolvedFigureLight => {
  const { player, run } = made()
  run.setFilm(film)
  assert.ok(run.go(time, Infinity))
  return structuredClone(player.light())
}
const alike = (one: ResolvedFigureLight, other: ResolvedFigureLight, within = 1e-3) => {
  for (const name of ['keyStrength', 'rimStrength', 'gradeAmount', 'towardX', 'towardY'] as const) assert.ok(Math.abs(one[name] - other[name]) < within, `${name} ${one[name]} ${other[name]}`)
  for (const at of [0, 1, 2]) assert.ok(Math.abs(one.keyColor[at] - other.keyColor[at]) < within, `keyColor ${one.keyColor} ${other.keyColor}`)
}

const scene = (id: string, more: Partial<Segment> = {}) => ({ id, row: 'backdrop', kind: 'code', scene: 'a', start: 0, duration: 24, ...more }) as Segment
const own = (id: string, start: number, duration: number, more: Partial<Segment> = {}) => ({ id, row: 'her', part: 'light', kind: 'warm', start, duration, amount: 1, ...more }) as Segment
const filmOf = (...segments: Segment[]) => ({ id: 'f', seconds: 24, seed: 1, stand: { x: 0.5, y: 1, size: 1 }, frame: { width: 1920, height: 1080, fps: 30 }, media: {}, scenes: { a: { name: 'a', code: 'light' } }, segments }) as unknown as Film
const told = (r: number, g: number, x = 1) => litOf(new Float32Array(Array.from({ length: 24 * 60 + 1 }, () => [1, 0.5, 0.5, 0.2, 0.2, x, 0, r, g, 0, 0, 0, 0]).flat()))
const light = (film: Film, segment: Segment, by = told(1, 0)) => lights.put(segment, film.scenes!.a, by)

test('the scenes light her at once, and a cut of theirs is one for her', () => {
  const [one, two] = [scene('one', { duration: 5 }), scene('two', { start: 5, duration: 5 })]
  const film = filmOf(one, two)
  light(film, one)
  light(film, two, told(0, 1, -1))
  assert.deepEqual(fresh(film, 4.99).keyColor, [1, 0, 0])
  assert.deepEqual(fresh(film, 5.01).keyColor, [0, 1, 0])
  assert.equal(fresh(film, 11).keyStrength, 0)
  // Between two steps of hers it is the time that counts.
  assert.deepEqual(fresh(filmOf(...film.segments), 4.9965).keyColor, [1, 0, 0])
})

test('the user’s light goes before that of the scenes, and goes over into it without a step', () => {
  const back = scene('back')
  const film = filmOf(back, own('mine', 5, 3))
  light(film, back)
  assert.ok(fresh(film, 7.9).keyColor[0] !== 1 || fresh(film, 7.9).keyStrength < 0.2)
  const { player, run } = made()
  run.setFilm(film)
  let [before, most] = [0, 0]
  for (let time = 7.5; time < 17; time += 1 / 30) {
    assert.ok(run.go(time, Infinity))
    if (time > 7.6) most = Math.max(most, Math.abs(player.light().keyStrength - before))
    before = player.light().keyStrength
  }
  assert.ok(most < 0.04, String(most))
  assert.ok(Math.abs(before - 0.8) < 1e-3)
})

test('kept frames are lit as the film is now: another light, none, and back again', () => {
  const back = scene('back')
  const film = filmOf(back, own('mine', 5, 3))
  light(film, back)
  const { player, run } = made()
  const seen = (film: Film, time: number) => {
    run.setFilm(film)
    if (run.show(time) === null) assert.ok(run.go(time, Infinity))
    return player.light()
  }
  run.setFilm(film)
  for (let time = 0; time < 12; time += 1 / 30) run.go(time, Infinity)
  const without = { ...film, segments: film.segments.slice(1) }
  const other = { ...film, segments: [{ ...back }, film.segments[1]] }
  light(other, other.segments[0], told(0, 1))
  for (const film_ of [other, film, without, film]) for (const time of [5.5, 9, 3, 11, 5.5]) alike(seen(film_, time), fresh(film_, time), 5e-3)
})

test('of the user’s lights the last that began is what counts', () => {
  const back = scene('back')
  const film = filmOf(back, own('held', 0, 2, { then: 'hold' }), own('mine', 5, 2))
  light(film, back)
  assert.ok(Math.abs(fresh(film, 15).keyStrength - 0.8) < 1e-6)
})

test('a scene later in the film, told meanwhile, leaves her where she is', () => {
  for (const mine of [own('mine', 0, 24), own('mine', 0, 6)]) {
    const [one, two] = [scene('one', { duration: 12 }), scene('two', { start: 12, duration: 12 })]
    const film = filmOf(one, two, mine)
    light(film, one)
    const { player, run } = made()
    run.setFilm(film)
    for (let time = 0; time < 10.5; time += 1 / 30) run.go(time, Infinity)
    let ticks = 0
    const tick = player.tick.bind(player)
    player.tick = seconds => { ticks += 1; tick(seconds) }
    light(film, two, told(0, 1))
    assert.ok(run.go(10.52, Infinity))
    assert.ok(ticks < 5, String(ticks))
    // Nor does one that is told anew, but the same.
    const again = { ...film, segments: [{ ...one }, two, mine] }
    light(again, again.segments[0])
    run.setFilm(again)
    assert.ok(run.show(10.52) !== null)
  }
})

test('what little is left of a light gives its colour to no other', () => {
  const [one, two] = [scene('one', { duration: 5 }), scene('two', { start: 5 })]
  const film = filmOf(one, two, own('mine', 4.5, 4))
  light(film, one)
  light(film, two, told(0, 1))
  for (const time of [8.7, 9, 9.3]) {
    const [red, green] = fresh(film, time).keyColor
    assert.ok(green > 0.7 && red < 0.3, `${time} ${red} ${green}`)
  }
})

test('from one side to the other she is not lit from another at once', () => {
  const back = scene('back')
  const film = filmOf(back, own('mine', 5, 3))
  // It goes all round her in two seconds.
  light(film, back, litOf(new Float32Array(Array.from({ length: 24 * 60 + 1 }, (_, at) => [1, 0.5, 0.5, 0.2, 0.2, Math.cos(at / 60 * Math.PI), Math.sin(at / 60 * Math.PI), 1, 0, 0, 0, 0, 0]).flat())))
  const { player, run } = made()
  run.setFilm(film)
  let [had, most]: [number[], number] = [[0, 0], 0]
  for (let time = 7.5; time < 14; time += 1 / 60) {
    run.go(time, Infinity)
    const { towardX, towardY, keyStrength } = player.light()
    const now = [towardX * keyStrength, towardY * keyStrength]
    if (time > 7.6) most = Math.max(most, Math.hypot(now[0] - had[0], now[1] - had[1]))
    had = now
  }
  assert.ok(most < 0.12, String(most))
})

test('what a light needs is had ready for a picture that is to light her, too', async () => {
  const wants = async (segment: Partial<Segment>) => {
    const run = { shaded: false, disposed: true, manifest: {}, atlasUrl: '' }
    await FigureRun.prototype.shade.call(run as never, { segments: [{ row: 'backdrop', kind: 'picture', media: 'm', ...segment }] } as unknown as Film)
    return run.shaded
  }
  assert.deepEqual([await wants({}), await wants({ lights: 0.5 })], [false, true])
})

test('come to in the midst of a film, her clock is what it is in all of it', () => {
  const cut = (id: string, start: number) => ({ id, row: 'her', part: 'head', kind: 'left', start, duration: 2, amount: 1, cut: 'in' }) as Segment
  const clocked = (film: Film) => {
    const { player, run } = made()
    const tick = player.tick.bind(player)
    const one = { run, clock: 0, go: (time: number) => { while (!run.go(time, Infinity)) { /* on her way */ } return one.clock } }
    player.tick = seconds => { one.clock += seconds; tick(seconds) }
    run.setFilm(film)
    return one
  }
  for (const fps of [24, 30, 60]) for (const cuts of [[], [5], [0, 5, 9], [9.4]]) {
    const film = filmOf(...cuts.map((at, index) => cut(`c${index}`, at)))
    const [whole, part, first] = [clocked(film), clocked(film), Math.round(9.5 * fps)]
    for (let frame = 0; frame < first; frame += 1) {
      whole.go(frame / fps)
      part.run.pass(frame / fps)
    }
    assert.equal(part.clock, 0)
    for (let frame = first; frame < 12 * fps; frame += 1) {
      const [is, wanted] = [part.go(frame / fps), whole.go(frame / fps)]
      assert.ok(Math.abs(is - wanted) < 1e-6, `${fps} fps, cut at ${cuts}, frame ${frame}: ${is}, not ${wanted}`)
    }
  }
})

test('a hand that is up has been so for as long as in all of it', () => {
  const raise = (id: string, start: number, duration: number, more: Partial<Segment> = {}) => ({ id, row: 'her', part: 'gesture', kind: 'wave', side: 'R', start, duration, amount: 1, ...more }) as Segment
  const cut = { id: 'c', row: 'her', part: 'head', kind: 'left', start: 8, duration: 2, amount: 1, cut: 'in' } as Segment
  assert.equal(raisedBy(filmOf(), 12), 12)
  assert.equal(raisedBy(filmOf(raise('a', 2, 3)), 12), 12)
  assert.equal(raisedBy(filmOf(raise('a', 2, 3, { then: 'hold' }), raise('b', 5, 1, { side: 'L' })), 12), 2)
  // One that was held until the next, which was lowered; and one that went on from another.
  assert.equal(raisedBy(filmOf(raise('a', 2, 3, { then: 'hold' }), raise('b', 6, 2)), 12), 12)
  assert.equal(raisedBy(filmOf(raise('a', 2, 3, { then: 'hold' }), raise('b', 6, 8)), 12), 2)
  for (const segments of [[raise('a', 3, 2, { then: 'hold' })], [raise('a', 3, 15), cut], [raise('a', 3, 15, { then: 'hold' }), { ...cut, cut: 'both' as const }]]) {
    const film = filmOf(...segments)
    const counted = () => {
      const { player, run } = made()
      const tick = player.tick.bind(player)
      const one = { run, up: 0, now: false }
      player.set = ((driver: Record<string, unknown>) => { one.now = Object.entries(driver).some(([name, value]) => name.startsWith('hand') && value === 1) }) as never
      // Of a long tick a quarter of a second is played, as by hers.
      player.tick = seconds => { one.up = one.now ? one.up + Math.min(0.25, seconds) : 0; tick(seconds) }
      run.setFilm(film)
      return one
    }
    const [whole, part] = [counted(), counted()]
    const first = 12 * 30
    for (let frame = 0; frame <= first + 30; frame += 1) {
      while (!whole.run.go(frame / 30, Infinity)) { /* on her way */ }
      if (frame < first && frame / 30 < raisedBy(film, 12) - 0.5) part.run.pass(frame / 30)
      else while (!part.run.go(frame / 30, Infinity)) { /* on her way */ }
    }
    assert.ok(whole.up > 9, `${whole.up}`)
    assert.ok(Math.abs(whole.up - part.up) < 1e-6, `${whole.up} ${part.up}`)
  }
})

test('a light comes from the same side of the picture however one is turned or mirrored there', () => {
  const at = (angle: number) => { const { towardX, towardY } = resolveFigureLight({ angle } as FigureLight); return [towardX, towardY].map(value => Math.round(value * 1000) / 1000 + 0) }
  const seen = (stand: object) => at(turnedLight({ angle: 30 } as FigureLight, stand)!.angle!)
  assert.deepEqual(seen({ flip: true }), at(150))
  assert.deepEqual(seen({ angle: 45 }), at(75))
  assert.deepEqual(seen({ angle: 45, flip: true }), at(105))
  assert.equal(turnedLight(null, { flip: true }), null)
})

test('one whose graphics were taken says so, and draws nothing over what is there; one let go of does not', () => {
  const { run } = made()
  run.setFilm(filmOf())
  assert.equal(run.gone, false)
  Object.assign(run, { graphics: { isContextLost: () => true } })
  assert.equal(run.gone, true)
  assert.throws(() => run.go(1, Infinity), /figure-lost/)
  assert.throws(() => run.show(1), /figure-lost/)
  Object.assign(run, { disposed: true })
  assert.equal(run.gone, false)
})
