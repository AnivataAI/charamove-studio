// A figure of ours written as a LivLiv character (.livliv, format 4.4): its drawing cut out of the atlas and laid as
// LivLiv's player wants it, its turned head and what hangs taken over, and what has no place there told. ./convert.ts
// goes the other way.

import type { LayerDef } from '@livliv-dev/player/runtime'
import type { Anime25DPlayback } from '@charamove/player'
import type { Anime25DPlaybackLayer } from '@charamove/player/internals'
import type { Side } from './convert.ts'
import type { Box } from './exportModel.ts'
import type { Picture, Placed } from './picture.ts'
import type { ZipNewEntry } from './zip.ts'
import { readAnime25DPlayback } from '@charamove/player'
import { resolveAnime25DLayerSemantics } from '@charamove/player/internals'
import { DRAWN_FACES } from './convert.ts'
import { anchorsOf, chainsOf, clamp, idOf, lineOf, metaOf, round2 } from './exportModel.ts'
import { keyformsOf } from './exportTurns.ts'
import { isOfLivLiv, madeOf } from './made.ts'
import { blank, cutTo, drawnBox, drawnOver, faded, joined, resized, softly, trimmed } from './picture.ts'
import { whyNotLivLiv } from './rights.ts'
import { MOST_TOGGLES } from './toggles.ts'
import { encodePng, writeZip } from './zip.ts'

type Playback = Anime25DPlayback & { editRecord?: unknown, editBase?: string }
type Layer = Anime25DPlaybackLayer
type FaceId = keyof typeof FACES

export interface ExportReport {
  kept: {
    layers: number
    mouths: string[]
    /** Faces drawn whole, by LivLiv's ids. */
    faces: string[]
    chains: number
    /** Pieces that can be put on and taken off. */
    toggles: number
    /** She stands, with joints LivLiv can move. */
    stands: boolean
  }
  /** What there is no place for in a LivLiv character. */
  lost: {
    /** Layers of arms raised in a gesture. */
    gestureArms: number
    /** Layers of faces LivLiv has none of (dizzy, crying, a drop of sweat). */
    faces: number
    /** Layers that change places as she turns, or are drawn only inside others, or eyes and a mouth drawn as lines. */
    drawing: boolean
    /** How her edits were made: only what they came to is there. */
    edits: boolean
    /** She stands, but her joints were not found: there she is moved as one that does not. */
    standing: boolean
    /** How a standing body turns. */
    bodyTurn: boolean
  }
}

export interface Exported {
  bytes: Uint8Array
  model: Record<string, unknown>
  report: ExportReport
}

/** The faces that are drawn whole in a LivLiv character and that a figure made of one still has, and what they are called there (its FORMAT.md, appendix A). */
const FACES = {
  smile: { 'zh': '笑', 'zh-Hant': '笑', 'en': 'Smile', 'ja': '笑顔' },
  shy: { 'zh': '害羞', 'zh-Hant': '害羞', 'en': 'Shy', 'ja': '照れ' },
  angry: { 'zh': '生气', 'zh-Hant': '生氣', 'en': 'Angry', 'ja': '怒り' },
  sad: { 'zh': '难过', 'zh-Hant': '難過', 'en': 'Sad', 'ja': '悲しい' },
} as const
/** By what such a figure has each there for (./convert.ts). */
const FACE_OF_FADE = new Map<string | null, FaceId>(Object.entries(DRAWN_FACES).map(([id, fade]) => [fade, id as FaceId]))

const MOUTHS = { 'mouth-close': 'closed', 'mouth-narrow': 'half', 'mouth-open': 'open', 'mouth-round': 'round', 'mouth-wide': 'wide' } as const
type Viseme = (typeof MOUTHS)[keyof typeof MOUTHS]
/** What stands in for one of the three LivLiv's player has to have, by how near it comes. A mouth that is not drawn shut is her face's own. */
const INSTEAD: Record<'closed' | 'half' | 'open', Viseme[]> = { closed: [], half: ['round', 'open', 'wide', 'closed'], open: ['wide', 'round', 'half', 'closed'] }
const GESTURES = new Set(['arm-variant', 'arm-variant-hand'])
const ON_BODY = new Set(['topwear', 'bottomwear', 'legwear', 'footwear', 'collar-back', 'collar-front', 'neck', 'neckwear', 'handwear', 'wings', 'tail'])
/** What is drawn for one moment only and that LivLiv's player asks for itself, by when it is seen: her eyes, her mouths, a blush. */
const ASKED_THERE: Partial<Record<string, string>> = {
  'eyewhite': 'eyeOpen', 'irides': 'eyeOpen', 'eyelash': 'eyeOpen', 'eye-close': 'eyeClose', 'eye-close2': 'eyeClose',
  'mouth-close': 'mouthClose', 'mouth-open': 'mouthOpen', 'mouth-wide': 'mouthWide', 'mouth-round': 'mouthRound', 'mouth-narrow': 'mouthNarrow',
  'accent-blush': 'accentBlush',
}

