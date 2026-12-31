// A LivLiv character made into a figure of ours: its pictures cut and named as the player wants them, what the player
// needs to know worked out, its turned head taken from LivLiv's own player, and what is lost on the way told.

import type { Box, LivlivChain, LivlivLayer, LivlivModel, Point } from './model.ts'
import type { Lost } from './made.ts'
import type { Placed, Picture } from './picture.ts'
import type { Family, Measure } from './turns.ts'
import { blank, blushOf, browOf, carriedUnder, cutTo, drawnBox, drawnOver, faded, grown, joined, offSkin, pieceIn, scrapsOf, softly, spread, trimmed, whiteOf } from './picture.ts'
import { POSES, turnKeysOf } from './turns.ts'

export type Side = 'L' | 'R'
interface Made {
  name: string
  role: string
  group: 'head' | 'body'
  depth: number
  picture: Placed
  side?: Side
  fade?: string
  hair?: boolean
  /** The LivLiv layer it was drawn in. */
  of: string
}

export interface Bridged {
  /** Number of non-hair ornament chains bridged into `partProfile.parts[].chains`. */
  chains: number
  /** Whether a LivLiv `role: 'skirt'` layer was bridged into a swaying `bottomwear` part. */
  skirt: boolean
}

export interface Converted {
  playback: Record<string, unknown>
  atlas: Picture
  lost: Lost
  bridged: Bridged
}

const DEPTH: Record<string, number> = {
  'back-hair': 0.55, 'topwear': 0.9, 'bottomwear': 0.88, 'legwear': 0.87, 'neck': 0.95, 'neckwear': 0.95, 'objects': 1, 'ears': 0.96, 'face': 1, 'facedetail': 1.02, 'headwear': 1.2, 'eyewear': 1.16,
  'mouth-close': 1.08, 'mouth-open': 1.08, 'mouth-wide': 1.08, 'mouth-round': 1.08, 'mouth-narrow': 1.08, 'eyewhite': 1.06, 'eyebrow': 1.14, 'irides': 1.08, 'eyelash': 1.12, 'eye-close': 1.12, 'eye-squeeze': 1.12, 'mouth-maniac': 1.08, 'accent-blush': 1.035, 'front-hair': 1.28,
}
/** Our mouths, each with what LivLiv calls it, the first it has. */
const MOUTHS = [['mouth-close', 'mouthClose', ['closed']], ['mouth-open', 'mouthOpen', ['open', 'half']], ['mouth-wide', 'mouthWide', ['wide', 'half']], ['mouth-round', 'mouthRound', ['round', 'half']], ['mouth-narrow', 'mouthNarrow', ['half', 'wide']]] as const

/**
 * The faces LivLiv has drawn whole, each by the drawing of a figure's that is nearest to it and there as long as it is
 * asked for: ../faces.ts asks for them. Of the others a figure has a laugh and a blush.
 */
export const DRAWN_FACES = { angry: 'angerMark', sad: 'speechlessSweat', shy: 'lovestruckFace' } as const

/** Layers of hair that are worn in it. */
const WORN = /bow|ribbon|clip|pin|ornament|hat|crown|horn/i
const EARS = /^ear/i
/** From here up (0 to 255) what LivLiv draws of a face is meant to be seen: fainter is what taking out its mouth left. */
const FIRM = 161

/** How far the hair behind goes on under a lock lying over it, pixels. */
const CARRIED = 28

const center = ([x0, y0, x1, y1]: Readonly<Box>) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 })
const boxOf = (picture: Placed, least = 128): Box => {
  const box = drawnBox(picture, least) ?? drawnBox(picture, 1) ?? [0, 0, picture.width, picture.height]
  return [picture.x + box[0], picture.y + box[1], picture.x + box[2], picture.y + box[3]]
}
const ramp = (from: number, to: number, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)))

/** Where a layer's drawing is heaviest. */
function middle(picture: Placed): { x: number, y: number } {
  let [sumX, sumY, sum] = [0, 0, 0]
  for (let y = 0, at = 3; y < picture.height; y += 1) for (let x = 0; x < picture.width; x += 1, at += 4) {
    const a = picture.data[at]
    sumX += x * a
    sumY += y * a
    sum += a
  }
  return sum ? { x: picture.x + sumX / sum + 0.5, y: picture.y + sumY / sum + 0.5 } : center(boxOf(picture))
}

/** Whether a drawn eye shows its white: it is open. */
function hasWhite({ data }: Placed): boolean {
  let [pale, all] = [0, 0]
  for (let at = 0; at < data.length; at += 4) {
    if (data[at + 3] < 200) continue
    all += 1
    if (Math.min(data[at], data[at + 1], data[at + 2]) > 205 && data[at + 2] >= data[at] - 6) pale += 1
  }
  return pale > all * 0.12
}

/** Roles eligible for Charamove `partProfile` chain physics (§5.10.2: rigid attachments & split bottomwear). */
const CHAIN_ROLES = new Set(['headwear', 'eyewear', 'earwear', 'neckwear', 'objects', 'bottomwear'])

/** Resamples a polyline to at most `max` points (2..16 for Charamove `partProfile` chains), keeping root and tip exact. */
function resampleJoints(points: readonly Point[], max = 16): [number, number][] {
  if (points.length <= max) return points.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])
  const out: [number, number][] = []
  for (let i = 0; i < max; i += 1) {
    const t = (i / (max - 1)) * (points.length - 1)
    const lo = Math.floor(t)
    const hi = Math.min(points.length - 1, lo + 1)
    const f = t - lo
    const x = points[lo][0] * (1 - f) + points[hi][0] * f
    const y = points[lo][1] * (1 - f) + points[hi][1] * f
    out.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100])
  }
  return out
}

