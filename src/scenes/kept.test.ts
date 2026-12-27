import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onlySteers } from './uses.ts'
import type { StudioHost } from '../host.ts'
import type { SceneValues } from './params.ts'
import type { Film, Segment } from '../animate/document.ts'
import type { SceneParam } from './params.ts'
import { done } from '../animate/commands.ts'
import { newFilm } from '../animate/document.ts'
import { KeptScenes, shown } from '../animate/keptScenes.ts'
import { sceneIn, sceneInstead } from '../animate/sceneSteps.ts'
import { fromFile, isSame, keptOf, readKept, written } from './kept.ts'

const PLAIN = 'export function draw() {}'
const CUT = `export const uses = ['before', 'after']\n${PLAIN}`
const OVER = `export const uses = ['picture']\n${PLAIN}`
const params: SceneParam[] = [{ key: 'speed', name: 'speed', kind: 'number', value: 1, min: 0, max: 9, step: 1 }, { key: 'photo', name: 'photo', kind: 'image', value: null }]
const film = (code: string, segment: Partial<Segment>): [Film, Segment] => {
  const one = { id: 's1', row: 'backdrop', kind: 'code', scene: 'x1', start: 0, duration: 5, amount: 1, source: 'hand', ...segment } as Segment
  return [{ ...newFilm('f', ''), scenes: { x1: { name: 'Rain', code } }, segments: [one] }, one]
}

test('one is kept as it is set, without the pictures of the film it is from', () => {
  const kept = keptOf(...film(PLAIN, { values: { speed: 3, photo: 'm1', gone: 1 } }), params)
  assert.deepEqual(kept, { name: 'Rain', code: PLAIN, group: 'behind', values: { speed: 3 } })
  assert.deepEqual(readKept(JSON.parse(JSON.stringify(written(kept)))), kept)
  assert.equal(keptOf(...film(PLAIN, { row: 'front' }), []).group, 'over')
  assert.equal(keptOf(...film(PLAIN, { row: 'front', duration: 1 }), []).group, 'cut')
  assert.equal(keptOf(...film(CUT, { row: 'front', duration: 4 }), []).group, 'cut')
  assert.ok(isSame(kept, { ...kept, picture: 'data:,' }))
  assert.ok(!isSame(kept, { ...kept, values: { speed: 4 } }))
})

test('the small picture that goes out with one shows nothing of the film but its music', () => {
  const [plain, segment] = film(PLAIN, { values: { speed: 3, photo: 'm1' } })
  const sound = { id: 's2', row: 'sound', kind: 'backing', start: 0, duration: 5, media: 'm2' } as Segment
  const own = { ...plain, media: { m1: { kind: 'picture' }, m2: { kind: 'sound' } }, words: { source: 'secret' }, segments: [segment, sound, { ...segment, id: 's3', row: 'caption', kind: 'line', text: 'secret' }, { ...segment, id: 's4', scene: 'x1' }] } as unknown as Film
  const seen = shown(keptOf(own, segment, params), { film: own, segment })
  assert.deepEqual([seen.segment.values, Object.keys(seen.film.media), seen.film.words], [{ speed: 3 }, ['m2'], undefined])
  assert.deepEqual(seen.film.segments.map(({ id }) => id), ['s2', 's1', 'sung'])
  assert.ok(!JSON.stringify(seen).includes('secret'))
})