/** The laugh there is of a character of LivLiv's, by when it is seen (./convert.ts). */
const LAUGHS: Partial<Record<string, string>> = { 'eye-squeeze': 'eyeSqueeze', 'mouth-maniac': 'mouthManiac' }

const SIDES = ['L', 'R'] as const
/** The largest side a picture may have. */
const LARGEST = 8192
/** The largest side of the picture that shows her in a list. */
const PREVIEW = 512

/** What is drawn of an eye, by the figure's roles. */
const EYE: Record<string, keyof Eye | undefined> = { 'eyewhite': 'white', 'eyelash': 'lash', 'eye-close': 'shut', 'eye-close2': 'shut', 'eye-squeeze': 'laughing', 'irides': 'iris' }
type Eye = Partial<Record<'white' | 'lash' | 'shut' | 'iris' | 'shine' | 'laughing', Placed>>

/** `layer`'s cut of the atlas, where and as large as it lies on the canvas. */
function cutOf(atlas: Picture, { atlas: at, ...layer }: Layer, width: number, height: number): Placed | null {
  const [x, y] = [Math.round(at.x * atlas.width), Math.round(at.y * atlas.height)]
  const cut = cutTo({ ...atlas, x: 0, y: 0 }, [x, y, x + Math.max(1, Math.round(at.w * atlas.width)), y + Math.max(1, Math.round(at.h * atlas.height))])
  const whole = resized(cut, clamp(Math.round(layer.w), 1, LARGEST), clamp(Math.round(layer.h), 1, LARGEST))
  return trimmed(cutTo({ ...whole, x: Math.round(layer.x), y: Math.round(layer.y) }, [0, 0, width, height]))
}

const boxOf = ({ x, y, width, height }: Placed): Box => [x, y, x + width, y + height]
const around = (pictures: readonly Placed[], room = 0): Box => {
  const boxes = pictures.map(boxOf)
  return [Math.min(...boxes.map(box => box[0])) - room, Math.min(...boxes.map(box => box[1])) - room, Math.max(...boxes.map(box => box[2])) + room, Math.max(...boxes.map(box => box[3])) + room]
}
/** Every picture of a LivLiv layer is as large as the layer. */
const laidOn = ([x0, y0, x1, y1]: Box, ...pictures: Placed[]): Placed => pictures.reduce(drawnOver, { ...blank(x1 - x0, y1 - y0), x: x0, y: y0 })

/** Where an iris may be seen: the white of the eye, but for the lashes over it. */
function maskOf(white: Placed, lash: Placed | undefined, box: Box): Placed {
  const mask = laidOn(box, white)
  const over = lash && laidOn(box, lash)
  for (let at = 0; at < mask.data.length; at += 4) {
    mask.data[at + 3] *= 1 - (over ? over.data[at + 3] : 0) / 255
    mask.data.fill(mask.data[at + 3] > 0 ? 255 : 0, at, at + 3)
  }
  return mask
}

/** `picture` where any of `others` is drawn. */
function within(picture: Placed, others: readonly Placed[]): Placed {
  return faded(picture, (x, y) => Math.max(0, ...others.map(({ x: left, y: top, width, height, data }) => {
    const [column, row] = [x + picture.x - left, y + picture.y - top]
    return column >= 0 && row >= 0 && column < width && row < height ? data[(row * width + column) * 4 + 3] / 255 : 0
  })))
}

/** The names of shut eyes that are drawn a second time: LivLiv has one of each. */
function spareIn(layers: readonly Layer[], drawing: Playback['drawing']): Set<string> {
  const whole = new Set(layers.filter(({ role, fade }) => role === 'eye-close2' && fade === 'eyeClose').map(({ side }) => side))
  return new Set([
    ...layers.filter(({ role, side }) => role === 'eye-close' && whole.has(side)).map(({ name }) => name),
    ...SIDES.flatMap(side => (drawing?.ownFace?.eyes?.[side]?.shut ? drawing.ownFace.eyes[side].smile : [])),
  ])
}

