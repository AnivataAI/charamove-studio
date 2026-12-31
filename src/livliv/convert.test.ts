import type { ModelDef } from '@livliv-dev/player/runtime'
import type { Picture } from './picture.ts'
import type { Measure } from './turns.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isAnime25DPlayback } from '@charamove/player'
import { FIGURE_FRAME_CLIPS } from '@charamove/player/workbench'
import { pieceRows } from '../edits.ts'
import { clipsFor, facesOf, followed, isWhole, steadied, USUAL } from '../faces.ts'
import { drawingsOf, looksOf } from '../looks.ts'
import { aboutOf } from './about.ts'
import { convert, DRAWN_FACES } from './convert.ts'
import { exportToLivLiv } from './exportLivLiv.ts'
import { alikeIn, faceName, forbidsChanges, madeOf, mayGoOn, sourceOf } from './made.ts'
import { refuseLarge } from './making.ts'
import { modelOf } from './model.ts'
import { blank, scrapsOf } from './picture.ts'
import { signed } from './sign.ts'
import { inTurn, readFrom } from './take.ts'

const layer = (id: string, [x, y, w, h]: number[], more = {}) => ({ id, texture: `${id}.png`, x, y, w, h, group: 'head', depth: 0, ...more })
const eye = (side: string, x: number) => [
  layer(`eye_${side}`, [x, 140, 40, 30], { role: `eye_${side}`, mask: 'mask.png' }),
  layer(`iris_${side}`, [x + 10, 142, 20, 24], { role: `iris_${side}` }),
  layer(`lid_${side}`, [x, 150, 40, 20], { role: `lid_${side}` }),
]
/** A character put together as LivLiv's are. */
const model = (more = {}) => ({
  format: 'livliv-model', version: 4, name: 'Liv', canvas: [400, 600],
  meta: { author: { name: 'Someone' }, license: { id: 'CC-BY-NC-ND-4.0' }, watermark: { kind: 'livliv', center: false } },
  rig: { chains: [{ id: 'lock' }, { id: 'cord' }, { id: 'loose' }], parts: [{}] },
  toggles: [{ id: 'cap' }, { id: 'hat', group: 'top' }, { id: 'veil', group: 'top' }, { id: 'coat', default: false }],
  expressions: [{ id: 'smile', label: 'Smile' }, { id: 'angry', label: 'Angry', labels: { 'zh-CN': '生气', en: 'Angry' } }],
  anchors: { head: { cx: 200, cy: 150, rx: 70, ry: 90 }, neck_y: 240, brows: [[150, 120, 190, 128], [210, 120, 250, 128]] },
  layers: [
    layer('hair', [110, 40, 180, 260], { group: 'hair_back', bones: ['lock'] }),
    layer('body', [40, 230, 320, 370], { group: 'body', bones: ['cord'] }),
    layer('face', [130, 70, 140, 170]),
    ...eye('L', 150), ...eye('R', 210),
    layer('mouth', [180, 195, 40, 24], { role: 'mouth', frames: ['shut.png', 'half.png', 'open.png'] }),
    layer('angry', [130, 70, 140, 170], { role: 'expr', param: 'angry' }),
    layer('coat', [40, 230, 320, 370], { group: 'body', toggle: 'coat' }),
    layer('veil', [110, 30, 180, 90], { group: 'hair_front', toggle: 'veil' }),
  ],
  ...more,
}) as unknown as ModelDef
const COLOURS: Record<string, number[]> = { 'hair.png': [60, 50, 70], 'body.png': [40, 70, 120], 'face.png': [250, 225, 210], 'iris_L.png': [50, 90, 160], 'iris_R.png': [50, 90, 160] }
const pictureOf = ({ w, h }: { w: number, h: number }, path: string): Picture => {
  const data = new Uint8ClampedArray(w * h * 4)
  // An eye, a lid and a mouth are a line on a patch of skin, the eye white under its own.
  const patch = /^(?:eye|lid)_|^(?:shut|half|open|mouth)\./.test(path)
  if (path === 'mask.png') {
    for (let at = 0; at < data.length; at += 4) data.fill(at / 4 % w > 14 && at / 4 % w < 26 && at / 4 > 14 * w && at / 4 < 20 * w ? 255 : 0, at, at + 4)
    return { width: w, height: h, data }
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const inside = x >= 6 && x < w - 6 && y >= 6 && y < h - 6
      const colour = COLOURS[path] ?? (!patch ? [90, 40, 40] : !inside ? COLOURS['face.png'] : path.startsWith('eye') && y >= 9 ? [255, 255, 255] : y < 9 || path === 'open.png' ? [70, 30, 40] : COLOURS['face.png'])
      data.set([...colour, 255], (y * w + x) * 4)
    }
  }
  return { width: w, height: h, data }
}
/** Each layer a square, which slides a little as the head turns. */
const measure: Measure = (angleX, angleY) => model().layers.map(({ id, x, y, w, h }) => {
  const rest = Float32Array.from([x, y, x + w, y, x + w, y + h, x, y + h])
  return { id, rest, out: rest.map((value, at) => value + (at % 2 === 0 ? angleX : angleY) / 3), tri: Uint32Array.from([0, 1, 2, 0, 2, 3]) }
})
const made = (of = model()) => convert(modelOf({ model: of, about: aboutOf(of) }), pictureOf, measure)

