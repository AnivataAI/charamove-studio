import type { Picture } from './picture.ts'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { changed, countOf, hiddenIn, put, readChanges, redone, sameLayers, settled, UNCHANGED, UNTOUCHED, undone } from './adjust/changes.ts'
import { modelWith, openToAdjust, written } from './adjust/write.ts'
import { blank } from './picture.ts'
import { readLivLiv } from './read.ts'
import { encodePng, findZipRoot, parseZip, writeZip, zipFileView } from './zip.ts'

const square = (colour: number[], size = 8): Picture => ({ ...blank(size, size), data: Uint8ClampedArray.from({ length: size * size * 4 }, (_, at) => colour[at % 4]) })
const RED = square([200, 40, 40, 255])
const text = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))
const layer = (id: string, more = {}) => ({ id, texture: `textures/${id}.png`, x: 100, y: 100, w: 8, h: 8, group: 'head', depth: 0, ...more })

/** A character as LivLiv writes one, with something of another program's in it. */
async function character(more = {}, meta = {}): Promise<Uint8Array> {
  const model = {
    format: 'livliv-model', version: 4, name: 'Liv', canvas: [400, 600],
    meta: { generator: { name: 'LivLiv', build: '1' }, author: { name: 'Someone' }, license: { id: 'LicenseRef-LivLiv-Terms' }, watermark: { kind: 'none' }, ...meta },
    anchors: { head: { cx: 200, cy: 150, rx: 70, ry: 90 }, face: [130, 70, 270, 240], neck_y: 240, top_y: 20, bottom_y: 580, hair_root_y: 60 },
    tuning: { turn: 1.2, nod: 1, hair: 1, hair_front: 0.8, breath: 1 },
    rig: { yaw: 0.27, pitch: 0.22, roll: 0.5, bulge: 0.6, body: { yaw: 0.35, roll: 0.3, breath: 1, bust: 0 }, chains: [{ id: 'ribbon', attach: 'head', points: [[150, 80], [150, 140]], k: [40, 20], damp: 3, drive: 1, hang: 0.8, wind: 0.5 }], parts: [{ id: 'ear', kind: 'ear', layers: ['hat'], pivot: [100, 100] }] },
    toggles: [{ id: 'hat', default: true, label: { en: 'Hat' } }, { id: 'a', group: 'top', default: true, label: { en: 'A' } }, { id: 'b', group: 'top', default: false, label: { en: 'B' } }],
    layers: [layer('back_hair', { group: 'hair_back', depth: -0.2 }), layer('face'), layer('eye_L', { role: 'eye_L', mask: 'textures/mask.png' }), layer('iris_L', { role: 'iris_L', clip: 'eye_L' }), layer('hat', { toggle: 'hat', bones: ['ribbon'] }), layer('pin', { texture: 'textures/hat.png' })],
    'x-other': { kept: true },
    ...more,
  }
  const png = await encodePng(RED)
  return writeZip([{ name: 'Liv/model.json', data: text(model) }, { name: 'Liv/LICENSE.txt', data: text('terms') }, { name: 'Liv/notes/other.bin', data: new Uint8Array([1, 2, 3]) }, ...['back_hair', 'face', 'eye_L', 'iris_L', 'hat', 'mask'].map(id => ({ name: `Liv/textures/${id}.png`, data: png }))], 'Liv/model.json')
}
/** Pictures are unpacked by the browser: here all of them are the red square. */
const unpack = async (_files: unknown, { w, h }: { w: number, h: number }, _path: string) => ({ ...RED, width: w, height: h })
const rawOf = async (bytes: Uint8Array) => JSON.parse(await (await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))).files.get('model.json')!.text())