const clamp = (value: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, value))

/** Builds Charamove `partProfile` parts for ornament chains and skirts that map cleanly onto separate layers. */
function buildPartProfile(model: LivlivModel, made: readonly Made[], shown: readonly LivlivLayer[]): {
  partProfile: Record<string, unknown> | undefined
  bridgedOrnamentChains: Set<string>
  bridgedSkirt: boolean
} {
  const layerById = new Map(shown.map(l => [l.id, l]))
  const chainById = new Map<string, LivlivChain>(model.rigChains.map(c => [c.id, c]))
  const ornamentSet = new Set(model.ornamentChainIds)
  const parts: Record<string, unknown>[] = []
  const bridgedOrnamentChains = new Set<string>()
  const handledLayers = new Set<string>()
  let bridgedSkirt = false

  // Never bridge chains shared with rigid hair layers (`back-hair` / `front-hair`): since converted LivLiv hair
  // stays rigid with the head (`strands: []`), swinging hairpins/bows on hair chains would detach them from the hair.
  const rigidHairChains = new Set(
    made
      .filter(m => m.role === 'back-hair' || m.role === 'front-hair')
      .flatMap(m => layerById.get(m.of)?.bones ?? []),
  )

  for (const one of made) {
    if (parts.length >= 64) break
    if (one.fade || one.hair || !CHAIN_ROLES.has(one.role)) continue
    // Never bind chains to the merged neck/collar cut out of `body` (holds skin).
    if (one.role === 'neckwear' && one.of === 'body') continue
    const src = layerById.get(one.of)
    const boneIds = (src?.bones ?? []).filter(id => !rigidHairChains.has(id))
    const matched = boneIds.map(id => chainById.get(id)).filter((c): c is LivlivChain => c !== undefined).slice(0, 8)
    if (matched.length === 0) continue
    const lead = matched[0]
    const stiffness = Math.round(clamp(lead.k[0] / 200, 0.05, 0.95) * 100) / 100
    const weight = Math.round(clamp(0.2 + lead.hang * 0.65, 0.1, 0.95) * 100) / 100
    const motion = lead.hang >= 0.5 ? 'dangle' : 'sway'
    const bone = one.role === 'bottomwear' ? 'hips' : (lead.attach === 'head' || one.group === 'head') ? 'head' : 'chest'
    const anchor = resampleJoints(lead.points, 16)[0]
    parts.push({
      name: one.name.slice(0, 512),
      layer: one.name,
      separate: true,
      box: [one.picture.x, one.picture.y, one.picture.x + one.picture.width, one.picture.y + one.picture.height],
      anchor,
      bone,
      motion,
      material: one.role === 'bottomwear' ? 'cloth' : 'ribbon',
      stiffness,
      weight,
      chains: matched.map(c => ({ joints: resampleJoints(c.points, 16) })),
    })
    handledLayers.add(one.name)
    for (const c of matched) if (ornamentSet.has(c.id)) bridgedOrnamentChains.add(c.id)
    if (one.role === 'bottomwear') bridgedSkirt = true
  }

  // Standalone `role: 'skirt'` without explicit `rig.chains` still gets Charamove skirt sway via `partProfile`.
  for (const one of made) {
    if (parts.length >= 64) break
    if (one.role !== 'bottomwear' || handledLayers.has(one.name)) continue
    parts.push({
      name: one.name.slice(0, 512),
      layer: one.name,
      separate: true,
      box: [one.picture.x, one.picture.y, one.picture.x + one.picture.width, one.picture.y + one.picture.height],
      anchor: [one.picture.x + one.picture.width / 2, one.picture.y],
      bone: 'hips',
      motion: 'sway',
      material: 'cloth',
      stiffness: 0.35,
      weight: 0.5,
    })
    bridgedSkirt = true
  }

  return {
    partProfile: parts.length > 0 ? { version: 1, source: 'ai-vision', parts } : undefined,
    bridgedOrnamentChains,
    bridgedSkirt,
  }
}