test('a character becomes a figure the player takes, the same each time', () => {
  const { playback, atlas } = made()
  assert.ok(isAnime25DPlayback(playback))
  const roles = new Set((playback.layers as { role: string }[]).map(({ role }) => role))
  for (const role of ['back-hair', 'topwear', 'face', 'irides', 'eyewhite', 'eye-close', 'mouth-close', 'mouth-open']) assert.ok(roles.has(role), `${role} of ${[...roles]}`)
  assert.equal(atlas.data.length, atlas.width * atlas.height * 4)
  const again = made()
  assert.deepEqual([again.playback, again.atlas.data.every((value, at) => value === atlas.data[at])], [playback, true])
})

test('it carries whose it is, on what terms, the mark asked for and what was lost', () => {
  const { playback } = made()
  const { about, lost } = madeOf(JSON.parse(JSON.stringify(playback)))!
  assert.deepEqual([about.name, about.author, about.license, about.watermark], ['Liv', { name: 'Someone' }, { id: 'CC-BY-NC-ND-4.0' }, { kind: 'livliv', center: false }])
  assert.deepEqual([lost.laugh, lost.toggles, lost.parts, lost.chains], [false, 4, 1, 1])
  const angry = lost.faces.find(({ id }) => id === 'angry')!
  assert.deepEqual([faceName(angry, 'zh'), faceName(angry, 'ja')], ['生气', 'Angry'])
  assert.deepEqual(alikeIn({ ...lost, faces: [angry, { id: 'x_1', names: {} }] }), { alike: [angry], gone: [{ id: 'x_1', names: {} }] })
  assert.ok(forbidsChanges(about) && !forbidsChanges({ ...about, license: { id: 'CC-BY-NC-SA-4.0' } }) && !forbidsChanges({ ...about, license: null }))
  assert.equal(madeOf({ layers: [] }), null)
})

test('what a package says of a character is not trusted', () => {
  const { about, lost } = madeOf({ madeFrom: { format: 'livliv', name: 7, author: 'x', license: { url: 'javascript:alert(1)' }, watermark: 3, lost: { faces: [null, { id: 'a', names: { en: {} } }, { id: 3 }], toggles: -4, parts: 1e9, chains: 'x' } } })!
  assert.deepEqual([about.name, about.author, about.license], ['LivLiv', null, null])
  assert.equal(lost.faces.length, 1)
  assert.deepEqual([lost.laugh, lost.toggles, lost.parts, lost.chains], [false, 0, 9999, 0])
  assert.deepEqual(madeOf({ madeFrom: {} })!.lost.faces, [])
})

test('what is worn at first is what is made', () => {
  const ids = modelOf({ model: model(), about: aboutOf(model()) }).layers.map(({ id }) => id)
  assert.ok(!ids.includes('coat') && !ids.includes('veil') && ids.includes('face'))
  const edge = modelOf({ model: model({ layers: [layer('face', [-10.5, 580.2, 50, 50]), layer('out', [500, 0, 9, 9])] }), about: aboutOf(model()) }).layers
  assert.deepEqual(edge.map(({ x, y, w, h }) => [x, y, w, h]), [[0, 580, 40, 20]])
})