test('a slider that is held is one step, and each other change its own', () => {
  let edited = UNTOUCHED
  for (const turn of [1.1, 1.2, 1.3]) edited = changed(edited, { feel: put(edited.now.feel, 'turn', turn, 1) }, 'feel turn')
  edited = changed(settled(edited), { feel: put(edited.now.feel, 'turn', 1.4, 1) }, 'feel turn')
  edited = changed(edited, { hidden: ['hat'] })
  assert.deepEqual([edited.past.length, countOf(edited.now)], [3, 2])
  const back = undone(undone(edited))
  assert.deepEqual([back.now.feel, back.now.hidden, back.future.length], [{ turn: 1.3 }, [], 2])
  assert.deepEqual([undone(undone(back)).now, redone(redone(back)).now], [UNCHANGED, edited.now])
  assert.equal(countOf(changed(edited, { feel: put(edited.now.feel, 'turn', 1, 1), hidden: [] }).now), 0, 'as it was is not a change')
  assert.ok(sameLayers(back.now, edited.now) && !sameLayers(edited.now, changed(edited, { depths: { face: 0.1 } }).now))
})

test('what is changed is in the file, and all else is in it byte for byte', async () => {
  const bytes = await character()
  const opened = await openToAdjust(bytes)
  const changes = { ...UNCHANGED, feel: { hair: 1.5, turn: 2 }, worn: { b: true }, swings: { ribbon: { damp: 0.5 } }, order: ['face', 'back_hair', 'eye_L', 'iris_L', 'pin', 'hat'], depths: { pin: 0.1 } }
  const made = await written(opened, changes, '9.9')
  const [before, raw] = [await rawOf(bytes), await rawOf(made)]
  // Hair before the face has a number of its own; and a head turns no farther than on livliv.ai.
  assert.deepEqual(raw.tuning, { turn: 1.5, nod: 1, hair: 1.5, hair_front: 1.2, breath: 1, gaze: 1 })
  assert.deepEqual(raw.toggles.map((toggle: { default: boolean }) => toggle.default), [true, false, true], 'one of a group at most')
  assert.deepEqual(raw.rig.chains, [{ ...before.rig.chains[0], damp: 1.5 }])
  assert.deepEqual(raw.layers.map(({ id, depth }: { id: string, depth: number }) => [id, depth]), [['face', 0], ['back_hair', -0.2], ['eye_L', 0], ['iris_L', 0], ['pin', 0.1], ['hat', 0]])
  assert.deepEqual([raw['x-other'], raw.meta], [before['x-other'], { ...before.meta, generator: { name: 'Charamove Studio', build: '9.9' } }])
  const [from, to] = [parseZip(bytes), parseZip(made)]
  assert.equal(findZipRoot(to), 'Liv/')
  const files = (archive: typeof from) => [...zipFileView(archive, 'Liv/').files].filter(([path]) => path !== 'model.json').map(([path, { dataStart, dataEnd }]) => [path, archive.bytes.slice(dataStart, dataEnd)] as const)
  assert.deepEqual(files(to), files(from))
})

test('a layer taken out takes with it what is drawn only within it, and is named nowhere any more', async () => {
  const opened = await openToAdjust(await character())
  assert.deepEqual([...hiddenIn(opened.file.model, ['eye_L'])], ['eye_L', 'iris_L'])
  const raw = await rawOf(await written(opened, { ...UNCHANGED, hidden: ['eye_L', 'hat'] }, '1'))
  assert.deepEqual(raw.layers.map(({ id }: { id: string }) => id), ['back_hair', 'face', 'pin'])
  assert.deepEqual(raw.rig.parts, [])
})

test('a layer that is coloured or has another picture gets one of its own: others may be drawn from the same', async () => {
  const opened = await openToAdjust(await character())
  const { raw, added } = await modelWith(opened, { ...UNCHANGED, shades: { hat: { hue: 120, saturation: 0, lightness: 0 }, eye_L: { hue: 0, saturation: 0, lightness: 10 } }, pictures: { face: await encodePng(RED) } }, unpack)
  const of = (id: string) => (raw.layers as { id: string, texture: string, mask?: string }[]).find(layer => layer.id === id)!
  assert.deepEqual([of('hat').texture, of('pin').texture, of('eye_L').mask], ['textures/hat-studio.png', 'textures/hat.png', 'textures/mask.png'])
  assert.deepEqual([...added.keys()].sort(), ['textures/eye_L-studio.png', 'textures/face-studio.png', 'textures/hat-studio.png'])
  const green = await encodePng(square([40, 200, 40, 255]))
  assert.deepEqual(added.get('textures/hat-studio.png'), green, 'red a third of the way round is green')
  const made = await readLivLiv(new Blob([await written(opened, { ...UNCHANGED, shades: { hat: { hue: 120, saturation: 0, lightness: 0 } } }, '1', unpack) as Uint8Array<ArrayBuffer>]))
  assert.deepEqual(new Uint8Array(await made.files.get('textures/hat-studio.png')!.arrayBuffer()), green)
})

