import type { ModelDef } from '@livliv-dev/player/runtime'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readModel } from '@livliv-dev/player/runtime'
import { done } from '../animate/commands.ts'
import { compose, type Shown } from '../animate/compose.ts'
import { newFilm } from '../animate/document.ts'
import { FigureRun } from '../animate/figureRun.ts'
import type { ToggleSlot } from './toggles.ts'
import { aboutOf } from './about.ts'
import { LivLivRun } from './run.ts'
import { togglesOf } from './toggles.ts'

/** A page whose graphics draw nothing, and can be taken away. */
let lost = false
const nothing = new Proxy({}, { get: (_, name: string) => (name === 'getImageData' ? (_x: number, _y: number, width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(Math.round(width) * Math.round(height) * 4).fill(255) }) : () => ({})), set: () => true })
const graphics = () => new Proxy({}, { get: (_, name: string) => (name === 'isContextLost' ? () => lost : name === 'getError' ? () => 0 : name === 'getExtension' ? () => null : name === 'getParameter' ? () => 8192 : /^[A-Z_0-9]+$/.test(name) ? 1 : () => (/Parameter|Status/.test(name) ? true : {})) })
class Canvas extends EventTarget {
  width = 1
  height = 1
  private gl: unknown
  getContext(kind: string) { return kind === 'webgl2' ? this.gl ??= graphics() : nothing }
}
class Picture {
  width = 64
  height = 64
  naturalWidth = 64
  naturalHeight = 64
  onload?: () => void
  set src(_: string) { queueMicrotask(() => this.onload?.()) }
}
Object.assign(globalThis, { window: { devicePixelRatio: 2 }, document: { createElement: () => new Canvas() }, Image: Picture })

/** A body with something soft on it, and hair. */
const model = readModel({
  format: 'livliv-model', version: 4, name: 'a', canvas: [400, 600], profile: { id: 'anime_half', facing: 'front' },
  rig: {
    yaw: 0.33, pitch: 0.24, roll: 0.55, bulge: 0.85, hair: { front: [140, 11, 0.022, 70, 7], back: [73, 6.8, 0.06, 36, 4.3] }, hair_limit: 0.25, wind: 1, breath: 1, sway: 1, brow: 0.06,
    body: { yaw: 0.455, roll: 0.3, breath: 1.3, bust: 0 }, bulge_extent: [1.4, 1.35, 1, 1, 0.4], neck: { twist: 0.35, reach: 0.45 }, jaw: 0.02,
    parts: [{ kind: 'mass', id: 'soft', lobes: [{ center: [200, 380], radius: [60, 60] }], max: 30, drive: 3 }],
  },
  anchors: { head: { cx: 200, cy: 150, rx: 70, ry: 90 }, face: [140, 90, 260, 230], neck_y: 240, top_y: 40, bottom_y: 599, hair_root_y: 70, eyes: [[160, 140, 190, 160], [210, 140, 240, 160]], brows: [[160, 120, 190, 128], [210, 120, 240, 128]], jaw: { top: 190, chin: 235, half: 0, open: 0, round: 0, wide: 0 } },
  layers: [
    { id: 'hair', texture: 'textures/a.png', x: 110, y: 40, w: 180, h: 260, group: 'hair_back', depth: -0.3 },
    { id: 'body', texture: 'textures/a.png', x: 40, y: 230, w: 320, h: 370, group: 'body', depth: 0 },
    { id: 'face', texture: 'textures/a.png', x: 130, y: 70, w: 140, h: 170, group: 'head', depth: 0 },
    { id: 'expr_x_wink', role: 'expr', expression: 'x_wink', texture: 'textures/a.png', x: 130, y: 70, w: 140, h: 170, group: 'head', depth: 0 },
  ],
  expressions: [{ id: 'x_wink', label: { zh: '眨眼笑', en: 'Wink' } }],
  toggles: [{ id: 'hat', label: { en: 'Hat', zh: '帽子' } }, { id: 'bow_a', group: 'bow' }, { id: 'bow_b', group: 'bow', default: false }],
  tuning: { turn: 0.8, nod: 1, hair: 0.9, breath: 1, gaze: 0.8 },
} as unknown as ModelDef)
const file = { files: new Map([['textures/a.png', new Blob(['a'])]]), model, keyforms: undefined, about: aboutOf(model) }