test('one no figure can be made of is refused, with why', () => {
  assert.throws(() => made(model({ canvas: [9000, 600] })), { message: 'livliv-figure-large' })
  assert.throws(() => made(model({ layers: [layer('body', [40, 230, 320, 370], { group: 'body' })] })), { message: 'livliv-no-face' })
})

test('only a figure made of a character frowns and droops all it can; each laughs by what was drawn for it', () => {
  const usual = { layers: [{ role: 'face' }] }
  assert.deepEqual([facesOf(usual).angry, facesOf(usual).sad, facesOf(usual).laugh], [USUAL.angry, USUAL.sad, USUAL.laugh])
  assert.ok(facesOf(usual).laugh.lidL === 0 && facesOf(usual).laugh.maniac === undefined)
  assert.equal(facesOf({ layers: [{ role: 'mouth-maniac' }, { role: 'eye-squeeze' }] }).laugh, USUAL.laugh, 'they are other faces there')
  const strong = facesOf({ layers: [{ role: 'eye-squeeze' }, { role: 'mouth-maniac' }], madeFrom: { format: 'livliv' } })
  assert.ok(strong.angry.lipCurve === -1 && strong.sad.browTilt === -1)
  assert.deepEqual([strong.laugh.eyeSqueeze, strong.laugh.maniac, strong.laugh.lidL], [1, 1, undefined])
  assert.deepEqual(strong.smile, USUAL.smile)
  assert.deepEqual([followed(usual, { headRoll: 1 }).headRoll, followed({ madeFrom: { format: 'livliv' } }, { headRoll: -1 }).headRoll], [1, -0.65])
  assert.deepEqual([followed(usual, { eyeWide: 1 }).eyeWide, followed({ madeFrom: { format: 'livliv' } }, { eyeWide: 1 }).eyeWide], [1, 0.2])
})

/** The same with the faces it has drawn whole, and hair over its brows. */
const withFaces = (more = {}) => model({
  layers: [
    ...model().layers.filter(({ id }) => id !== 'angry'),
    ...['angry', 'sad', 'shy'].map(id => layer(`expr_${id}`, [130, 70, 140, 170], { role: 'expr', param: id, talk: `${id}_talk.png` })),
    layer('fringe', [120, 60, 60, 80], { group: 'hair_front' }),
    layer('brows', [140, 112, 120, 24]),
  ],
  expressions: ['angry', 'sad', 'shy', 'pout'].map(id => ({ id, label: id })),
  ...more,
})

test('faces drawn whole are kept, over a mouth of its own, and asked for by what they are drawn as', () => {
  const { playback } = made(withFaces())
  assert.ok(isAnime25DPlayback(playback))
  const layers = playback.layers as { name: string, role: string, fade: string | null }[]
  const at = (name: string) => layers.findIndex(one => one.name === name)
  for (const [id, fade] of Object.entries(DRAWN_FACES)) {
    assert.equal(layers[at(`facedetail-${id}`)].fade, fade)
    assert.ok(at(`facedetail-${id}`) > at('eyebrow-L') && at(`facedetail-${id}`) < at('front-hair-1'), 'over its own brows, under the hair')
    assert.ok(at(`front-hair-1.${id}`) > at('eyebrow-L.over'), 'what of its brows is over the hair is under that hair again')
  }
  assert.deepEqual(madeOf(playback)!.lost.faces.map(({ id }) => id), ['pout'])
  const faces = facesOf(playback)
  assert.deepEqual([faces.angry, faces.sad, faces.shy.lovestruck], [{ anger: 1, lipCurve: -1 }, { speechless: 1, lipCurve: -1 }, 1])
  assert.deepEqual([isWhole(faces, 'anger'), isWhole(facesOf(made().playback), 'anger')], [true, false])
  assert.ok(!looksOf(playback).includes('speechless'), 'it has no such face: the drawing is its sad one')
})