test('what a file says is taken only as far as it is sound', () => {
  const good = written({ name: 'a', code: PLAIN, group: 'over' })
  const read = (change: object) => readKept({ ...good, ...change })
  for (const wrong of [{ format: 'x' }, { name: 3 }, { code: '' }, { code: 'x'.repeat(1e6) }]) assert.throws(() => read(wrong), /scene-not-one/)
  for (const wrong of [null, [], 'x', 3]) assert.throws(() => readKept(wrong), /scene-not-one/)
  assert.throws(() => read({ version: 5 }), /scene-newer/)
  // One that is given parts is new to those that knew no more than places.
  const parted = written({ name: 'a', code: "export const uses = ['parts']\nexport function draw() {}", group: 'over' })
  assert.deepEqual([good.version, parted.version, readKept(parted).name], [1, 4, 'a'])
  // A picture is one that is in the file; what cannot be set is left out.
  for (const picture of ['https://a.example/x.png', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,AA" x', 7]) assert.equal(read({ picture }).picture, undefined)
  assert.equal(read({ picture: 'data:image/webp;base64,AAAA' }).picture, 'data:image/webp;base64,AAAA')
  assert.equal(read({ values: { a: {} } }).values, undefined)
  assert.equal(read({ group: 'constructor', code: OVER }).group, 'over')
  assert.deepEqual(Object.keys(read({ more: 1 })), ['name', 'code', 'group'])
})

test('a program alone is a scene too, by what it works on', () => {
  assert.deepEqual(fromFile(`\uFEFF${CUT}`, 'Night Rain.JS'), { name: 'Night Rain', code: CUT, group: 'cut' })
  assert.equal(fromFile(PLAIN, 'a.mjs').group, 'behind')
  assert.throws(() => fromFile('console.log(1)', 'a.js'), /scene-not-one/)
  assert.throws(() => fromFile('{', 'a.charascene'), /scene-not-one/)
  assert.equal(fromFile('\uFEFF' + JSON.stringify(written({ name: 'b', code: PLAIN, group: 'cut' })), 'a.CharaScene').name, 'b')
})

test('one goes into a film as it was set, and in the place of another with nothing of that', () => {
  const plain = { ...newFilm('f', ''), seconds: 20 }
  const { id, steps } = sceneIn(plain, { ...keptOf(...film(PLAIN, { values: { speed: 3 } }), params) }, 'backdrop', 0)
  const one = done(plain, steps, 'hand')
  assert.deepEqual(one.segments[0].values, { speed: 3 })
  assert.deepEqual(one.scenes, { x1: { name: 'Rain', code: PLAIN } })
  const set = done(one, [{ do: 'change', id, set: { values: { tint: 1 } } }], 'hand')
  assert.deepEqual(done(set, sceneInstead(set, set.segments[0], { name: 'Rain', code: PLAIN, values: { speed: 5 } }), 'hand').segments[0].values, { speed: 5 })
})

test('the same is kept once; one taken off comes back; what cannot be read is passed over', async () => {
  let all: { id: string, scene: unknown }[] = [{ id: 'bad', scene: {} }]
  const files: string[] = []
  const host = {
    keptScenes: async () => all,
    keepScene: async (scene: object) => { const id = `id${all.length}`; all = [{ id, scene }, ...all]; return id },
    removeScene: async (id: string) => { all = all.filter(kept => kept.id !== id) },
    sceneText: async () => PLAIN,
    beginFile: async (dir: string, name: string, ext: string) => `${dir}/${name}.${ext}`,
    writeFile: async (_: string, __: number, bytes: Uint8Array) => { files.push(new TextDecoder().decode(bytes)) },
    endFile: async (session: string) => session,
  } as unknown as StudioHost
  const kept = new KeptScenes(host, { sounds: new Map(), pictures: new Map() })
  const first = await kept.take('/a/Rain.js')
  assert.equal(first.scene.name, 'Rain')
  assert.equal((await kept.take('C:\\b\\Rain.js')).id, first.id)
  assert.equal((await kept.read()).length, 1)
  await kept.remove(first.id)
  assert.equal(kept.all!.length, 0)
  await kept.back(first.scene)
  assert.equal(kept.all!.length, 1)
  assert.equal(await kept.write(first.scene, '/out'), '/out/Rain.charascene')
  assert.ok(isSame(fromFile(files[0], 'x.charascene'), first.scene))
})

test('one that only moves the camera is kept as that', () => {
  const file = fromFile("export const params = {}\n// draw nothing\nexport function camera(f) { return {} }", 'Sway.js')
  assert.equal(file.group, 'camera')
  assert.equal(fromFile('export function camera() {}\nexport function draw() {}', 'Both.js').group, 'behind')
})

test('one that draws too does not only move the camera, however it says so', () => {
  const camera = 'export function camera() {}\n'
  for (const draw of ['export async function draw() {}', 'export let draw = 1', 'export const draw = () => {}', 'function draw() {}\nexport { draw }', 'let a = {};export function draw() {}', 'export const way = 1, draw = () => {}']) assert.equal(onlySteers(camera + draw), false, draw)
  for (const alone of [camera, 'export let camera = () => ({})', 'function camera() {}\nexport { camera }', `${camera}// export function draw`]) assert.equal(onlySteers(alone), true, alone)
})

test('one with places in it is of the version that knows them, whether its program says so or not', () => {
  const versionOf = (code: string, values?: SceneValues) => written({ name: 'a', code, group: 'over', ...(values ? { values } : {}) }).version
  const placed = "export const params = { a: { type: 'point', value: { x: 0, y: 0 } } }; export const draw = () => {}"
  assert.deepEqual([versionOf(PLAIN), versionOf(PLAIN, { speed: [{ at: 0, value: 1 }] }), versionOf(placed), versionOf(PLAIN, { a: { x: 0, y: 0 } }), versionOf(PLAIN, { a: [{ at: 0, value: { x: 0, y: 0 } }] })], [1, 2, 3, 3, 3])
})