const move = (part: string, kind: string, start: number, duration: number) => ({ do: 'add' as const, segment: { row: 'her' as const, part: part as never, kind, start, duration, amount: 1, fadeIn: 0.2, fadeOut: 0.2 } })
const film = done({ ...newFilm('a', ''), seconds: 8 }, [move('body', 'rise', 1, 2), move('head', 'turn-left', 0.5, 2), move('body', 'sway', 3.5, 3), move('body', 'giggle', 1.2, 1.8), move('body', 'gasp', 4, 1.35), { do: 'add', segment: { row: 'her', part: 'motion', kind: 'curves', start: 5, duration: 1.5, amount: 1, values: { torso: 0.8, follow: 0.2 } } }], 'hand')
const made = async () => {
  const run = await LivLivRun.make(file, 300)
  run.setFilm(film)
  return run
}
/** Where all drawn layers of it are at `time` (skips invisible expr layers whose `out` buffer is not updated while hidden). */
const at = (run: LivLivRun, time: number) => {
  assert.ok(run.go(time, Infinity))
  const puppet = (run as unknown as { puppet: { layers: { def: { role?: string, param?: string }, out: Float32Array }[], expr: Record<string, number> } }).puppet
  return puppet.layers.map(({ def: { role, param }, out }) => (role === 'expr' && !(puppet.expr[param ?? 'smile'] > 0) ? null : [...out]))
}

test('however a time is come to, she is the same there: played to, jumped to, drawn at another size, or after her graphics were gone', async () => {
  const [played, jumped] = [await made(), await made()]
  const seen = new Map<number, (number[] | null)[]>()
  for (let frame = 0; frame <= 210; frame += 1) seen.set(frame, at(played, frame / 30))
  assert.notDeepEqual(seen.get(0), seen.get(45))
  jumped.fit(417)
  for (const frame of [200, 45, 46, 130, 3, 61]) assert.deepEqual(at(jumped, frame / 30), seen.get(frame), `at frame ${frame}`)
  const canvas = jumped.canvas as unknown as EventTarget
  at(jumped, 2)
  lost = true
  canvas.dispatchEvent(new Event('webglcontextlost'))
  assert.equal(jumped.go(2.1, Infinity), false)
  assert.equal(jumped.gone, false)
  lost = false
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  for (let wait = 0; wait < 100 && !jumped.go(2.1, Infinity); wait += 1) await new Promise(resolve => setTimeout(resolve, 5))
  for (const frame of [63, 64, 70, 90, 150]) assert.deepEqual(at(jumped, frame / 30), seen.get(frame), `at frame ${frame}, given back`)
})

test('one whose pictures cannot be had again is gone, and says so', async () => {
  const pictures = new Map(file.files)
  const run = await LivLivRun.make({ ...file, files: pictures }, 300)
  run.setFilm(film)
  pictures.clear()
  const canvas = run.canvas as unknown as EventTarget
  canvas.dispatchEvent(new Event('webglcontextlost'))
  canvas.dispatchEvent(new Event('webglcontextrestored'))
  for (let wait = 0; wait < 100 && !run.gone; wait += 1) await new Promise(resolve => setTimeout(resolve, 5))
  assert.throws(() => run.go(1, 10), /figure-lost/)
})

test('toggles, feel, and own faces apply deterministically and match between play and seek', async () => {
  const withOwn = done(film, [move('face', 'livliv:x_wink', 1, 2), move('face', 'livliv:missing_face', 4, 1)], 'hand')
  const chosen = { toggles: { hat: false, bow_b: true }, feel: { turn: 1.5, hair: 1.3 } }
  const [a, b, plain] = await Promise.all([
    LivLivRun.make(file, 300, chosen),
    LivLivRun.make(file, 300, chosen),
    LivLivRun.make(file, 300, { feel: { turn: 1, nod: 1, hair: 1, breath: 1, gaze: 1 } }),
  ])
  const puppetA = (a as unknown as { puppet: { toggles: readonly ToggleSlot[], tuning: Record<string, number>, expr: Record<string, number> } }).puppet
  const told = ({ id, group, defaultOn }: ToggleSlot) => [id, group, defaultOn]
  assert.deepEqual(puppetA.toggles.map(told), [['hat', null, true], ['bow_a', 'bow', true], ['bow_b', 'bow', false]])
  assert.deepEqual(togglesOf(model).map(told), puppetA.toggles.map(told))
  assert.ok(Math.abs(puppetA.tuning.turn - 1.2) < 1e-6)
  assert.ok(Math.abs(puppetA.tuning.hair - 1.17) < 1e-6)

  a.setFilm(withOwn)
  b.setFilm(withOwn)
  plain.setFilm(film)
  const seen = new Map<number, (number[] | null)[]>()
  for (let frame = 0; frame <= 160; frame += 1) seen.set(frame, at(a, frame / 30))
  for (const frame of [150, 60, 45, 130, 0]) assert.deepEqual(at(b, frame / 30), seen.get(frame), `toggles seek at frame ${frame}`)

  at(a, 2)
  assert.ok((puppetA.expr.x_wink ?? 0) > 0.9)
  assert.doesNotThrow(() => at(a, 4.5))

  const base = await made()
  assert.deepEqual(at(plain, 2), at(base, 2))
})