test('written back as a LivLiv character it has its faces again, each only while it is asked for', async () => {
  const { playback, atlas } = made(withFaces({ meta: { license: { id: 'CC-BY-4.0' }, watermark: { kind: 'none' } } }))
  const square = (name: string, role: string, fade: string, side: string | null, [x, y, w, h]: number[]) => ({ ...(playback.layers as object[])[0], name, role, fade, side, group: 'head', x, y, w, h })
  // The smile it had drawn is kept as a laugh: two shut eyes and an open mouth.
  const laughing = [square('eye-squeeze-L', 'eye-squeeze', 'eyeSqueeze', 'L', [150, 145, 40, 12]), square('eye-squeeze-R', 'eye-squeeze', 'eyeSqueeze', 'R', [210, 145, 40, 12]), square('mouth-maniac', 'mouth-maniac', 'mouthManiac', null, [180, 195, 40, 20])]
  const { model: back, report } = await exportToLivLiv({ ...playback, layers: [...playback.layers as object[], ...laughing] }, atlas, 'Liv')
  const layers = back.layers as { id: string, role?: string, expression?: string, brows?: string, talk?: string }[]
  assert.deepEqual(layers.filter(({ role }) => role === 'expr').map(({ expression }) => expression).sort(), ['angry', 'sad', 'shy', 'smile'])
  assert.ok(layers.filter(({ expression }) => expression && expression !== 'smile').every(({ brows }) => brows === 'redrawn'))
  assert.ok(layers.find(({ expression }) => expression === 'smile')!.talk, 'she can talk while she smiles')
  assert.ok(!layers.some(({ id, role }) => role === undefined && /angry|sad|shy|squeeze|maniac/.test(id)), 'nothing of a face is there all the time')
  assert.deepEqual((back.expressions as { id: string }[]).map(({ id }) => id), ['smile', 'shy', 'angry', 'sad'])
  assert.equal(report.lost.faces, 0)
  // Of a figure that was not made of a LivLiv character the same drawings are other faces.
  const { madeFrom: _, ...own } = playback
  const other = await exportToLivLiv({ ...own, layers: [...playback.layers as object[], ...laughing] }, atlas, 'Own')
  assert.ok(!(other.model.layers as { role?: string }[]).some(({ role }) => role === 'expr'))
  assert.ok(other.report.lost.faces >= 6)
})

test('odd characters keep what they have of those faces', () => {
  const all = withFaces().layers
  const eyes = all.filter(({ id }) => /^(?:eye|iris|lid)_/.test(id))
  const names = (layers: object[], pictures = pictureOf) => {
    const of = model({ layers })
    const { playback } = convert(modelOf({ model: of, about: aboutOf(of) }), pictures, measure)
    assert.ok(isAnime25DPlayback(playback))
    return { names: (playback.layers as { name: string }[]).map(({ name }) => name), lost: madeOf(playback)!.lost }
  }
  const without = (...ids: string[]) => all.filter(({ id }) => !ids.includes(id))
  const bald = names(without('fringe')).names
  assert.deepEqual(bald.filter(name => name.startsWith('eyebrow')), ['eyebrow-L', 'eyebrow-R'], 'each once')
  assert.ok(bald.indexOf('eyebrow-R') < bald.indexOf('facedetail-angry'))
  const brows = all.find(({ id }) => id === 'brows')!
  const early = without('brows').flatMap(one => (one === eyes[0] ? [brows, one] : [one]))
  const order = names([...early, layer('fringe2', [170, 60, 60, 80], { group: 'hair_front' })]).names
  assert.ok(order.indexOf('facedetail-angry') < order.indexOf('front-hair-1') && order.indexOf('facedetail-angry') > order.indexOf('eye-close-R'))
  assert.ok(!names(all.filter(one => !eyes.includes(one) && one.role !== 'mouth')).names.includes('facedetail-angry'), 'nothing to lay it on')
  const clear = (nothing: RegExp) => (at: { w: number, h: number }, path: string) => (nothing.test(path) ? { width: at.w, height: at.h, data: new Uint8ClampedArray(at.w * at.h * 4) } : pictureOf(at, path))
  assert.ok(!names(all, clear(/^angry_talk/)).names.includes('facedetail-angry'))
  const faint = (at: { w: number, h: number }, path: string) => {
    const picture = pictureOf(at, path)
    if (path.endsWith('_talk.png')) for (let index = 3; index < picture.data.length; index += 4) picture.data[index] = 120
    return picture
  }
  assert.ok(names(all, faint).lost.faces.some(({ id }) => id === 'angry'))
  names(without('brows'), clear(/^eye_L/))
  names(without('brows', ...eyes.map(({ id }) => id)), clear(/_talk/))
})