test('one in the first format keeps its mark where that says it', async () => {
  const png = await encodePng(RED)
  const old = { format: 'livemaker-puppet', version: 3, name: 'Old', canvas: [400, 600], watermark: 'LivLiv', tuning: { turn: 1, hair: 1, hairFront: 0.5 }, anchors: { head: { cx: 200, cy: 150, rx: 70, ry: 90 }, face: [130, 70, 270, 240], neck_y: 240, top_y: 20, bottom_y: 580, hair_root_y: 60 }, rig: {}, layers: [{ ...layer('face'), webp: false }] }
  const opened = await openToAdjust(writeZip([{ name: 'model.json', data: text(old) }, { name: 'textures/face.png', data: png }]))
  assert.equal(opened.rights.pixels, 'livliv-pixels-locked')
  const made = await written(opened, { ...UNCHANGED, feel: { hair: 2 } }, '1')
  const raw = await rawOf(made)
  assert.deepEqual([raw.tuning.hair, raw.tuning.hairFront, raw.watermark, raw.meta], [2, 1, 'LivLiv', undefined])
  assert.equal((await openToAdjust(made)).file.about.watermark.kind, 'livliv')
})

test('what was left unsaved is read as far as it still fits', async () => {
  const { file: { model } } = await openToAdjust(await character())
  const changes = { ...UNCHANGED, feel: { hair: 1.5 }, worn: { hat: false }, swings: { ribbon: { wind: 2 } }, hidden: ['pin'], order: model.layers.map(({ id }) => id).toReversed(), depths: { hat: 0.2 }, shades: { hat: { hue: 10, saturation: 0, lightness: 0 } } }
  assert.deepEqual(readChanges(JSON.parse(JSON.stringify(changes)), model), changes)
  assert.deepEqual(readChanges({ feel: { hair: 9, tail: 1 }, worn: { hat: 1 }, swings: { gone: { wind: 1 }, ribbon: 3 }, hidden: ['gone', 4], order: ['face'], depths: { hat: 'x' }, shades: { hat: { hue: 999 } } }, model), UNCHANGED)
  for (const kept of [null, 'x', [], 3]) assert.deepEqual(readChanges(kept, model), UNCHANGED)
})

const [NANA, D03FT] = [process.env.LIVLIV_NANA_PATH ?? '', process.env.LIVLIV_D03FT_PATH ?? '']
test('characters as they are had from livliv.ai', { skip: !existsSync(NANA) || !existsSync(D03FT) }, async () => {
  for (const path of [NANA, D03FT]) {
    const opened = await openToAdjust(new Uint8Array(readFileSync(path)))
    const { model } = opened.file
    const made = await openToAdjust(await written(opened, { ...UNCHANGED, feel: { hair: 1.35 }, hidden: [model.layers.at(-1)!.id] }, '1'))
    assert.equal(made.file.model.layers.length, model.layers.length - 1)
    assert.equal(made.file.model.tuning?.hair, Math.round((model.tuning?.hair ?? 1) * 135) / 100)
    assert.deepEqual([made.file.about, made.file.keyforms === undefined], [opened.file.about, opened.file.keyforms === undefined])
  }
})

test('one had on the Market is not written with changes in it', async () => {
  const opened = await openToAdjust(await character(), { shelf: 'market', id: 'maple' })
  await assert.rejects(written(opened, { ...UNTOUCHED.now, feel: { turn: 1.1 } }, '9.9', unpack), /livliv-market-locked/)
})