test('mid-timeline part: toggle segments switch deterministically and match between play and random seek', async () => {
  const withToggles = done(film, [
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:hat', start: 0.5, duration: 1.5, amount: 0 } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:bow_b', start: 1.0, duration: 1.5, amount: 1 } },
  ], 'hand')
  const [play, seek] = await Promise.all([LivLivRun.make(file, 300), LivLivRun.make(file, 300)])
  play.setFilm(withToggles)
  seek.setFilm(withToggles)

  const toggleHistory = (run: LivLivRun) => {
    const puppet = (run as unknown as { puppet: { setToggles: (map: Record<string, boolean>, instant?: boolean) => void } }).puppet
    const orig = puppet.setToggles.bind(puppet)
    let last: Record<string, boolean> | null = null
    puppet.setToggles = (map: Record<string, boolean>, instant?: boolean) => {
      last = { ...map }
      orig(map, instant)
    }
    return () => last
  }
  const lastPlay = toggleHistory(play)
  const lastSeek = toggleHistory(seek)

  const seenFrames = new Map<number, (number[] | null)[]>()
  const seenToggles = new Map<number, Record<string, boolean> | null>()
  for (let frame = 0; frame <= 105; frame += 1) {
    seenFrames.set(frame, at(play, frame / 30))
    seenToggles.set(frame, lastPlay())
  }
  assert.deepEqual(seenToggles.get(6), { hat: true, bow_a: true, bow_b: false })
  assert.deepEqual(seenToggles.get(21), { hat: false, bow_a: true, bow_b: false })
  assert.deepEqual(seenToggles.get(45), { hat: false, bow_a: false, bow_b: true })
  assert.deepEqual(seenToggles.get(66), { hat: true, bow_a: false, bow_b: true })
  assert.deepEqual(seenToggles.get(90), { hat: true, bow_a: true, bow_b: false })

  for (const frame of [90, 45, 6, 66, 21, 0, 105]) {
    assert.deepEqual(at(seek, frame / 30), seenFrames.get(frame), `toggle seek frame ${frame}`)
    assert.deepEqual(lastSeek(), seenToggles.get(frame), `toggle seek toggles ${frame}`)
  }
})

test('dispose releases WebGL context cleanly on WebKit without preventing context loss or losing an already-lost context', async () => {
  const run = await made()
  const activeEvent = new Event('webglcontextlost', { cancelable: true })
  run.canvas.dispatchEvent(activeEvent)
  assert.equal(activeEvent.defaultPrevented, true, 'live run asks WebGL to restore a lost context')

  run.dispose()
  assert.deepEqual([run.canvas.width, run.canvas.height], [0, 0])
  const disposedEvent = new Event('webglcontextlost', { cancelable: true })
  run.canvas.dispatchEvent(disposedEvent)
  assert.equal(disposedEvent.defaultPrevented, false, 'disposed run must not keep WebKit context slot reserved for restore')

  const run2 = await made()
  let loseCalls = 0
  const puppet2 = (run2 as unknown as { puppet: { gl: unknown } }).puppet
  puppet2.gl = new Proxy(puppet2.gl as object, {
    get(target, prop) {
      if (prop === 'isContextLost') return () => true
      if (prop === 'getExtension') return () => ({ loseContext: () => { loseCalls += 1 } })
      return Reflect.get(target, prop)
    },
  })
  run2.dispose()
  run2.dispose()
  assert.equal(loseCalls, 0)
})