test('ends of hair stay with the body where no hair lies behind it', () => {
  const at = (id: string) => {
    const of = model({ layers: [layer(id, [110, 40, 180, 100], { group: 'hair_back' }), ...model().layers.filter(({ id }) => id !== 'hair')] })
    const strand = (place: { w: number, h: number }, path: string) => {
      const picture = pictureOf(place, path)
      // The body begins lower down, with one end of hair standing out of it.
      if (path === 'body.png') for (let y = 0; y < 40; y += 1) for (let x = 0; x < place.w; x += 1) if (x < 200 || x > 201) picture.data[(y * place.w + x) * 4 + 3] = 0
      return picture
    }
    const { playback } = convert(modelOf({ model: of, about: aboutOf(of) }), strand, measure)
    return Math.min(...(playback.layers as { role: string, y: number }[]).filter(({ role }) => role === 'topwear' || role === 'neckwear').map(({ y }) => y))
  }
  assert.ok(at('ear_L') < 240, 'nothing of it is lost')
  assert.ok(at('hair') > 250)
})

test('a face that is drawn does not throb as a sign does', () => {
  const { playback } = made(withFaces())
  for (const kind of ['furious', 'speechless', 'lovestruck']) {
    const moved = drawingsOf([{ kind, seconds: 0.2, share: 1 }])!
    const still = steadied(playback, moved)
    assert.deepEqual([still.angerMarkScale, still.speechlessSweatScale, still.speechlessSweatRotation, still.lovestruckFaceScale], [1, 1, 0, 1])
    assert.equal(steadied(made().playback, moved), moved)
  }
  assert.equal(clipsFor(playback, FIGURE_FRAME_CLIPS).find(({ name }) => name === 'surprised')!.set.eyeWide, 0.2)
})

test('its hair goes with its head, and a standing one is not turned at the chest', () => {
  const of = (body?: object) => made(withFaces(body ? { anchors: { ...model().anchors, body } } : {})).playback as { layers: { strands: unknown[], phys: unknown }[], shellProfile: { torso: { enabled: boolean } } }
  assert.ok(of().layers.every(({ strands, phys }) => strands.length === 0 && phys === null))
  assert.deepEqual([of().shellProfile.torso.enabled, of({ ground_y: 590 }).shellProfile.torso.enabled], [true, false])
})

test('ends of hair left on the body are told from it, and what is part of it is not', () => {
  const picture = { ...blank(120, 120), x: 0, y: 0 }
  const fill = (x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) picture.data.set([9, 9, 9, 255], (y * 120 + x) * 4) }
  fill(20, 50, 100, 120)
  fill(40, 5, 42, 50)
  fill(80, 45, 84, 50)
  const { kept, scraps } = scrapsOf(picture, 2, 110)!
  const alpha = (of: typeof picture, x: number, y: number) => of.data[(y * 120 + x) * 4 + 3]
  assert.deepEqual([alpha(kept, 41, 10), alpha(scraps, 41, 10)], [0, 255], 'a thin end that runs off')
  assert.deepEqual([alpha(kept, 60, 80), alpha(kept, 82, 47), alpha(scraps, 60, 80)], [255, 255, 0])
  assert.equal(scrapsOf(picture, 2, 20), null, 'only what is wholly higher')
})

test('a picture of a figure that asks for no mark is left as it is', async () => {
  const png = new Uint8Array([1, 2, 3])
  assert.equal(await signed({ layers: [] }, png), png)
  assert.equal(await signed({ madeFrom: { format: 'livliv', watermark: { kind: 'none' } } }, png), png)
})

