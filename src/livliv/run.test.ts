import type { ModelDef } from '@livliv-dev/player/runtime'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readModel } from '@livliv-dev/player/runtime'
import { done } from '../animate/commands.ts'
import { newFilm } from '../animate/document.ts'
import { aboutOf } from './about.ts'
import { LivLivRun } from './run.ts'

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
  ],
} as unknown as ModelDef)
const file = { files: new Map([['textures/a.png', new Blob(['a'])]]), model, keyforms: undefined, about: aboutOf(model) }

const move = (part: string, kind: string, start: number, duration: number) => ({ do: 'add' as const, segment: { row: 'her' as const, part: part as never, kind, start, duration, amount: 1, fadeIn: 0.2, fadeOut: 0.2 } })
const film = done({ ...newFilm('a', ''), seconds: 8 }, [move('body', 'rise', 1, 2), move('head', 'turn-left', 0.5, 2), move('body', 'sway', 3.5, 3), move('body', 'giggle', 1.2, 1.8), move('body', 'gasp', 4, 1.35), { do: 'add', segment: { row: 'her', part: 'motion', kind: 'curves', start: 5, duration: 1.5, amount: 1, values: { torso: 0.8, follow: 0.2 } } }], 'hand')
const made = async () => {
  const run = await LivLivRun.make(file, 300)
  run.setFilm(film)
  return run
}
/** Where all that is drawn of it is at `time`. */
const at = (run: LivLivRun, time: number) => {
  assert.ok(run.go(time, Infinity))
  return (run as unknown as { puppet: { layers: { out: Float32Array }[] } }).puppet.layers.map(({ out }) => [...out])
}

test('however a time is come to, she is the same there: played to, jumped to, drawn at another size, or after her graphics were gone', async () => {
  const [played, jumped] = [await made(), await made()]
  const seen = new Map<number, number[][]>()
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