/** What a layer goes with in LivLiv, and how much nearer or farther it is than her face. */
function placeOf({ role, group, depth }: Layer): Pick<LayerDef, 'group' | 'depth' | 'role'> {
  const within = (least: number, most: number) => round2(clamp((depth - 1) * 0.8, least, most))
  if (role === 'back-hair') return { group: 'hair_back', depth: within(-0.5, -0.05) }
  if (role === 'front-hair') return { group: 'hair_front', depth: within(0.05, 0.35) }
  if (role === 'eyewear') return { group: 'head', role: 'glasses', depth: 0.12 }
  if (role === 'bottomwear') return { group: 'body', role: 'skirt', depth: 0 }
  if (ON_BODY.has(role) || group === 'body') return { group: 'body', depth: 0 }
  return { group: 'head', depth: role === 'face' ? 0 : within(-0.25, 0.3) }
}

/** The LivLiv character of the figure with this `document`, whose `atlas` is decoded. Refuses what may not be passed on (./rights.ts). */
export async function exportToLivLiv(document: object, atlas: Picture, name: string): Promise<Exported> {
  const refused = whyNotLivLiv(document)
  if (refused) throw new Error(refused)
  const source = madeOf(document)
  const playback = readAnime25DPlayback(document as Anime25DPlayback) as Playback
  const { anchors, pieces, drawing, pixelCanvas, turnKeyforms } = playback
  const [W, H] = [pixelCanvas.width, pixelCanvas.height].map(side => clamp(Math.round(side), 1, LARGEST))
  /** With room round it: what is drawn right along a picture's edge is drawn out past it as she moves. Not past the canvas, where she goes on. */
  const roomy = ([x0, y0, x1, y1]: Box): Box => [Math.max(0, x0 - 2), Math.max(0, y0 - 2), Math.min(W, x1 + 2), Math.min(H, y1 + 2)]
  const withRoom = (picture: Placed) => laidOn(roomy(boxOf(picture)), picture)
  /** Made of a LivLiv character: it has the faces that one had drawn. Of any other, those drawings are other faces. */
  const ofLivLiv = isOfLivLiv(document)

  // What LivLiv has as one layer, or draws by itself, is put together; the rest goes over as it is, all in her own order.
  const eyes: Record<Side, Eye> = { L: {}, R: {} }
  const mouths = new Map<Viseme, Placed>()
  const brows: Record<Side, Placed | null> = { L: null, R: null }
  let [blush, grin, skin]: (Placed | null)[] = [null, null, null]
  type Step = { of: Side | 'mouth' | 'blush' } | { of: 'layer', layer: Layer, picture: Placed, face?: FaceId }
  const steps: Step[] = []
  const once = (of: Side | 'mouth' | 'blush') => { if (!steps.some(step => step.of === of)) steps.push({ of }) }
  const over = (under: Placed | null | undefined, picture: Placed) => (under ? joined(under, picture) : picture)
  const [gestures, others]: [Layer[], Layer[]] = [[], []]
  const all = playback.layers.map(resolveAnime25DLayerSemantics)
  const spare = spareIn(all, drawing)
  for (const layer of all) {
    const { role, fade = null, name } = layer
    if (spare.has(name)) continue
    const face = ofLivLiv ? FACE_OF_FADE.get(fade) : undefined
    if (GESTURES.has(role)) { gestures.push(layer); continue }
    // Hair drawn once more over such a face hides her own brows; there they go out by themselves.
    if (face && role === 'front-hair') continue
    // Any other that comes and goes is for a moment LivLiv has nothing for; a laugh that does not is none.
    const isOdd = ofLivLiv && role in LAUGHS ? LAUGHS[role] !== fade : fade !== null && ASKED_THERE[role] !== fade && !(face && role === 'facedetail')
    if (isOdd) { others.push(layer); continue }
    const cut = cutOf(atlas, layer, W, H)
    if (!cut) continue
    // An iris is cut by the white of its eye wherever it goes (addEye).
    const inside = role === 'irides' ? [] : (drawing?.clips ?? []).flatMap(clip => (clip.layers.includes(name) && clip.inside ? [clip.inside] : []))
    const picture = inside.reduce((picture, names) => within(picture, all.filter(({ name }) => names.includes(name)).flatMap(other => cutOf(atlas, other, W, H) ?? [])), cut)
    const side: Side = layer.side ?? (/(?:^|[-_])([lr])(?:$|[-_])/i.exec(name)?.[1].toUpperCase() as Side | undefined) ?? (picture.x + picture.width / 2 < anchors.face.cx ? 'L' : 'R')
    const drawn = role === 'irides' && /^irides-highlight/i.test(name) ? 'shine' : EYE[role]
    if (drawn) {
      eyes[side][drawn] = over(eyes[side][drawn], picture)
      once(side)
    } else if (role in MOUTHS || role === 'mouth-maniac') {
      if (role === 'mouth-maniac') grin = picture
      else mouths.set(MOUTHS[role as keyof typeof MOUTHS], over(mouths.get(MOUTHS[role as keyof typeof MOUTHS]), picture))
      once('mouth')
    } else if (role === 'eyebrow') {
      brows[side] = over(brows[side], picture)
    } else if (role === 'accent-blush') {
      blush = over(blush, picture)
      once('blush')
    } else {
      if (role === 'face') skin ??= picture
      steps.push({ of: 'layer', layer, picture, face })
    }
  }
  if (steps.length === 0) throw new Error('livliv-no-figure')

  const entries: ZipNewEntry[] = []
  const layers: Record<string, unknown>[] = []
  /** What is seen of her while nothing is asked of her, from the back to the front. */
  const seen: Placed[] = []
  const [usedIds, usedPaths] = [new Set<string>(), new Set<string>()]
  const written = async (stem: string, picture: Picture): Promise<string> => {
    const path = `textures/${idOf(stem, usedPaths, 'layer')}.png`
    entries.push({ name: path, data: await encodePng(picture) })
    return path
  }
  /** Adds a layer with this picture; gives its id. */
  const add = async (stem: string, picture: Placed, more: Record<string, unknown> = {}): Promise<string> => {
    const id = idOf(stem, usedIds, 'layer')
    layers.push({ id, texture: await written(id, picture), x: picture.x, y: picture.y, w: picture.width, h: picture.height, group: 'head', depth: 0, ...more })
    return id
  }

  // What can come off: nothing lies over it, and all it lies over is drawn whole.
  const table = pieces?.pieces ?? []
  const complete = new Set(table.filter(({ hiddenComplete }) => hiddenComplete === true).map(({ id }) => id))
  const covered = new Set(table.flatMap(({ over = [] }) => over))
  const loose = table.filter(({ id, kind, over = [] }) => kind !== 'body' && !covered.has(id) && over.length > 0 && over.every(under => complete.has(under)) && steps.some(step => step.of === 'layer' && step.layer.piece === id))
  // The format has room for so many; what is past them stays on.
  const pieceToggles = new Map(loose.slice(0, MOST_TOGGLES).map((piece) => {
    const label = lineOf(piece.label, 48) || piece.id
    return [piece.id, { id: idOf(piece.id, usedIds, 'toggle'), default: true, label: { en: label, zh: label } }] as const
  }))
  usedIds.clear()

  const faces = new Set<FaceId>()
  /** Which of the layers here each of the figure's own is. */
  const idFor = new Map<string, string>()

  const addEye = async (side: Side) => {
    const { white, lash, shut, iris, shine } = eyes[side]
    const anchor = anchors[`eye${side}`]
    const [across, down] = anchor ? [anchor.x1 - anchor.x0, anchor.y1 - anchor.y0] : white ? [white.width, white.height] : [0, 0]
    /** What it closes toward. */
    const pivotOf = ({ x, y, width, height }: Placed) => (anchor ? [round2(anchor.icx), round2(anchor.closeY)] : [round2(x + width / 2), round2(y + height * 0.6)])
    if (shut) await add(`eye_${side}_closed`, withRoom(shut), { role: `lid_${side}` })
    let open: string | undefined
    if (white || lash) {
      // As large as both: lashes reach well past the white they are drawn around.
      const box = roomy(around([white, lash].flatMap(one => one ?? [])))
      const eye = laidOn(box, ...[white, lash].flatMap(one => one ?? []))
      const mask = white && { mask: await written(`eye_${side}_mask`, maskOf(white, lash, box)) }
      open = await add(`eye_${side}`, eye, { role: `eye_${side}`, ...mask, pivot: pivotOf(eye) })
      seen.push(eye)
    }
    for (const [what, picture] of [['iris', iris], ['shine', shine]] as const) {
      if (!picture) continue
      // How far it goes when she looks aside, as LivLiv has it for its own; without `pivot` a blink leaves it standing.
      const share = what === 'iris' ? 1 : 0.8
      const range = [round2(across * 0.19 * share), round2(down * 0.17 * share)]
      await add(`${what}_${side}`, withRoom(picture), { role: `${what}_${side}`, ...(open && { clip: open }), range, pivot: pivotOf(picture) })
      seen.push(picture)
    }
  }

  const addMouth = async () => {
    if (mouths.size === 0) return
    const box = roomy(around([...mouths.values()]))
    const paths = new Map<Viseme, string>()
    for (const [viseme, picture] of mouths) paths.set(viseme, await written(`mouth_${viseme}`, laidOn(box, picture)))
    // The player takes the first three by their places.
    const visemes: Viseme[] = ['closed', 'half', 'open', ...(['round', 'wide'] as const).filter(viseme => mouths.has(viseme))]
    const frames: string[] = []
    for (const viseme of visemes) {
      const instead = viseme in INSTEAD ? INSTEAD[viseme as keyof typeof INSTEAD].find(other => mouths.has(other)) : undefined
      frames.push(paths.get(viseme) ?? (instead && paths.get(instead)) ?? await written('mouth_none', laidOn(box)))
    }
    layers.push({ id: idOf('mouth', usedIds, 'layer'), texture: frames[0], frames, visemes, x: box[0], y: box[1], w: box[2] - box[0], h: box[3] - box[1], group: 'head', depth: 0, role: 'mouth' })
    const shut = mouths.get('closed')
    if (shut) seen.push(shut)
  }

  /** The smile as it was drawn for the character, put together again: on her bare skin, her eyes shut in it and its mouth. */
  const addSmile = async () => {
    const shut = SIDES.map(side => eyes[side].laughing)
    if (!skin || !grin || !shut[0] || !shut[1]) return
    const edge = (anchors.face.x1 - anchors.face.x0) * 0.05
    const patch = (pictures: Placed[]) => softly(skin!, around(pictures, Math.ceil(edge * 2)), edge)
    const own = SIDES.flatMap((side, index) => [patch(Object.values(eyes[side])), shut[index]!])
    const mouth = [patch([...mouths.values(), grin]), grin]
    const box = roomy(around([...own, ...mouth]))
    // While she talks her own mouth is seen in it.
    const talk = await written('expr_smile_talk', laidOn(box, ...own))
    await add('expr_smile', laidOn(box, ...own, ...mouth), { role: 'expr', expression: 'smile', talk })
    faces.add('smile')
  }

  const addLayer = async ({ layer, picture, face }: Extract<Step, { of: 'layer' }>) => {
    if (face) {
      await add(`expr_${face}`, withRoom(picture), { role: 'expr', expression: face, brows: 'redrawn' })
      faces.add(face)
      return
    }
    const toggle = layer.piece === undefined ? undefined : pieceToggles.get(layer.piece)?.id
    idFor.set(layer.name, await add(layer.name || layer.role, withRoom(picture), { ...placeOf(layer), ...(toggle && { toggle }) }))
    seen.push(picture)
  }

  const smileAfter = Math.max(...(['L', 'R', 'mouth'] as const).map(of => steps.findIndex(step => step.of === of)))
  for (const [index, step] of steps.entries()) {
    if (step.of === 'layer') await addLayer(step)
    else if (step.of === 'mouth') await addMouth()
    else if (step.of === 'blush') await add('blush', withRoom(blush!), { role: 'blush' })
    else await addEye(step.of)
    if (index === smileAfter) await addSmile()
  }
  // Last: LivLiv draws them over the hair in front of them.
  const browed = SIDES.flatMap(side => brows[side] ?? [])
  if (browed.length > 0) {
    const both = browed.reduce(joined)
    await add('brows', withRoom(both))
    seen.push(both)
  }
  const blushes = layers.find(({ role }) => role === 'blush')
  if (blushes) {
    blushes.blush = { shy: 1, ...(faces.has('smile') && { smile: 0.4 }) }
    faces.add('shy')
  }

  const chains = chainsOf(playback).filter(({ of }) => idFor.has(of))
  for (const { of, chain } of chains) {
    const layer = layers.find(({ id }) => id === idFor.get(of))!
    layer.bones = [...(layer.bones as string[] | undefined ?? []), chain.id]
  }
  const hair = layers.filter(({ group }) => String(group).startsWith('hair_')) as { id: string, group: string, y: number, h: number }[]
  const { anchors: found, stands } = anchorsOf(playback, {
    drawn: around(seen),
    hair: hair.length > 0 ? [Math.min(...hair.map(({ y }) => y)), Math.max(...hair.map(({ y, h }) => y + h))] : null,
    brows: SIDES.map((side) => {
      const box = brows[side] && drawnBox(brows[side], 16)
      return box && [brows[side]!.x + box[0], brows[side]!.y + box[1], brows[side]!.x + box[2], brows[side]!.y + box[3]]
    }),
  })
  const keyforms = keyformsOf(turnKeyforms, W, H, hair.filter(({ group }) => group === 'hair_back').map(({ id }) => id))
  if (keyforms) entries.push({ name: 'keyforms.json', data: textOf(keyforms) })
  const share = Math.min(1, PREVIEW / Math.max(W, H))
  entries.push({ name: 'cover.png', data: await encodePng(resized(laidOn([0, 0, W, H], ...seen), Math.max(1, Math.round(W * share)), Math.max(1, Math.round(H * share)))) })

  const toggles = [...pieceToggles.values()]
  const model: Record<string, unknown> = {
    format: 'livliv-model',
    version: 4,
    ...(stands && { requires: ['full_body'] }),
    name: lineOf(name || source?.about.name || '', 64) || 'Charamove',
    meta: metaOf(source?.about ?? null, source?.terms ?? null),
    files: { cover: 'cover.png', ...(keyforms && { keyforms: 'keyforms.json' }) },
    canvas: [W, H],
    anchors: found,
    tuning: { turn: 1, nod: 1, hair: 1, blink: 1, expr: 1, mouth: 1, breath: 1 },
    rig: {
      yaw: 0.27, pitch: 0.22, roll: 0.5, bulge: 0.6,
      hair: { front: [140, 11, 0.022, 70, 7], back: [48, 5.5, 0.06, 24, 3.5] },
      hair_limit: 0.25, wind: 1, breath: 1, sway: 1, brow: 0.06,
      body: { yaw: 0.35, roll: 0.3, breath: 1, bust: 0 },
      ...(chains.length > 0 && { chains: chains.map(({ chain }) => chain) }),
    },
    ...(toggles.length > 0 && { toggles }),
    ...(faces.size > 0 && { expressions: Object.entries(FACES).filter(([id]) => faces.has(id as FaceId)).map(([id, label], index) => ({ id, label, hotkey: String(index + 1) })) }),
    layers,
  }
  // LivLiv's own reader says whether it takes it, before it is written.
  const { readModel } = await import('@livliv-dev/player/runtime')
  readModel(structuredClone(model), 'en')
  entries.push({ name: 'model.json', data: textOf(model) })

  return {
    bytes: writeZip(entries, 'model.json'),
    model,
    report: {
      kept: { layers: layers.length, mouths: Object.values(MOUTHS).filter(viseme => mouths.has(viseme)), faces: [...faces], chains: chains.length, toggles: toggles.length, stands },
      lost: {
        gestureArms: gestures.length,
        faces: others.length,
        drawing: Boolean(drawing?.switches?.length || drawing?.clips?.length || drawing?.ownFace),
        edits: Boolean(playback.editRecord || playback.editBase),
        standing: anchors.groundY !== undefined && !stands,
        bodyTurn: playback.bodyTurnKeyforms !== undefined,
      },
    },
  }
}

const textOf = (value: unknown) => new TextEncoder().encode(`${JSON.stringify(value)}\n`)

/** The same of a figure whose atlas is a picture at `atlasUrl`. */
export async function exportFigureToLivLiv(manifest: Record<string, unknown>, atlasUrl: string, name: string): Promise<Exported> {
  const bitmap = await createImageBitmap(await (await fetch(atlasUrl)).blob())
  try {
    const { width, height } = bitmap
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    context.drawImage(bitmap, 0, 0)
    return await exportToLivLiv(manifest.anime25dPlayback as object, { width, height, data: context.getImageData(0, 0, width, height).data }, name)
  } finally {
    bitmap.close()
  }
}