test('its faces are recorded for a game as they are seen in the studio, and those of other figures as they were', () => {
  const { playback } = made()
  const set = (clips: typeof FIGURE_FRAME_CLIPS, name: string) => clips.find(clip => clip.name === name)!.set
  assert.deepEqual(clipsFor({ layers: [] }, FIGURE_FRAME_CLIPS), FIGURE_FRAME_CLIPS)
  const own = clipsFor(playback, FIGURE_FRAME_CLIPS)
  assert.deepEqual([set(own, 'angry'), set(own, 'sad')], [facesOf(playback).angry, facesOf(playback).sad])
  assert.notDeepEqual(set(own, 'angry'), set(FIGURE_FRAME_CLIPS, 'angry'))
  assert.deepEqual([set(own, 'mouth-a'), own.length], [set(FIGURE_FRAME_CLIPS, 'mouth-a'), FIGURE_FRAME_CLIPS.length])
})

test('a piece of it goes on figures of the same character only', () => {
  const { playback } = made()
  const again = JSON.parse(JSON.stringify(playback))
  const other = made(model({ name: 'Other' })).playback
  assert.deepEqual([mayGoOn(playback, again), mayGoOn({}, playback), mayGoOn({}, {}), mayGoOn(playback, {}), mayGoOn(playback, other)], [true, true, true, false, false])
})

test('an eye or a mouth too large to be worked over is refused before anything is', () => {
  const of = (role: string, side: number) => modelOf({ model: model({ canvas: [4000, 4000], layers: [layer('one', [0, 0, side, side], { role })] }), about: aboutOf(model()) })
  for (const role of ['eye_L', 'lid_R', 'mouth']) assert.throws(() => refuseLarge(of(role, 2000)), { message: 'livliv-figure-large' })
  refuseLarge(of('eye_L', 1000))
  refuseLarge(of('', 2000))
  assert.throws(() => refuseLarge(modelOf({ model: model({ canvas: [8000, 8000], layers: [0, 1].map(at => layer(`${at}`, [0, 0, 8000, 8000])) }), about: aboutOf(model()) })), { message: 'livliv-figure-large' })
})

test('characters are taken in one after the other, and one that could not be keeps none waiting', async () => {
  const done: string[] = []
  const first = inTurn(async () => {
    await new Promise(resolve => setTimeout(resolve, 5))
    done.push('first')
    throw new Error('no')
  })
  const removed: string[] = []
  const host = { importCharacter: async () => (done.push('second'), 'a'), characterBytes: async () => new ArrayBuffer(4), characters: async () => [null], removeCharacter: async (hash: string) => void removed.push(hash) } as never
  await Promise.all([assert.rejects(first), assert.rejects(readFrom(host, { path: '/a.livliv' }))])
  assert.deepEqual([done, removed], [['first', 'second'], ['a']])
})

test('its neck is drawn in one with the collar, and is not coloured or taken off with it', () => {
  const { playback } = made()
  const neck = (of: object) => pieceRows(of as never).find(row => row.target === 'neckwear')?.holdsSkin
  assert.deepEqual([neck(playback), neck({ ...playback, madeFrom: undefined })], [true, false])
})

test('its package says it in the words of the file, as the format has it', () => {
  const { playback } = made()
  const { lost, ...from } = playback.madeFrom as Record<string, unknown>
  assert.deepEqual(from, { format: 'livliv', name: 'Liv', author: { name: 'Someone' }, license: { id: 'CC-BY-NC-ND-4.0' }, watermark: { kind: 'livliv', center: false } })
  assert.equal((playback.credits as unknown[]).length, 1, 'the character is not among what the package is made with')
  const of = (license: object | undefined, more = {}) => {
    const file = model({ meta: { license }, ...more })
    return sourceOf(file, aboutOf(file))
  }
  assert.deepEqual(of(undefined), { format: 'livliv', name: 'Liv', watermark: { kind: 'none' } })
  assert.deepEqual(of({ id: '', url: 'https://a.example/' }).license, { url: 'https://a.example/' })
  const terms = `First.\n${'Second. '.repeat(500)}`
  assert.deepEqual(of({ text: terms }).license, { text: terms })
  const long = of({ text: '😀'.repeat(40000) }).license!.text!
  assert.ok(long.length <= 65536 && long.endsWith('[shortened: the rest is with the character]') && long.isWellFormed())
  const read = madeOf({ madeFrom: of({ text: terms }) })!
  assert.deepEqual([read.about.license!.id, read.terms], ['', terms.trim()])
  assert.equal(madeOf(playback)!.terms, null)
})