/** `pictureOf`: a layer's picture at a path of its own, as large as the layer. */
export function convert(model: LivlivModel, pictureOf: (layer: LivlivLayer, path: string) => Picture, measure: Measure): Converted {
  const [W, H] = model.canvas
  const A = model.anchors
  const placed = (layer: LivlivLayer, path = layer.texture): Placed => ({ ...pictureOf(layer, path), x: layer.x, y: layer.y })
  const shown = model.layers
  const face = shown.find(one => one.id === 'face') ?? shown.filter(one => one.group === 'head' && !one.role).sort((a, b) => b.w * b.h - a.w * a.h)[0]
  if (!face) throw new Error('livliv-no-face')
  const made: Made[] = []
  const add = (of: string, role: string, name: string, picture: Placed | null, more: Partial<Made> = {}) => {
    const cut = picture && trimmed(picture)
    if (cut) made.push({ name, role, group: more.group ?? 'head', depth: DEPTH[role] ?? 1, picture: cut, of, ...more })
  }

  // The skin behind the eyes and the mouth belongs to the face: it lies on it, and nothing comes between.
  let skin = placed(face)
  const underlay = new Set(shown.filter(one => one.group === 'head' && !one.role && /^eye_[LR]_skin$/.test(one.id)).map(one => one.id))
  for (const one of shown) if (underlay.has(one.id)) skin = drawnOver(skin, placed(one))
  // An open eye is drawn on a patch of skin that covers what the face has under it: around the eye that skin stays with
  // the face, and where the eye itself was the face has its own.
  const openEyes = new Map(shown.filter(one => /^eye_[LR]$/.test(one.role)).map((one) => {
    const whole = placed(one)
    const { drawing, skin: bare } = offSkin(whole)
    const white = whiteOf(whole, bare, one.mask ? placed(one, one.mask) : null)
    const eye = grown(white.map((share, at) => (share > 0.02 || drawing.data[at * 4 + 3] > 12 ? 1 : 0)), whole.width, 2)
    // What LivLiv leaves on the face there, its shut eye's lid hides; so the face has the lid's skin, as far as the open
    // eye covers it.
    const shut = shown.find(({ role }) => role === one.role.replace('eye', 'lid'))
    if (shut) {
      const lid = offSkin(placed(shut)).skin
      skin = drawnOver(skin, faded(lid, (x, y) => {
        const [px, py] = [x + lid.x - whole.x, y + lid.y - whole.y]
        return px < 0 || py < 0 || px >= whole.width || py >= whole.height ? 0 : whole.data[(py * whole.width + px) * 4 + 3] / 255
      }))
    }
    skin = drawnOver(skin, faded(whole, (_x, _y, at) => 1 - eye[at]))
    // Lashes under the eye may be drawn on the face itself, and go when it shuts.
    const [x0, y0, x1, y1] = boxOf(faded(whole, (_x, _y, at) => white[at]))
    const [w, h] = [x1 - x0, y1 - y0]
    const below = offSkin(cutTo(skin, [x0 - w * 0.3, y1 - h * 0.35, x1 + w * 0.3, y1 + h * 0.45]))
    const lashes = pieceIn(below.drawing, [x0 - w * 0.2, y1 - h * 0.3, x1 + w * 0.2, y1 + h * 0.35], 'loose')
    if (lashes) {
      const about = grown(Array.from({ length: lashes.width * lashes.height }, (_, at) => (lashes.data[at * 4 + 3] ? 1 : 0)), lashes.width, 1)
      skin = drawnOver(skin, faded(below.skin, (_x, _y, at) => about[at]))
    }
    return [one, { drawing, white, lashes }] as const
  }))
  const mouth = shown.find(one => one.role === 'mouth')
  const lips = new Map<string, Placed>()
  if (mouth) {
    for (const [name, , kinds] of MOUTHS) {
      const index = kinds.map(kind => mouth.visemes.indexOf(kind)).find(index => index >= 0) ?? -1
      const { drawing, skin: bare } = offSkin(placed(mouth, index >= 0 ? mouth.frames[index] : mouth.texture))
      if (name === 'mouth-close') skin = drawnOver(skin, bare)
      lips.set(name, drawing)
    }
  }

  // The part of the body that goes with the head: the neck and what is by it, as far as LivLiv's own turn moves it. It
  // is skin and collar in one, so it goes as something worn there: a bare neck's edge the player blends into the skin.
  const body = shown.find(one => one.id === 'body') ?? shown.find(one => one.group === 'body' && !one.role)
  let neck: Box | null = null
  if (body) {
    for (const [x, y] of POSES) {
      const mesh = measure(x, y).find(one => one.id === body.id)
      if (!mesh) continue
      for (let at = 0; at < mesh.rest.length; at += 2) {
        if (Math.hypot(mesh.out[at] - mesh.rest[at], mesh.out[at + 1] - mesh.rest[at + 1]) < 0.6) continue
        const [px, py] = [mesh.rest[at], mesh.rest[at + 1]]
        neck = neck ? [Math.min(neck[0], px), Math.min(neck[1], py), Math.max(neck[2], px), Math.max(neck[3], py)] : [px, py, px + 1, py + 1]
      }
    }
  }

  // Ends of hair left on the body go with the hair behind, which lies next under it: drawn there they look the same.
  const headBox = boxOf(skin)
  const behind = shown.some(one => one.group === 'hair_back' && !WORN.test(one.id) && !EARS.test(one.id) && trimmed(placed(one)))
  const torso = body && { kept: placed(body), scraps: null, ...(behind ? scrapsOf(placed(body), Math.max(2, Math.round((headBox[2] - headBox[0]) * 0.012)), A.neckY + 0.24 * (headBox[3] - headBox[1])) : null) }

  let locks = 0
  const lockOf = new Map<string, string>()
  const pending = new Map<Side, { of: string, picture: Placed }>()
  const irises = (side: Side) => shown.filter(one => one.role === `iris_${side}` || one.role === `shine_${side}`)
  const eyes: Partial<Record<Side, { white: Box, iris: { x: number, y: number }, closeY: number }>> = {}
  const sideOf = (layer: LivlivLayer) => (layer.role.endsWith('_L') ? 'L' : 'R') as Side
  for (const layer of shown) {
    if (underlay.has(layer.id)) continue
    const { id, role, group } = layer
    if (layer === face) {
      add(id, 'face', 'face', skin)
    } else if (role === 'expr' || role === 'expr_brows' || role === 'blush' || role === 'hole' || role === 'edge' || role === 'edge_wide') {
      continue
    } else if (role === 'mouth') {
      for (const [name, fade] of MOUTHS) add(id, name, name, lips.get(name)!, { fade })
    } else if (role === 'lid_L' || role === 'lid_R') {
      const side = sideOf(layer)
      add(id, 'eye-close', `eye-close-${side}`, offSkin(placed(layer)).drawing, { side, fade: 'eyeClose' })
    } else if (role === 'eye_L' || role === 'eye_R') {
      const side = sideOf(layer)
      const whole = placed(layer)
      const { drawing, white: share, lashes } = openEyes.get(layer)!
      const inWhite = (at: number) => share[at]
      // The eye as drawn is laid under the iris where the white is, and over it where it is not.
      const kept = faded(whole, (_x, _y, at) => (whole.data[at * 4 + 3] ? Math.max(drawing.data[at * 4 + 3] / whole.data[at * 4 + 3], inWhite(at)) : 0))
      add(id, 'eyewhite', `eyewhite-${side}`, faded(kept, (_x, _y, at) => (inWhite(at) > 0.02 ? 1 : 0)), { side, fade: 'eyeOpen' })
      const lash = faded(kept, (_x, _y, at) => 1 - inWhite(at))
      for (let at = 0; at < lash.width * lash.height; at += 1) if (inWhite(at) < 0.98 && drawing.data[at * 4 + 3]) for (let channel = 0; channel < 3; channel += 1) lash.data[at * 4 + channel] = drawing.data[at * 4 + channel]
      const white = boxOf(faded(whole, (_x, _y, at) => inWhite(at)))
      const iris = shown.find(one => one.role === `iris_${side}`)
      eyes[side] = { white, iris: iris ? middle(placed(iris)) : center(white), closeY: layer.pivot?.[1] ?? white[1] + (white[3] - white[1]) * 0.62 }
      const allLashes = lashes ? joined(lash, lashes) : lash
      if (irises(side).length) pending.set(side, { of: id, picture: allLashes })
      else add(id, 'eyelash', `eyelash-${side}`, allLashes, { side, fade: 'eyeOpen' })
    } else if (/^(?:iris|shine)_[LR]$/.test(role)) {
      const side = sideOf(layer)
      add(id, 'irides', role.startsWith('iris') ? `irides-${side}` : `irides-highlight-${side}`, placed(layer), { side, fade: 'eyeOpen' })
      const lash = pending.get(side)
      if (lash && irises(side).at(-1) === layer) {
        add(lash.of, 'eyelash', `eyelash-${side}`, lash.picture, { side, fade: 'eyeOpen' })
        pending.delete(side)
      }
    } else if (id === 'brows') {
      const whole = placed(layer)
      const [left, right] = A.brows
      const split = left && right ? (left[2] + right[0]) / 2 : A.head.cx
      add(id, 'eyebrow', 'eyebrow-L', browOf(cutTo(whole, [0, 0, split, H])), { side: 'L' })
      add(id, 'eyebrow', 'eyebrow-R', browOf(cutTo(whole, [split, 0, W, H])), { side: 'R' })
    } else if (group === 'hair_front' || group === 'hair_side') {
      if (WORN.test(id)) {
        add(id, 'headwear', `headwear-${id}`, placed(layer))
      } else if (group === 'hair_side') {
        // Cut from the hair behind, piece by piece: it goes as that does, or the cuts show.
        add(id, 'back-hair', `back-hair-${id}`, placed(layer), { hair: true })
      } else {
        const name = `front-hair-${locks += 1}`
        lockOf.set(name, id)
        add(id, 'front-hair', name, placed(layer), { hair: true })
      }
    } else if (group === 'hair_back' || group === 'hair_inner') {
      if (WORN.test(id)) add(id, 'headwear', `headwear-${id}`, placed(layer))
      else if (EARS.test(id)) add(id, 'ears', `ears-${id}`, placed(layer))
      else add(id, 'back-hair', made.some(one => one.name === 'back-hair') ? `back-hair-${id}` : 'back-hair', placed(layer), { hair: true })
    } else if (layer === body) {
      const whole = torso!.kept
      if (neck) {
        const [x0, , x1, y1] = neck
        // Whole under the neck's soft edge and well past it: the player's own breathing parts the two by a pixel or so.
        const [soft, past] = [2.5, 24]
        const within = (x: number, y: number) => ramp(x0 - soft, x0 + soft, whole.x + x) * ramp(x1 + soft, x1 - soft, whole.x + x) * ramp(y1 + soft, y1 - soft, whole.y + y)
        const under = (x: number, y: number) => (whole.x + x > x0 + past && whole.x + x < x1 - past && whole.y + y < y1 - past ? 0 : 1)
        add(id, 'topwear', 'topwear', faded(whole, under), { group: 'body' })
        add(id, 'neckwear', 'neckwear', faded(whole, within), { group: 'body' })
      } else {
        add(id, 'topwear', 'topwear', whole, { group: 'body' })
      }
    } else if (role === 'skirt') {
      add(id, 'bottomwear', 'bottomwear', placed(layer), { group: 'body' })
    } else if (group === 'body') {
      if (/neck|jaw/.test(id)) add(id, 'neck', `neck-${id}`, placed(layer), { group: 'body' })
      else add(id, 'objects', `objects-${id}`, placed(layer), { group: 'body' })
    } else if (role === 'glasses' || id === 'glasses') {
      add(id, 'eyewear', 'eyewear', placed(layer))
    } else if (role === 'neck_shadow' || /neck|skin/.test(id)) {
      add(id, 'facedetail', `facedetail-${id}`, placed(layer))
    } else {
      add(id, 'headwear', `headwear-${id}`, placed(layer))
    }
  }

  // Of the faces drawn whole, what a figure has a place for: a laugh's shut eyes and its mouth, and a blush.
  const drawnFace = (id: string) => shown.find(one => one.role === 'expr' && one.expression === id)
  const besides = (after: (one: Made) => boolean, role: string, name: string, picture: Placed | null, of: string, more: Partial<Made>) => {
    const cut = picture && trimmed(picture)
    const index = made.findLastIndex(after)
    if (cut && index >= 0) made.splice(index + 1, 0, { name, role, group: 'head', depth: DEPTH[role], picture: cut, of, ...more })
    return !!cut && index >= 0
  }
  /** A shut eye without its lid. */
  const shutEye = (whole: Placed, side: Side): Placed | null => {
    const eye = eyes[side]
    if (!eye) return null
    const [x0, y0, x1, y1] = eye.white
    const [w, h] = [x1 - x0, y1 - y0]
    const patch = cutTo(whole, [x0 - w * 0.35, y0 - h * 0.45, x1 + w * 0.35, y1 + h * 0.4])
    return pieceIn(offSkin(patch).drawing, [x0, y0 - h * 0.1, x1, y1 + h * 0.15])
  }
  for (const one of made) {
    const lid = one.role === 'eye-close' && shown.find(({ id }) => id === one.of)
    if (lid) one.picture = trimmed(shutEye(placed(lid), one.side!) ?? one.picture) ?? one.picture
  }
  // Most have no laugh by that name: their smile is one, with its eyes shut. Drawn with them open it is one the
  // figure's own eyes do.
  const laughing = ['laugh', 'smile'].flatMap((id) => {
    const one = drawnFace(id)
    const squeezed = one ? (['L', 'R'] as const).map(side => shutEye(placed(one), side)) : []
    return one && squeezed.every(eye => eye && !hasWhite(eye)) ? [{ one, squeezed }] : []
  })[0]
  const laughs = { eyes: false, mouth: false }
  if (laughing) {
    const { one: laugh, squeezed } = laughing
    const whole = placed(laugh)
    laughs.eyes = (['L', 'R'] as const).every((side, index) => besides(one => one.role === 'eyelash' || one.role === 'eye-close', 'eye-squeeze', `eye-squeeze-${side}`, squeezed[index], laugh.id, { side, fade: 'eyeSqueeze' }))
    const shut = lips.get('mouth-close')
    if (shut && mouth) {
      const [x0, y0, x1, y1] = boxOf(shut, 96)
      const [w, middleY] = [x1 - x0, (y0 + y1) / 2]
      const room = [Math.min(x0 - w * 0.5, mouth.x), middleY - w * 0.8, Math.max(x1 + w * 0.5, mouth.x + mouth.w), middleY + w * 1.4] as const
      // Not as far down as the chin, whose line would be there twice.
      const drawn = pieceIn(offSkin(cutTo(whole, room)).drawing, [x0 - w * 0.2, middleY - w * 0.4, x1 + w * 0.2, middleY + w * 0.6])
      if (drawn) {
        lips.set('mouth-maniac', drawn)
        laughs.mouth = besides(one => one.role.startsWith('mouth-'), 'mouth-maniac', 'mouth-maniac', drawn, laugh.id, { fade: 'mouthManiac' })
      }
    }
  }
  const shy = drawnFace('shy')
  const ownBlush = shown.find(one => one.role === 'blush')
  if (shy || ownBlush) {
    // From under the eyes down, coming in softly: along them, as one may be lower than the other.
    const [left, right] = [eyes.L ?? eyes.R, eyes.R ?? eyes.L].map(eye => eye?.white)
    const cheek = (x: number, y: number) => {
      if (!left || !right) return 1
      const [from, to] = [center(left).x, center(right).x]
      const along = Math.min(1.3, Math.max(-0.3, to > from ? (x - from) / (to - from) : 0))
      const under = left[3] + (right[3] - left[3]) * along
      const h = left[3] - left[1]
      const share = ramp(under - h * 0.05, under + h * 0.5, y)
      return share * share * (3 - 2 * share)
    }
    const reddened = shy ? blushOf(placed(shy), skin, cheek) : null
    const whole = ownBlush ? reddened ? joined(reddened, placed(ownBlush)) : placed(ownBlush) : reddened
    besides(one => one.role === 'face', 'accent-blush', 'accent-blush', whole, (shy ?? ownBlush)!.id, { fade: 'accentBlush' })
  }

  /**
   * The faces that are drawn whole, but for the mouth, which stays the figure's own and can speak. Each is laid on what
   * it leaves out, her eyes as they are with nothing asked of them: it has no eyes where they stay as they were. Gives
   * back which there are.
   */
  function drawnFaces(): Set<string> {
    const there = Object.entries(DRAWN_FACES).flatMap(([id, fade]) => {
      const one = drawnFace(id)
      const picture = one?.talk ? trimmed(placed(one, one.talk)) : null
      return picture && drawnBox(picture, FIRM) ? [{ id, fade, of: one!.id, picture }] : []
    })
    const hairAt = () => made.findIndex(one => one.role === 'front-hair')
    /** Over all that is on the face and under the hair in front of it. */
    const place = () => made.findLastIndex((one, index) => /^(?:irides|eyelash|eyewhite|eye-|mouth-)/.test(one.role) && (hairAt() < 0 || index < hairAt())) + 1
    if (there.length === 0 || place() === 0) return new Set()
    const box = boxOf(skin)
    const edge = (box[2] - box[0]) * 0.05
    const around = (boxes: Box[]): Box => [Math.min(...boxes.map(one => one[0])) - edge * 2, Math.min(...boxes.map(one => one[1])) - edge * 2, Math.max(...boxes.map(one => one[2])) + edge * 2, Math.max(...boxes.map(one => one[3])) + edge * 2]
    const under = (['L', 'R'] as const).flatMap((side) => {
      const own = made.filter(one => one.side === side && /^(?:eyewhite|irides|eyelash)$/.test(one.role))
      const eye = [...openEyes].find(([one]) => one.role === `eye_${side}`)
      if (!eye || own.length === 0) return []
      const [{ x, y, w }, { white }] = eye
      const zone = around([...own, ...made.filter(one => one.side === side && one.role === 'eyebrow')].map(one => boxOf(one.picture, 24)))
      const eyes = own.reduce((whole, { role, picture }) => drawnOver(whole, role !== 'irides' ? picture : faded(picture, (px, py) => {
        const [column, row] = [px + picture.x - x, py + picture.y - y]
        return column < 0 || row < 0 || column >= w || row * w + column >= white.length ? 0 : white[row * w + column]
      })), cutTo(skin, zone))
      return [softly(eyes, zone, edge)]
    })
    // Her own brows lie over the hair, and would stay to be seen over what is drawn. So each goes under it; over the hair
    // stays only what crosses it, and there each face has that hair once more.
    const brows = made.filter(one => one.role === 'eyebrow')
    const crossed: Box[] = []
    for (const brow of brows) {
      const index = made.indexOf(brow)
      const over = made.slice(0, index).filter(one => one.role === 'front-hair').map(one => one.picture)
      const crossing = trimmed(faded(brow.picture, (x, y) => Math.max(0, ...over.map((hair) => {
        const [px, py] = [x + brow.picture.x - hair.x, y + brow.picture.y - hair.y]
        return px < 0 || py < 0 || px >= hair.width || py >= hair.height ? 0 : (hair.data[(py * hair.width + px) * 4 + 3] / 255) ** 4
      }))))
      made.splice(index, 1, ...(crossing ? [{ ...brow, name: `${brow.name}.over`, picture: crossing }] : []))
      if (crossing) crossed.push(around([boxOf(crossing, 1)]))
    }
    const locks = made.filter(one => one.role === 'front-hair')
    const last = made.findLastIndex(one => one.role === 'front-hair' || one.role === 'eyebrow') + 1
    made.splice(last, 0, ...there.flatMap(({ id, fade }) => locks.flatMap((lock): Made[] => {
      const again = crossed.map(box => softly(lock.picture, box, edge)).reduce<Placed | null>((whole, one) => (whole ? joined(whole, one) : one), null)
      const picture = again && trimmed(again)
      return picture ? [{ name: `${lock.name}.${id}`, role: lock.role, group: 'head', depth: lock.depth, picture, fade, of: lock.of }] : []
    })))
    const plain = under.reduce<Placed>((whole, one) => joined(whole, one), { ...blank(1, 1), x: Math.round(box[0]), y: Math.round(box[1]) })
    made.splice(place(), 0, ...brows, ...there.map(({ id, fade, of, picture }): Made => {
      // Where its mouth was taken out LivLiv leaves a faint ring.
      const firm = spread(Uint8Array.from({ length: picture.width * picture.height }, (_, index) => (picture.data[index * 4 + 3] >= FIRM ? 1 : 0)), picture.width, Math.ceil(edge))
      return { name: `facedetail-${id}`, role: 'facedetail', group: 'head', depth: DEPTH.facedetail, picture: trimmed(joined(plain, faded(picture, (_x, _y, index) => firm[index])))!, fade, of }
    }))
    return new Set(there.map(({ id }) => id))
  }

  const faceDrawn = drawnFaces()

  const hairBehind = made.find(one => one.name === 'back-hair')
  if (hairBehind && torso?.scraps) hairBehind.picture = joined(hairBehind.picture, torso.scraps)

  // The hair behind goes on under the locks that lie over it.
  const locksOver = new Set(shown.filter(one => one.group === 'hair_side' || one.group === 'hair_front').map(one => one.id))
  for (const one of made) {
    if (one.role !== 'back-hair' || locksOver.has(one.of)) continue
    for (const other of made) if (other.hair && locksOver.has(other.of)) one.picture = trimmed(carriedUnder(one.picture, other.picture, CARRIED)) ?? one.picture
  }

  const faceBox = boxOf(skin)
  const [faceWidth, faceHeight] = [faceBox[2] - faceBox[0], faceBox[3] - faceBox[1]]
  const faceMiddle = middle(skin)
  const lipsBox = lips.has('mouth-close') ? boxOf(lips.get('mouth-close')!, 96) : [A.head.cx - 1, faceBox[3] - faceHeight * 0.2, A.head.cx + 1, faceBox[3] - faceHeight * 0.18] as Box
  const lipsMiddle = center(lipsBox)
  const at = (name: string) => A.body?.[name]
  const mean = (a?: readonly number[], b?: readonly number[], axis = 0) => (a && b ? (a[axis] + b[axis]) / 2 : undefined)
  const neckTop = Math.max(faceBox[1], neck?.[1] ?? body?.y ?? A.neckY)
  const neckBottom = Math.max(A.neckY + 0.24 * faceHeight, neckTop + 1)
  const neckX = at('neck')?.[0] ?? A.head.cx
  const hips = { x: mean(at('hip_l'), at('hip_r')) ?? neckX, y: mean(at('hip_l'), at('hip_r'), 1) ?? H }
  const eyeAnchor = (side: Side) => {
    const eye = eyes[side]
    return eye && { x0: eye.white[0], y0: eye.white[1], x1: eye.white[2], y1: eye.white[3], icx: eye.iris.x, icy: eye.iris.y, closeY: eye.closeY }
  }
  // Its left is the picture's right.
  const joints = A.body && Object.fromEntries(['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'].flatMap(name => (['l', 'r'] as const).flatMap(side => {
    const point = at(`${name}_${side}`)
    return point ? [[`${name}${side === 'l' ? 'R' : 'L'}`, { x: point[0], y: point[1], score: typeof point[2] === 'number' && Number.isFinite(point[2]) ? point[2] : 1 }]] : []
  })))

  const families: Family[] = [
    { name: 'face', layers: [face.id], grid: 33 },
    ...(['L', 'R'] as const).flatMap((side): Family[] => [{ name: `eye:${side}`, layers: [`eye_${side}`], grid: 17 }, { name: `iris:${side}`, layers: [`iris_${side}`], grid: 9 }]),
    ...(mouth ? [{ name: 'mouth', layers: [mouth.id], grid: 13 }] : []),
    ...(['L', 'R'] as const).map((side): Family => {
      const split = A.brows[0] && A.brows[1] ? (A.brows[0][2] + A.brows[1][0]) / 2 : A.head.cx
      return { name: `brow:${side}`, layers: ['brows'], grid: 13, inside: x => (side === 'L' ? x < split : x > split) }
    }),
    { name: 'back-hair', layers: [...new Set(made.filter(one => one.role === 'back-hair').map(one => one.of))], grid: 33 },
    ...[...lockOf].map(([name, id]): Family => ({ name: `front-hair:${name.slice('front-hair-'.length)}`, layers: [id], grid: 25 })),
    ...(lockOf.size > 0 ? [{ name: 'front-hair', layers: [...new Set(lockOf.values())], grid: 25 }] : []),
    { name: 'headwear', layers: made.filter(one => one.role === 'headwear').map(one => one.of), grid: 33 },
    { name: 'ears', layers: made.filter(one => one.role === 'ears').map(one => one.of), grid: 9 },
    ...(body && neck ? [{ name: 'neckwear', layers: [body.id], grid: 21, inside: (x: number, y: number) => x >= neck[0] - 12 && x <= neck[2] + 12 && y <= neck[3] + 12 }] : []),
  ]
  // The iris is named by its layer's id, not its role.
  const byRole = (role: string) => shown.find(one => one.role === role)?.id ?? ''
  for (const family of families) family.layers = family.layers.map(id => (/^(?:eye|iris)_[LR]$/.test(id) ? byRole(id) : id)).filter(Boolean)
  // A mesh reaches past its drawing, and what is not drawn need not go where it says.
  const drawn = new Map(shown.map(one => [one.id, placed(one)]))
  const turnKeyforms = turnKeysOf(measure, families, (id, x, y) => {
    const picture = drawn.get(id)
    if (!picture) return 1
    const [px, py] = [Math.round(x - picture.x), Math.round(y - picture.y)]
    if (px < 0 || py < 0 || px >= picture.width || py >= picture.height) return 0.02
    return 0.02 + picture.data[(py * picture.width + px) * 4 + 3] / 255
  })

  // LivLiv cuts its hair out of one picture, the face and the clothes as well. Were its hair to hang and swing by itself,
  // as other figures' does, the cuts would open as the head tilts. So it goes with the head: it has no strands.
  const { atlas, cuts } = packed(made.map(one => one.picture))
  const layers = made.map((one, index) => ({
    name: one.name, role: one.role, z: index, depth: one.depth, group: one.group, phys: null, fade: one.fade ?? null, side: one.side ?? null,
    x: one.picture.x, y: one.picture.y, w: one.picture.width, h: one.picture.height, atlas: cuts[index], strands: [],
  }))
  const v = (y: number) => (y - faceBox[1]) / (1.12 * faceHeight)
  const eyesY = eyes.L && eyes.R ? (center(eyes.L.white).y + center(eyes.R.white).y) / 2 : faceBox[1] + faceHeight * 0.55
  const profile = [[0.06, 0.1], [v(eyesY), 0.02], [v(eyesY + (lipsMiddle.y - eyesY) * 0.6), 0.3], [v(lipsMiddle.y), 0.06], [1 / 1.12, 0.14]].map(([v, z]) => ({ v, z }))
  const lip = (material: string, picture: Placed | undefined) => {
    const [x0, y0, x1, y1] = picture ? boxOf(picture, 96) : lipsBox
    const [width, height] = [Math.max(1, x1 - x0), Math.max(1, y1 - y0)]
    return { material, centerX: (x0 + x1) / 2, centerY: (y0 + y1) / 2, width, height, leftCornerY: (y0 + y1) / 2, rightCornerY: (y0 + y1) / 2, fillRatio: 0.8, aperture: Math.min(4, height / width) }
  }
  const materials = ['mouthClose', 'mouthOpen', 'mouthWide', 'mouthRound', 'mouthNarrow', 'mouthManiac']
  const { partProfile, bridgedOrnamentChains, bridgedSkirt } = buildPartProfile(model, made, shown)
  const keptFace = laughs.eyes && laughs.mouth ? laughing?.one.expression : undefined
  const unbridgedChains = Math.max(0, model.chains - bridgedOrnamentChains.size)
  const lost: Lost = {
    faces: model.expressions.filter(({ id }) => id !== keptFace && !faceDrawn.has(id)).map(({ id, labels }) => ({ id, names: labels })),
    laugh: keptFace !== undefined,
    smile: keptFace === 'smile',
    toggles: model.toggles,
    parts: model.parts,
    chains: unbridgedChains,
  }
  const bridged: Bridged = { chains: bridgedOrnamentChains.size, skirt: bridgedSkirt }
  const playback = {
    kind: 'myriad-figure',
    version: 8,
    credits: [
      { name: 'Anime2.5DRig', url: 'https://github.com/852wa/Anime2.5DRig', license: 'MIT', copyright: 'Copyright (c) 2026 hakoniwa' },
    ],
    madeFrom: { ...model.from, lost },
    pixelCanvas: { width: W, height: H },
    layers,
    anchors: {
      face: { x0: faceBox[0], y0: faceBox[1], x1: faceBox[2], y1: faceBox[3], cx: faceMiddle.x, cy: faceMiddle.y },
      neckPivot: { x: neckX, y: neckBottom - 0.15 * (neckBottom - neckTop) },
      neckTop,
      neckBottom,
      bodyPivot: A.groundY === null ? { x: neckX, y: H } : hips,
      ...(A.groundY === null ? {} : { groundY: A.groundY }),
      mouth: { x0: lipsBox[0], y0: lipsBox[1], x1: lipsBox[2], y1: lipsBox[3], cx: lipsMiddle.x, cy: lipsMiddle.y },
      faceScale: faceWidth / 333,
      ...(eyes.L ? { eyeL: eyeAnchor('L') } : {}),
      ...(eyes.R ? { eyeR: eyeAnchor('R') } : {}),
      ...(joints && Object.keys(joints).length ? { skeleton: { model: 'livliv', joints } } : {}),
    },
    mouthProfile: {
      version: 1,
      source: 'alpha-contour',
      silhouettes: materials.map((material, index) => lip(material, material === 'mouthManiac' ? lips.get('mouth-maniac') ?? lips.get('mouth-open') : lips.get(MOUTHS[index][0]))),
      bridges: materials.flatMap((first, index) => materials.slice(index + 1).map(second => ({ first, second, widthScale: 0.95, heightScale: 0.85, neutralization: 0.5, centerOffsetX: 0, centerOffsetY: 0 }))),
    },
    chestProfile: {
      version: 2, enabled: false, source: 'geometry-fallback',
      centerX: A.chest?.cx ?? neckX, centerY: Math.min(H, A.chest?.cy ?? neckBottom + faceHeight * 0.6), radiusX: Math.min(W / 2, A.chest?.rx ?? faceWidth * 0.6), radiusY: Math.min(H / 2, A.chest?.ry ?? faceWidth * 0.4),
      visibleScale: 0.5, motionScale: 0.3, frequencyScale: 1, supportScale: 0.45, garmentMotionScale: 0.5, confidence: 0,
    },
    shellProfile: {
      version: 1, source: 'anchor-derived', enabled: true, blend: 0.5,
      head: { centerX: faceMiddle.x, centerY: faceBox[1] + 0.45 * faceHeight, radiusX: 0.62 * faceWidth, radiusY: 0.72 * faceHeight, radiusZ: 0.45 * faceWidth },
      faceProfile: { enabled: true, startY: faceBox[1], endY: faceBox[1] + 1.12 * faceHeight, points: profile },
      hair: {
        centerX: faceMiddle.x, centerY: Math.max(0, faceBox[1] + 0.4 * faceHeight), radiusX: 0.71 * faceWidth, radiusY: 0.8 * faceHeight, radiusZ: 0.4725 * faceWidth,
        frontGap: 0.18, frontBulge: 1, backDepth: 0.35, crownRound: 0.2,
        hairlinePin: { enabled: true, mode: 'strand-roots', centerX: 0, centerY: -0.45, halfWidth: 1.1, halfHeight: 0.32, feather: 0.06 },
      },
      // Of a standing one the body is one drawing down to the feet: turned as a chest is, its legs would grow thick and thin.
      torso: { enabled: A.groundY === null, blend: 0.5, centerX: neckX, radiusX: 0.95 * faceWidth, radiusZ: 0.55 * faceWidth, yawFollowScale: 0 },
    },
    ...(partProfile ? { partProfile } : {}),
    turnKeyforms,
  }

  return { playback, atlas, lost, bridged }
}