test('multi-cast compose deduplicates identical signKey watermarks without skipping distinct marks', async () => {
  const mkShown = (signKey?: string, onSign?: () => void): Shown => ({
    canvas: new Canvas() as unknown as HTMLCanvasElement,
    size: { width: 100, height: 100 },
    face: null,
    leans: {},
    signKey,
    ...(onSign ? { sign: onSign } : {}),
  })
  const calls: string[] = []
  const unsigned = mkShown(undefined)
  const livA = mkShown('livliv:corner', () => calls.push('livA'))
  const livB = mkShown('livliv:corner', () => calls.push('livB'))
  const textC = mkShown('text:Studio', () => calls.push('textC'))
  const cast = new Map<string | undefined, Shown>([[undefined, unsigned], ['a', livA], ['b', livB], ['c', textC]])
  const lead: Shown = { ...unsigned, cast }
  const stage = done({ ...newFilm('m', 'm'), seconds: 4, figure: { key: 'ours:0', package: 'p0', name: 'Zero' } }, [
    { do: 'join', id: 'a', figure: { key: 'livliv:' + '1'.repeat(64), package: '1'.repeat(64), name: 'A', kind: 'livliv' }, stand: { x: 0.3, y: 1, size: 1 } },
    { do: 'join', id: 'b', figure: { key: 'livliv:' + '2'.repeat(64), package: '2'.repeat(64), name: 'B', kind: 'livliv' }, stand: { x: 0.5, y: 1, size: 1 } },
    { do: 'join', id: 'c', figure: { key: 'livliv:' + '3'.repeat(64), package: '3'.repeat(64), name: 'C', kind: 'livliv' }, stand: { x: 0.7, y: 1, size: 1 } },
  ], 'hand')
  const ctx = {
    canvas: { width: 640, height: 360 },
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingQuality: 'high',
    fillStyle: '',
    setTransform() {},
    getTransform() { return {} },
    fillRect() {},
    clearRect() {},
    drawImage() {},
    translate() {},
    rotate() {},
    scale() {},
  }
  compose(ctx as never, stage, 1.0, lead, null)
  assert.deepEqual(calls, ['livA', 'textC'])

  const cornerCalls: string[] = []
  const cornerBrand = { drawCornerLogo: () => cornerCalls.push('corner'), drawWatermark: () => {}, drawMarkText: () => {} }
  const nativeRun = Object.assign(Object.create(LivLivRun.prototype), {
    file: { ...file, about: aboutOf({ name: 'a', meta: { watermark: { kind: 'livliv', center: false } } } as unknown as ModelDef) },
    player: { brand: cornerBrand },
    canvas: new Canvas(),
    size: { width: 100, height: 100 },
    face: null,
    leans: {},
  })
  const convertedRun = Object.assign(Object.create(FigureRun.prototype), {
    brand: cornerBrand,
    manifest: { anime25dPlayback: { pixelCanvas: { width: 100, height: 100 }, madeFrom: { format: 'livliv', name: 'a', watermark: { kind: 'livliv', center: false }, lost: {} } } },
    canvas: new Canvas(),
    leans: {},
  })
  const mixedCast = new Map<string | undefined, Shown>([[undefined, nativeRun], ['conv', convertedRun]])
  nativeRun.cast = mixedCast
  convertedRun.cast = mixedCast
  const mixedFilm = done({
    ...newFilm('mx', 'mx'),
    seconds: 4,
    figure: { key: 'livliv:' + '1'.repeat(64), package: '1'.repeat(64), name: 'Native', kind: 'livliv' },
  }, [
    { do: 'join', id: 'conv', figure: { key: 'ours:1', package: 'p1', name: 'Converted' }, stand: { x: 0.7, y: 1, size: 1 } },
  ], 'hand')
  const mixedCtx = { ...ctx, save() {}, restore() {} }
  assert.equal(nativeRun.signKey, 'livliv:corner')
  assert.equal(convertedRun.signKey, 'livliv:corner')
  compose(mixedCtx as never, mixedFilm, 1.0, nativeRun, null)
  assert.equal(cornerCalls.length, 1)

  const run = await made()
  assert.equal(run.signKey, 'none')
  run.dispose()
})