test('a figure made of a character in another format keeps its terms, and is otherwise like any', () => {
  const other = { layers: [], madeFrom: { format: 'vrm', name: 'V', license: { url: 'https://a.example/' }, watermark: { kind: 'livliv' }, lost: { faces: [{ id: 'x' }], toggles: 3 } } }
  const { about, lost } = madeOf(other)!
  assert.deepEqual([about.license, about.watermark.kind, lost.faces, lost.toggles], [{ id: '', url: 'https://a.example/' }, 'other', [], 0])
  assert.equal(facesOf(other).angry, USUAL.angry)
  assert.equal(mayGoOn(other, {}), false)
  assert.equal(madeOf({ madeFrom: { format: 'livliv', watermark: { kind: 'seal' } } })!.about.watermark.kind, 'other')
})

test('nothing that is said of a character is lost by how it is written', () => {
  const of = (meta: object) => {
    const file = model({ meta })
    const about = aboutOf(file)
    return { about, from: sourceOf(file, about), read: madeOf({ madeFrom: sourceOf(file, about) })! }
  }
  assert.deepEqual(of({ watermark: { kind: 'seal', text: 'S', center: false } }).from.watermark, { kind: 'seal', text: 'S', center: false })
  assert.equal(of({ watermark: { kind: 'seal' } }).read.about.watermark.kind, 'other')
  assert.deepEqual(of({ watermark: { kind: 'text', text: 'x'.repeat(100) } }).from.watermark, { kind: 'text', text: 'x'.repeat(100) })
  // The words of the mark may stand where they did before there was `meta`.
  const older = sourceOf({ name: 'a', meta: { watermark: { kind: 'text' } } } as never, aboutOf({ name: 'a', watermark: 'Studio', meta: { watermark: { kind: 'text' } } } as never))
  assert.deepEqual(madeOf({ madeFrom: older })!.about.watermark, { kind: 'text', text: 'Studio', center: true })
  for (const text of [`${'\n'.repeat(4000)}No use.`, `ok${' '.repeat(4000)}No use.`]) assert.match(of({ license: { text } }).read.about.license!.text!, /No use\.$/)
  assert.deepEqual(of({ license: { id: 'A', text: 'A' } }).read.terms, null)
  const plain = of({ license: { url: 'http://creativecommons.org/licenses/by-nd/4.0/' } }).read.about.license
  assert.deepEqual(plain, { id: '', url: 'http://creativecommons.org/licenses/by-nd/4.0/' })
  assert.ok(forbidsChanges(of({ license: { id: 'CC BY-ND 4.0' } }).about))
  const other = madeOf({ madeFrom: { format: 'livliv\u0000', watermark: { kind: 'text' } } })!
  assert.deepEqual([other.format, other.about.name, other.about.watermark.kind], ['', '', 'other'])
})