/** Between two cuts of the atlas (docs/format.md §7). */
const GUTTER = 8

/** The pictures laid out in one, row by row, the tallest first. */
function packed(pictures: readonly Placed[]): { atlas: Picture, cuts: { x: number, y: number, w: number, h: number }[] } {
  const order = pictures.map((_, index) => index).sort((a, b) => pictures[b].height - pictures[a].height || pictures[b].width - pictures[a].width)
  const widest = Math.max(...pictures.map(one => one.width)) + GUTTER * 2
  const lay = (width: number) => {
    const at: { x: number, y: number }[] = []
    let [x, y, row] = [GUTTER, GUTTER, 0]
    for (const index of order) {
      const one = pictures[index]
      if (x + one.width + GUTTER > width) [x, y, row] = [GUTTER, y + row + GUTTER, 0]
      at[index] = { x, y }
      x += one.width + GUTTER
      row = Math.max(row, one.height)
    }
    return { width, height: Math.ceil((y + row + GUTTER) / 4) * 4, at }
  }
  const tries = [...new Set([1024, 1536, 2048, 2560, 3072, 4096, 6144, 8192].map(width => Math.max(256, Math.ceil(Math.max(width, widest) / 4) * 4)))].map(lay)
  const { width, height, at } = tries.reduce((best, one) => {
    const [a, b] = [Math.max(best.width, best.height), Math.max(one.width, one.height)]
    return b < a || (b === a && one.width * one.height < best.width * best.height) ? one : best
  })
  if (Math.max(width, height) > 8192) throw new Error('livliv-figure-large')
  const atlas = blank(width, Math.max(256, height))
  for (const index of order) {
    const one = pictures[index]
    for (let y = 0; y < one.height; y += 1) atlas.data.set(one.data.subarray(y * one.width * 4, (y + 1) * one.width * 4), ((at[index].y + y) * width + at[index].x) * 4)
  }
  return { atlas, cuts: pictures.map((one, index) => ({ x: at[index].x / width, y: at[index].y / atlas.height, w: one.width / width, h: one.height / atlas.height })) }
}