test('ornament rig.chains and skirt layers bridge into valid Charamove partProfile physics and reduce lost.chains honestly', () => {
  const longPts = Array.from({ length: 24 }, (_, i) => [200, 260 + i * 5] as [number, number])
  const of = model({
    rig: {
      chains: [
        { id: 'lock', attach: 'head', points: [[150, 80], [150, 140]], k: [40, 20], damp: 2, drive: 1, hang: 0.8, wind: 0.5 },
        { id: 'cord', attach: 'body', points: [[190, 260], [190, 320]], k: [40, 20], damp: 2, drive: 1, hang: 0.8, wind: 0.5 },
        { id: 'charm', attach: 'body', points: longPts, k: [60, 35], damp: 2.5, drive: 1.5, hang: 0.9, wind: 0.3 },
        { id: 'ribbon_bow', attach: 'head', points: [[160, 90], [155, 130], [150, 170]], k: [50, 30], damp: 2, drive: 1.2, hang: 0.7, wind: 0.4 },
      ],
      parts: [{}],
    },
    layers: [
      ...model().layers,
      layer('charm', [185, 255, 30, 130], { group: 'body', bones: ['charm'] }),
      layer('bow_L', [145, 85, 30, 90], { group: 'hair_back', bones: ['ribbon_bow'] }),
      layer('clips', [150, 75, 24, 24], { group: 'hair_front', bones: ['lock'] }),
      layer('skirt_main', [100, 420, 200, 160], { group: 'body', role: 'skirt' }),
    ],
  })
  const { playback, lost, bridged } = convert(modelOf({ model: of, about: aboutOf(of) }), pictureOf, measure)
  assert.ok(isAnime25DPlayback(playback), 'converted figure with bridged chains and skirt must validate')
  // `charm` (body/objects) and `ribbon_bow` (standalone headwear) bridged; `clips` shares rigid hair chain `lock`
  // so it must NOT detach; `cord` (merged body/topwear) remains unbridged.
  assert.equal(bridged.chains, 1, 'non-hair ornament chain on separate objects layer counts as bridged')
  assert.equal(bridged.skirt, true)
  assert.equal(lost.chains, 1, 'only unbridged ornament chain (cord on body) stays in lost.chains')
  const parts = (playback.partProfile as { parts: { layer: string, motion: string, bone: string, chains?: { joints: [number, number][] }[] }[] }).parts
  const charmPart = parts.find(p => p.layer === 'objects-charm')!
  assert.ok(charmPart && charmPart.chains?.length === 1)
  assert.equal(charmPart.chains[0].joints.length, 16, 'chains >16 points resample down to 16')
  assert.deepEqual(charmPart.chains[0].joints[0], longPts[0])
  assert.deepEqual(charmPart.chains[0].joints[15], longPts[23])
  assert.ok(parts.some(p => p.layer === 'headwear-bow_L' && p.bone === 'head' && p.chains?.length === 1))
  assert.ok(!parts.some(p => p.layer === 'headwear-clips'), 'hairpins sharing rigid hair chains must not detach')
  assert.ok(parts.some(p => p.layer === 'bottomwear' && p.motion === 'sway' && p.bone === 'hips'))
})

test('chosenToggles lets pre-conversion outfit selection include non-default toggle layers and exclude deselected ones', () => {
  const baseIds = modelOf({ model: model(), about: aboutOf(model()) }).layers.map(({ id }) => id)
  assert.ok(!baseIds.includes('coat') && !baseIds.includes('veil'))
  const chosenIds = modelOf({ model: model(), about: aboutOf(model()) }, { coat: true, veil: true }).layers.map(({ id }) => id)
  assert.ok(chosenIds.includes('coat') && chosenIds.includes('veil'))
  const { playback } = convert(modelOf({ model: model(), about: aboutOf(model()) }, { coat: true }), pictureOf, measure)
  assert.ok(isAnime25DPlayback(playback))
  assert.ok((playback.layers as { name: string }[]).some(l => l.name === 'objects-coat'))
})

test('full-body LivLiv -> Charamove conversion preserves source joint confidence scores', () => {
  const full = model({
    anchors: {
      ...model().anchors,
      body: {
        ground_y: 590,
        neck: [200, 240, 0.95],
        shoulder_l: [240, 260, 0.88],
        shoulder_r: [160, 260, 0.84],
        hip_l: [225, 400, 0.31],
        hip_r: [175, 400, 0.77],
        ankle_l: [220, 570, 0.64],
        ankle_r: [180, 570, 0.52],
      },
    },
  })
  const { playback } = convert(modelOf({ model: full, about: aboutOf(full) }), pictureOf, measure)
  assert.ok(isAnime25DPlayback(playback))
  const joints = (playback.anchors as { skeleton?: { joints?: Record<string, { score: number }> } }).skeleton?.joints
  assert.equal(joints?.hipR?.score, 0.31)
  assert.equal(joints?.hipL?.score, 0.77)
  assert.equal(joints?.ankleR?.score, 0.64)
  assert.equal(joints?.ankleL?.score, 0.52)
})
