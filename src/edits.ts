// What the accessories panel edits, as data: the pieces of a package one may change, the draft of
// changes made to them, and the edit record and player preview that draft is (docs/edit-record.md
// in the player). No drawing and no I/O here.

import type { Chain } from './chains'
import type { Anchors } from './anchors'
import type { DrawnArms, ModelledArm } from './armBind'
import type { BoundStep } from './boundSteps'
import type { HairRole, Strand } from './hair'
import type { Turns } from './turnBind'
import type { Hold, Reach, Reaches } from './reach'
import type { Shape } from './shape'
import type { Sleeve } from './sleeveMarks'
import type { Rings } from './sleeves'
import { drawnArms } from './armBind.ts'
import { boundSteps, chainsOf, isBoundStep, isStill, keptOf, takeBound, takeBoneless, withKept } from './boundSteps.ts'
import { HAIR } from './hair.ts'
import { holdOf, reachOf } from './reach.ts'
import { isOfLivLiv } from './livliv/made.ts'
import { goesWith } from './shape.ts'

export const EDITABLE_ROLES = ['headwear', 'earwear', 'neckwear', 'topwear', 'bottomwear', 'legwear', 'footwear', 'objects'] as const
export type EditableRole = (typeof EDITABLE_ROLES)[number]

/** The first playback version whose layers name pieces (`piece`) and that has a piece table. */
export const PIECES_VERSION = 9

/** The first that says which layers are drawn only inside others (`drawing`, docs/format.md §5.15). */
const DRAWING_VERSION = 10

/** Coarse body garments that, split the old way, hold skin too: not changed as a whole. */
const HOLDS_SKIN: readonly string[] = ['topwear', 'bottomwear']

/** An arm's joints in its layer, and how near the viewer each is (docs/format.md §5.3.6). */
type Joints = Record<'shoulder' | 'elbow' | 'wrist', readonly number[]>

interface PlaybackLayer {
  name: string
  role?: string
  piece?: string
  side?: string | null
  /** A gesture's arm, hidden until she makes it. */
  armVariant?: { gesture: string, model?: { upper: number, fore: number, rest: Joints, raised: Joints, hand: (readonly number[])[], handOutline?: Rings, skin?: readonly [number, number, number] }, held?: Reach }
  x?: number
  y?: number
  w?: number
  h?: number
  z?: number
  /** Its cut in the atlas, shares of the atlas's width and height. */
  atlas?: { x: number, y: number, w: number, h: number }
  fade?: unknown
  phys?: unknown
  /** Where other pieces are in it (docs/format.md §5.14.2). */
  pieceRegions?: { piece: string }[]
}

/** How a moving part moves (docs/format.md §5.10, the fields a `motion` step sets). */
export const MOTION_KINDS = ['rigid', 'sway', 'dangle', 'flutter'] as const
export type MotionKind = (typeof MOTION_KINDS)[number]

export interface Motion {
  motion: MotionKind
  anchor: [number, number]
  bone: string
  material: string
  stiffness: number
  weight: number
}

interface Part extends Partial<Motion> {
  layer?: string | null
  separate?: boolean
  chains?: unknown
}

export interface Playback {
  version?: number
  layers: PlaybackLayer[]
  pieces?: { pieces?: { id: string, label?: string, kind?: string }[] }
  partProfile?: { parts?: Part[] }
  drawing?: { clips?: { layers: string[], inside?: string[] }[] }
  editRecord?: EditRecord
  editBase?: string
}

/** One thing in the panel: a piece, or (on a package split the old way) a layer. */
export interface PieceRow {
  /** Of a figure made of a LivLiv character, whose clothes are one: what its kinds are called is not what they are elsewhere. */
  made?: boolean
  /** What a step names (docs/edit-record.md §2). */
  target: string
  role: EditableRole | 'handwear' | HairRole
  /** Its own name from the package's piece table, or the one it is given instead; absent, the package has none. */
  label?: string
  /** The package's own name for it, when `label` is another it is given. */
  ownLabel?: string
  /** The layers some of its own are drawn only inside of. */
  inside?: string[]
  /** 1-based among the rows of its role, when there are several. */
  ordinal?: number
  /** The package layers it is drawn as. */
  layers: string[]
  /** Split the old way with skin in it: shown, not changed. */
  holdsSkin: boolean
  /** How it moves now: its first moving part, when it has one. */
  motion?: Motion
  /** Those of `layers` the package itself gives bones: they swing by them however the piece is said to move. */
  boned?: readonly string[]
  /** Those of `layers` that swing, `boned` among them; absent, none does. */
  swinging?: readonly string[]
  /**
   * Its moving parts hang from different points or bones: a `motion` step would give them all
   * one (docs/edit-record.md §4.4), so only "as it is" and "still" are offered.
   */
  mixedParts: boolean
  /** Where a new moving part hangs from: the top middle of its first layer, the one the edit program gives it. */
  hangsFrom: [number, number]
  /** Its side on the picture (`L`/`R`), when its first layer has one. */
  side?: string
  /** An arm of hers (`armRows`): its pictures may be drawn over, and nothing else changed. What each of `layers` is. */
  arms?: readonly ArmPicture[]
  /** Where the package has the bones of those that are modelled. */
  bones?: readonly ModelledArm[]
  /** Split off with the brush in the draft: it is there only while its `assigned` is. */
  split?: true
}

/** One picture of an arm: hanging (`rest`) or held up for a gesture, and whether it is the hand by itself. */
export interface ArmPicture {
  gesture: string
  hand: boolean
}

/** A colour a piece is dyed in after its shift, which gives white, grey and black pieces one (§4.2, `tint`). */
export interface Tint {
  /** `#rrggbb`, lowercase. */
  color: string
  /** Percent, a whole number. */
  strength: number
}

export interface Recolor {
  hue: number
  saturation: number
  lightness: number
  tint?: Tint
}

/** A layer's picture drawn over in another program (docs/edit-record.md §4.9): `of` is the fingerprint of the one it was made from (that of `groundOf`'s package). */
export interface Redrawn {
  of: string
  image: string
}

export interface Change {
  removed?: boolean
  /** What it is called from now on; only a piece the package's table lists can be renamed. */
  name?: string
  /** Its layers drawn over, by the layer's name. */
  redrawn?: Record<string, Redrawn>
  recolor?: Recolor
  order?: { above: string } | { below: string }
  /** How it moves from now on; `null`: it does not move on its own. Absent: as it is. */
  motion?: Motion | null
  /** It was made still by hand, and not only read as such: the bones the package or a record read gives it go too. */
  boneless?: true
}

/** The classes a piece can be added as (docs/edit-record.md §4.5). */
export const ADDED_CLASSES = ['headwear', 'earwear', 'neckwear', 'objects'] as const
export type AddedClass = (typeof ADDED_CLASSES)[number]

/** What a piece can be worn on, and the roles of the layers that are each (the edit program's `BODY_MOUNTS`). */
export const BODY_MOUNTS: readonly { name: string, roles: readonly string[], side?: 'L' | 'R', head: boolean }[] = [
  { name: 'front-hair', roles: ['front-hair'], head: true },
  { name: 'back-hair', roles: ['back-hair'], head: true },
  { name: 'face', roles: ['face'], head: true },
  { name: 'ears@l', roles: ['ears'], side: 'L', head: true },
  { name: 'ears@r', roles: ['ears'], side: 'R', head: true },
  { name: 'neck', roles: ['neck'], head: false },
  { name: 'torso', roles: ['topwear'], head: false },
  { name: 'waist', roles: ['bottomwear', 'topwear'], head: false },
  { name: 'handwear@l', roles: ['handwear'], side: 'L', head: false },
  { name: 'handwear@r', roles: ['handwear'], side: 'R', head: false },
  { name: 'legwear@l', roles: ['legwear'], side: 'L', head: false },
  { name: 'legwear@r', roles: ['legwear'], side: 'R', head: false },
  { name: 'footwear@l', roles: ['footwear'], side: 'L', head: false },
  { name: 'footwear@r', roles: ['footwear'], side: 'R', head: false },
]

/** Whether a piece sits on the head: by what it is worn on (a body part, or another piece's id), else by its class. */
export function sitsOnHead(role: string, mount: string | null | undefined): boolean {
  const body = BODY_MOUNTS.find(each => each.name === mount)
  if (body) return body.head
  return ['headwear', 'earwear', 'eyewear'].includes(mount ? mount.split(/[:@]/)[0] : role)
}

/** A piece added from a picture: what its `add` step says, and the picture's size (not in the step). */
export interface Added {
  target: string
  label: string
  image: string
  width: number
  height: number
  x: number
  y: number
  mount: string
  place: { above: string } | { below: string }
  motion: Motion | null
  /** As a change's (`Change`). */
  boneless?: true
  /** The colour it is changed to: a step of its own, after the pictures (docs/edit-record.md §4.2). */
  recolor?: Recolor
  /** How its picture was drawn from the one it came as; not part of the record. */
  shape?: Shape
  /** The shape its picture is still to be drawn in (./useFinish.ts), it being askew until then, and the bone of the arm it is on. Not part of the record. */
  asks?: { shape: Shape, bone?: number }
}

/**
 * Pixels the brush moved out of a layer (docs/edit-record.md §4.6): into a new piece when it has a
 * `label`, else into the piece `target` the package has. `mask` is a kept image placed 1:1 at (`x`, `y`).
 */
export interface Assigned {
  target: string
  label?: string
  from: string
  mask: string
  x: number
  y: number
  mount?: string
}

/** The joints of the skeleton found on the portrait (docs/edit-record.md §4.7), `nose` first. */
export const JOINTS = ['nose', ...['eye', 'ear', 'shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'bigToe', 'smallToe', 'heel'].flatMap(joint => [`${joint}L`, `${joint}R`])]

/** The changes made, by target, the pieces added, the pixels moved, the joints put elsewhere, and the steps of a loaded record that name nothing here. */
export interface Draft {
  changes: Record<string, Change>
  added?: Added[]
  assigned?: Assigned[]
  /** Where joints are put, by name: canvas pixels. */
  joints?: Record<string, [number, number]>
  /** Pieces' own bones put by hand, by layer (./chains.ts). */
  chains?: Record<string, Chain[]>
  /** What her hair swings by, put by hand, by layer (./hair.ts). */
  hair?: Record<string, Strand[]>
  /** The points she moves about (./anchors.ts). */
  anchors?: Anchors
  /** Her raised arms' bones, by layer (./armBind.ts). */
  arms?: DrawnArms
  /** How her head's parts turn, off how they were fitted (./turnBind.ts). */
  turns?: Turns
  /** Where gestures hold her hands (./reach.ts). */
  reaches?: Reaches
  unmatched: Step[]
}

export type Step =
  | { op: 'remove', target: string }
  | { op: 'recolor', target: string, hue: number, saturation: number, lightness: number, tint?: Tint }
  | { op: 'order', target: string, above?: string, below?: string }
  | { op: 'motion', target: string, motion: Motion | null }
  | { op: 'add', target: string, label: string, image: string, x: number, y: number, mount: string, above?: string, below?: string, motion?: Motion | null }
  | { op: 'assign', target: string, label?: string, from: string, mask: string, x: number, y: number, mount?: string }
  | { op: 'joint', target: string, x: number, y: number }
  /** The pixels of an arm's picture that are the piece's: its sleeve, found when a record is made (./sleeveMarks.ts). */
  | Region
  /** `target` is a gesture. */
  | ({ op: 'hold' } & Hold)
  /** `target` is a layer's name. */
  | { op: 'replace', target: string, of: string, image: string }
  | { op: 'rename', target: string, label: string }
  | BoundStep

export interface Region { op: 'region', target: string, layer: string, mask: string, x: number, y: number }

export interface EditRecord {
  recordVersion: 1
  basis: { sourceMasterAssetId: string }
  steps: Step[]
}

function isEditable(role: string | undefined): role is EditableRole {
  return (EDITABLE_ROLES as readonly string[]).includes(role ?? '')
}

/** Whether the player swings a layer by bones its part gives (docs/format.md §5.10.2). */
function takesBones({ role, piece, fade, phys }: PlaybackLayer): boolean {
  if (role === 'topwear' || role === 'bottomwear') return piece?.includes(':') ?? false
  return ['headwear', 'earwear', 'neckwear', 'objects'].includes(role ?? '') && !fade && !phys
}

/** The pieces of `playback` one may change, in the order the package draws them. */
export function pieceRows(playback: Playback): PieceRow[] {
  const pieces = (playback.version ?? 0) >= PIECES_VERSION
  const table = new Map((playback.pieces?.pieces ?? []).map(piece => [piece.id, piece]))
  const rows = new Map<string, PieceRow>()
  const made = isOfLivLiv(playback)
  /** Rows of layers that name no piece. */
  const coarse = new Set<string>()
  for (const layer of playback.layers) {
    if (!isEditable(layer.role)) continue
    const piece = pieces ? layer.piece : undefined
    if (piece !== undefined && table.get(piece)?.kind === 'body') continue
    const target = piece ?? layer.name.split('.')[0]
    if (piece === undefined || !piece.includes(':')) coarse.add(target)
    const row = rows.get(target)
    if (row) {
      row.layers.push(layer.name)
      continue
    }
    rows.set(target, {
      target,
      role: layer.role,
      label: piece === undefined ? undefined : table.get(piece)?.label,
      layers: [layer.name],
      // Of a LivLiv character the neck itself is drawn in what it has there.
      holdsSkin: piece === undefined && (HOLDS_SKIN.includes(layer.role) || (made && layer.role === 'neckwear')),
      mixedParts: false,
      hangsFrom: [Math.round((layer.x ?? 0) + (layer.w ?? 0) / 2), Math.round(layer.y ?? 0)],
      side: layer.side ?? undefined,
      ...(made ? { made } : {}),
    })
  }
  // On a package split the old way, a target that is a role's own name is the whole coarse class
  // to the edit program (docs/edit-record.md §2): every layer of that role that names no piece.
  for (const row of rows.values()) {
    if (!coarse.has(row.target) || row.target !== row.role) continue
    for (const [target, other] of rows) {
      if (other === row || other.role !== row.role || !coarse.has(target)) continue
      row.layers.push(...other.layers)
      rows.delete(target)
    }
  }
  const all = [...rows.values()]
  for (const { layers, inside } of (playback.version ?? 0) >= DRAWING_VERSION ? playback.drawing?.clips ?? [] : []) {
    if (!inside) continue
    for (const row of all) if (row.layers.some(layer => layers.includes(layer))) row.inside = [...(row.inside ?? []), ...inside]
  }
  const parts = (playback.partProfile?.parts ?? []).filter(isMotion)
  for (const row of all) {
    // A merged coarse row: the edit program's first layer is the first in drawing order.
    const first = playback.layers.find(layer => row.layers.includes(layer.name))
    if (first) {
      row.hangsFrom = [Math.round((first.x ?? 0) + (first.w ?? 0) / 2), Math.round(first.y ?? 0)]
      row.side = first.side ?? undefined
    }
    const own = parts.filter(part => part.layer != null && row.layers.includes(part.layer))
    if (own.length > 0) row.motion = motionOf(own[0])
    const boned = playback.layers.filter(layer => row.layers.includes(layer.name) && takesBones(layer) && own.some(part => part.layer === layer.name && part.separate && part.chains !== undefined)).map(layer => layer.name)
    const swinging = row.layers.filter(layer => boned.includes(layer) || own.some(part => part.layer === layer && part.motion !== 'rigid'))
    if (swinging.length > 0) row.swinging = swinging
    if (boned.length > 0) {
      row.boned = boned
      // Bones swing a part said to be still too (docs/format.md §5.10.2): it is shown as what it does.
      if (row.motion?.motion === 'rigid') row.motion.motion = 'sway'
    }
    row.mixedParts = new Set(own.map(part => `${part.bone}|${part.anchor[0]}|${part.anchor[1]}`)).size > 1
  }
  for (const role of EDITABLE_ROLES) {
    const same = all.filter(row => row.role === role && row.label === undefined)
    if (same.length > 1) same.forEach((row, index) => { row.ordinal = index + 1 })
  }
  return all
}

/** Her arms, a row for each side: hanging, and as they are held up for each gesture. */
export function armRows(playback: Playback): PieceRow[] {
  const GESTURE = /^arm-variant-(hand-)?([a-z]+)-(?:left|right)$/
  return (['L', 'R'] as const).flatMap(side => {
    const found = playback.layers.flatMap((layer, index) => {
      if (layer.side !== side) return []
      if (layer.role === 'handwear') return [{ layer, index, gesture: 'rest', hand: false }]
      const named = layer.role === 'arm-variant' || layer.role === 'arm-variant-hand' ? GESTURE.exec(layer.name) : null
      return named ? [{ layer, index, gesture: named[2], hand: named[1] !== undefined }] : []
    })
    if (found.length === 0) return []
    // Hanging first, then gesture by gesture as they are offered: the arm, then its hand.
    const gestures = [...new Set(['rest', 'wave', 'point', 'chest', 'chin', ...found.map(each => each.gesture)])]
    found.sort((a, b) => gestures.indexOf(a.gesture) - gestures.indexOf(b.gesture) || Number(a.hand) - Number(b.hand) || a.index - b.index)
    return [{
      target: `handwear@${side.toLowerCase()}`,
      role: 'handwear' as const,
      layers: found.map(each => each.layer.name),
      arms: found.map(({ gesture, hand }) => ({ gesture, hand })),
      bones: drawnArms(playback).filter(arm => arm.side === side),
      holdsSkin: true,
      mixedParts: false,
      hangsFrom: [0, 0] as [number, number],
      side,
    }]
  })
}

/** Her hair, front and back: its pictures may be drawn over, and nothing else changed (docs/edit-record.md §4.9). */
export function hairRows(playback: Playback): PieceRow[] {
  return HAIR.flatMap(role => {
    const layers = playback.layers.filter(layer => layer.role === role).map(layer => layer.name)
    return layers.length > 0 ? [{ target: role, role, layers, holdsSkin: true, mixedParts: false, hangsFrom: [0, 0] as [number, number] }] : []
  })
}

export function isHair(row: PieceRow): boolean {
  return (HAIR as readonly string[]).includes(row.role)
}

const NO_SHIFT: Recolor = { hue: 0, saturation: 0, lightness: 0 }

export function isMotion<T>(value: T): value is T & Motion {
  const motion = value as Partial<Motion> | null
  return typeof motion === 'object' && motion !== null && (MOTION_KINDS as readonly string[]).includes(motion.motion ?? '')
    && Array.isArray(motion.anchor) && typeof motion.bone === 'string' && typeof motion.material === 'string'
    && typeof motion.stiffness === 'number' && typeof motion.weight === 'number'
}

function motionOf(part: Motion): Motion {
  const { motion, anchor, bone, material, stiffness, weight } = part
  return { motion, anchor: [anchor[0], anchor[1]], bone, material, stiffness, weight }
}

/** The bone a piece of this role hangs from when it has no moving part yet (§5.10). */
function boneOf(row: PieceRow): string {
  const left = row.side === 'L'
  switch (row.role) {
    case 'headwear': case 'earwear': return 'head'
    case 'bottomwear': return 'hips'
    case 'legwear': return row.side === undefined ? 'hips' : left ? 'thighL' : 'thighR'
    case 'footwear': return row.side === undefined ? 'hips' : left ? 'footL' : 'footR'
    default: return 'chest' // neckwear, topwear, objects: what the player hangs any other bone from
  }
}

/** How springy and heavy each kind starts, close to what the vision model gives such parts. */
const START: Record<MotionKind, { material: string, stiffness: number, weight: number }> = {
  rigid: { material: 'solid', stiffness: 0.9, weight: 0.5 },
  sway: { material: 'cloth', stiffness: 0.5, weight: 0.5 },
  dangle: { material: 'metal', stiffness: 0.6, weight: 0.6 },
  flutter: { material: 'ribbon', stiffness: 0.2, weight: 0.25 },
}

/**
 * The motion a piece gets when one picks `kind` for it, from the motion it has in the draft (`from`)
 * or in the package: its anchor and bone kept, and its springs when the kind stays the same.
 */
export function motionFor(row: PieceRow, kind: MotionKind, from: Motion | undefined = row.motion): Motion {
  const start = START[kind]
  if (from) {
    const same = from.motion === kind
    return { ...from, motion: kind, stiffness: same ? from.stiffness : start.stiffness, weight: same ? from.weight : start.weight }
  }
  return { motion: kind, anchor: row.hangsFrom, bone: boneOf(row), material: start.material, stiffness: start.stiffness, weight: start.weight }
}

export function isShift(recolor: Recolor | undefined): recolor is Recolor {
  return recolor !== undefined && (recolor.hue !== 0 || recolor.saturation !== 0 || recolor.lightness !== 0 || isTint(recolor.tint))
}

function isTint(tint: Tint | undefined): tint is Tint {
  return tint !== undefined && tint.strength > 0
}

/** A colour change as a step and the preview take it: a tint only when it does something. */
function shiftOf({ hue, saturation, lightness, tint }: Recolor): Recolor {
  return { hue, saturation, lightness, ...(isTint(tint) ? { tint: { color: tint.color, strength: tint.strength } } : {}) }
}

/** The pieces the brush makes in `draft`. */
export const splitOff = ({ assigned }: Pick<Draft, 'assigned'>): Assigned[] => (assigned ?? []).filter(({ label }) => label !== undefined)

/** How many areas can be moved into one piece: the edit program has names for no more. */
const MOST_JOINED = 26

/** The layer the edit program makes of each area moved into a piece there is (docs/edit-record.md §4.6): each takes the next name. */
export function joinedLayers(assigned: readonly Assigned[] | undefined): Map<Assigned, string> {
  const layers = new Map<Assigned, string>()
  const into = new Map<string, number>()
  for (const each of assigned ?? []) {
    if (each.label !== undefined) continue
    const before = into.get(each.target) ?? 0
    into.set(each.target, before + 1)
    if (before < MOST_JOINED) layers.set(each, `${each.target}.brush${before === 0 ? '' : `-${String.fromCharCode(97 + before)}`}`)
  }
  return layers
}

/** An area as it is written down. */
const areaKey = ({ target, from, mask, x, y }: Assigned): string => JSON.stringify([target, from, mask, x, y])

/**
 * What tells each area from the others, whatever the layer it was cut out of is called by now: one cut out of what
 * another moved is told by that. `known`: those of areas as they were written before the layers had other names.
 */
export function areaIds(assigned: readonly Assigned[] | undefined, known?: ReadonlyMap<string, string>): Map<Assigned, string> {
  const ids = new Map<Assigned, string>()
  const makers = new Map([...joinedLayers(assigned)].map(([each, layer]) => [layer, each]))
  const met = new Map<string, number>()
  for (const each of assigned ?? []) {
    const maker = makers.get(each.from)
    const id = known?.get(areaKey(each)) ?? areaKey({ ...each, from: (maker && ids.get(maker)) ?? each.from })
    // The same twice.
    const before = met.get(id) ?? 0
    met.set(id, before + 1)
    ids.set(each, before === 0 ? id : `${id} ${before}`)
  }
  return ids
}

/**
 * `rows` with the pieces `assigned` splits off, and no other that was: on a package that has them cut out already
 * (`cutRecord`) they are there, and are only marked; on any other they are told from the steps, so that no change of
 * them is lost for want of a row.
 */
export function withSplit(rows: readonly PieceRow[], assigned: readonly Assigned[] | undefined): readonly PieceRow[] {
  const made = new Map(splitOff({ assigned: assigned as Assigned[] | undefined }).map(each => [each.target, each]))
  if (made.size === 0 && !rows.some(row => row.split)) return rows
  const there = new Set(rows.map(({ target }) => target))
  return [
    // Only what is worn or held, or hair, is split off: no skin is in it.
    ...rows.filter(row => !row.split || made.has(row.target)).map(row => (made.has(row.target) && !row.split ? { ...row, label: made.get(row.target)!.label, holdsSkin: false, split: true as const } : row)),
    ...[...made.values()].filter(({ target }) => !there.has(target)).map(({ target, label, x, y }): PieceRow => ({
      target,
      role: classOf(target),
      label,
      layers: [target],
      holdsSkin: false,
      mixedParts: false,
      hangsFrom: cornerOf({ x, y }),
      side: sideOf(target),
      split: true,
    })),
  ]
}

/** Where a piece split off is taken to hang from until it is cut out: a corner of what was painted. */
const cornerOf = ({ x, y }: Pick<Assigned, 'x' | 'y'>): [number, number] => [Math.round(x), Math.round(y)]

/** `rows` with the layers of what `drafts` move into them. */
const withJoined = (rows: readonly PieceRow[], ...drafts: (readonly Assigned[] | undefined)[]): readonly PieceRow[] => drafts.reduce((rows, assigned) => {
  const joined = [...joinedLayers(assigned)]
  return joined.length === 0 ? rows : rows.map(row => {
    const more = joined.flatMap(([{ target }, layer]) => (target === row.target && !row.layers.includes(layer) ? [layer] : []))
    return more.length > 0 ? { ...row, layers: [...row.layers, ...more] } : row
  })
}, rows)

/** `rows` as they are once all of `assigned` is cut out: with what was moved into a piece as layers of it, too. */
export const withCut = (rows: readonly PieceRow[], assigned: readonly Assigned[] | undefined): readonly PieceRow[] => withJoined(withSplit(rows, assigned), assigned)

/** `rows` with what either of two drafts splits off, under the name the later one has for it. */
export const withBoth = (rows: readonly PieceRow[], was: Draft, now: Draft): readonly PieceRow[] =>
  withJoined(withSplit(rows, [...splitOff(was).filter(({ target }) => !splitOff(now).some(each => each.target === target)), ...splitOff(now)]), was.assigned, now.assigned)

/**
 * Whether what `saved` changed is not to be seen on a package cut as `draft` says: something was split off, or moved
 * into, a piece it changed, that is not so there.
 */
export function cutOtherwise(saved: Draft, draft: Draft, rows: readonly PieceRow[]): boolean {
  const [was, now] = [saved, draft].map(({ assigned }) => new Map([...areaIds(assigned)].map(([each, id]) => [id, each])))
  const otherwise = [...was].filter(([id]) => !now.has(id)).concat([...now].filter(([id]) => !was.has(id)))
  if (otherwise.length === 0) return false
  const all = withBoth(rows, saved, draft)
  return otherwise.some(([, { target, from }]) => [all.find(row => row.target === target), rowOfLayer(all, from)]
    .some(row => row && (saved.changes[row.target] !== undefined || row.layers.some(layer => saved.chains?.[layer] || saved.hair?.[layer]))))
}

/** Whether `row` is drawn as layers of `playback`: one split off is not while that is not cut out there yet, or could not be. */
export const isCutOut = (row: PieceRow, playback: Playback): boolean => !row.split || playback.layers.some(({ name }) => row.layers.includes(name))

/** What `draft` splits off and takes off, as one text: what the pictures of the layers go by before one is drawn over (`groundOf`). */
export const cutKey = ({ assigned, changes }: Draft): string => JSON.stringify([assigned ?? [], Object.entries(changes).flatMap(([target, { removed }]) => (removed ? [target] : [])).sort()])

/** The record of nothing but what the brush moved: what the package that is changed on is made by, so that a piece split off is one like the others. */
export function cutRecord(assigned: readonly Assigned[], sourceMasterAssetId: string): EditRecord {
  return { recordVersion: 1, basis: { sourceMasterAssetId }, steps: assigned.map(each => ({ op: 'assign', ...each })) }
}

/** The draft a stored record is, on these rows: a target's last step of each kind stands. */
export function draftFrom(record: EditRecord | undefined, of: readonly PieceRow[]): Draft {
  const rows = withCut(of, record?.steps.flatMap(step => (step.op === 'assign' ? [step] : [])))
  // Only the pictures of her hair are changed: another step on it fits nothing.
  const targets = new Set(rows.filter(row => !isHair(row)).map(row => row.target))
  const draft: Draft = { changes: {}, unmatched: [] }
  for (const step of record?.steps ?? []) {
    if (step.op === 'add' && (step.above !== undefined) !== (step.below !== undefined)) {
      const place = step.above !== undefined ? { above: step.above } : { below: step.below! }
      const motion = isMotion(step.motion) ? motionOf(step.motion) : null
      draft.added = [...(draft.added ?? []), { target: step.target, label: step.label, image: step.image, width: 0, height: 0, x: step.x, y: step.y, mount: step.mount, place, motion }]
      continue
    }
    if (step.op === 'joint' && JOINTS.includes(step.target)) {
      draft.joints = { ...draft.joints, [step.target]: [step.x, step.y] }
      continue
    }
    const hold = step.op === 'hold' ? reachOf(step) : null
    if (hold) {
      draft.reaches = { ...draft.reaches, [hold.key]: hold.reach }
      continue
    }
    if (isBoundStep(step)) {
      if (!takeBound(draft, step, rows)) draft.unmatched.push(step)
      continue
    }
    if (step.op === 'assign') {
      const { op: _, ...assigned } = step
      draft.assigned = [...(draft.assigned ?? []), assigned]
      continue
    }
    // A sleeve is found anew when a record is made; only one of what is not here stays as it was.
    if (step.op === 'region' && targets.has(step.target) && rowOfLayer(rows, step.layer)?.arms) continue
    const drawn = step.op === 'replace' ? rowOfLayer(rows, step.target) : undefined
    if (step.op === 'replace' && drawn) {
      const change = (draft.changes[drawn.target] ??= {})
      change.redrawn = { ...change.redrawn, [step.target]: { of: step.of, image: step.image } }
      continue
    }
    const added = step.op === 'recolor' ? draft.added?.findIndex(({ target }) => target === step.target) ?? -1 : -1
    if (step.op === 'recolor' && added >= 0) {
      draft.added = draft.added!.with(added, { ...draft.added![added], recolor: shiftOf(step) })
      continue
    }
    if (step.op === 'add' || step.op === 'joint' || step.op === 'hold' || step.op === 'region' || step.op === 'replace' || !targets.has(step.target)) {
      draft.unmatched.push(step)
      continue
    }
    const change = (draft.changes[step.target] ??= {})
    if (step.op === 'motion') change.motion = isMotion(step.motion) ? motionOf(step.motion) : null
    else if (step.op === 'remove') change.removed = true
    else if (step.op === 'rename') change.name = step.label
    else if (step.op === 'recolor') change.recolor = shiftOf(step)
    else if (step.above !== undefined) change.order = { above: step.above }
    else if (step.below !== undefined) change.order = { below: step.below }
    // Of a kind this does not know yet: kept as it is.
    else draft.unmatched.push(step)
  }
  takeBoneless(draft, rows)
  return draft
}

/**
 * The whole record a draft is: pieces added and split off, then places, how pieces move and their
 * names, then what is taken off (so a place or motion given against a piece taken off still finds
 * it), then the layers drawn over (§4.9: what painted in a hole must not be there before the step
 * that makes the hole, nor after a colour), then colours, then her joints and how she moves, then the
 * steps kept from the loaded record that name nothing here. A target has at most one step of each kind (§4.2).
 */
export function recordFrom(draft: Draft, of: readonly PieceRow[], sourceMasterAssetId: string): EditRecord {
  const rows = withCut(of, draft.assigned)
  const redrawn: Step[] = []
  const recolors: Step[] = []
  const renames: Step[] = []
  const orders: Step[] = []
  const motions: Step[] = []
  const removed: PieceRow[] = []
  for (const row of rows) {
    const { target, layers } = row
    const change = draft.changes[target]
    if (!change) continue
    if (change.removed) {
      removed.push(row)
      continue
    }
    for (const layer of layers) if (change.redrawn?.[layer]) redrawn.push({ op: 'replace', target: layer, ...change.redrawn[layer] })
    if (change.name?.trim() && !row.split) renames.push({ op: 'rename', target, label: change.name.trim() })
    if (isShift(change.recolor)) recolors.push({ op: 'recolor', target, ...shiftOf(change.recolor) })
    if (change.order) orders.push({ op: 'order', target, ...change.order })
    if (change.motion !== undefined) motions.push({ op: 'motion', target, motion: hung(change.motion, row, draft) })
  }
  const removes: Step[] = insideFirst(removed).map(({ target }) => ({ op: 'remove', target }))
  for (const { target, recolor } of draft.added ?? []) if (isShift(recolor)) recolors.push({ op: 'recolor', target, ...shiftOf(recolor) })
  const adds: Step[] = (draft.added ?? []).map(added => ({
    op: 'add', target: added.target, label: added.label.trim() || added.target.slice(added.target.indexOf(':') + 1), image: added.image, x: added.x, y: added.y,
    mount: added.mount, ...added.place, ...(added.motion ? { motion: added.motion } : {}),
  }))
  // Pixels moved after the pieces added (one may be moved into a piece added), before any change
  // made to what they join.
  // One split off is renamed where it is made: only from version 9 is there a table to rename it in.
  const assigns: Step[] = (draft.assigned ?? []).map(assigned => ({ op: 'assign', ...assigned, ...(assigned.label === undefined ? {} : { label: draft.changes[assigned.target]?.name?.trim() || assigned.label }) }))
  const joints: Step[] = Object.entries(draft.joints ?? {}).map(([target, [x, y]]) => ({ op: 'joint', target, x, y }))
  const reaches: Step[] = Object.entries(draft.reaches ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, reach]) => ({ op: 'hold', ...holdOf(key, reach) }))
  return { recordVersion: 1, basis: { sourceMasterAssetId }, steps: [...adds, ...assigns, ...orders, ...motions, ...renames, ...removes, ...redrawn, ...recolors, ...joints, ...reaches, ...withKept(boundSteps(draft, rows), keptOf(draft, rows))] }
}

/** `motion` of `row`, from where it hangs: given before it was cut out, it was only known roughly where. */
function hung(motion: Motion | null, row: PieceRow, { assigned }: Draft): Motion | null {
  const area = row.split && motion ? assigned?.find(({ target, label }) => target === row.target && label !== undefined) : undefined
  return area && motion && String(motion.anchor) === String(cornerOf(area)) ? { ...motion, anchor: row.hangsFrom } : motion
}

/** `rows` in their order, but each after those drawn only inside of it: it cannot be taken off while they are there (`holds-others`). */
function insideFirst(rows: readonly PieceRow[]): PieceRow[] {
  const ordered = new Set<PieceRow>()
  const met = new Set<PieceRow>()
  const put = (row: PieceRow) => {
    if (met.has(row)) return
    met.add(row)
    for (const other of rows) if (other.inside?.some(layer => row.layers.includes(layer))) put(other)
    ordered.add(row)
  }
  rows.forEach(put)
  return [...ordered]
}

/** `record` with the sleeves of what it recolours marked: after the pictures drawn over, before the colours (§4.11). */
export function withRegions(record: EditRecord, regions: readonly Region[]): EditRecord {
  const first = record.steps.findIndex(step => step.op === 'recolor')
  return first < 0 ? record : { ...record, steps: [...record.steps.slice(0, first), ...regions, ...record.steps.slice(first)] }
}

/** The steps a layer drawn over comes after: what the package they make has in the layer is what is drawn on (§4.9). */
export function groundOf(draft: Draft, rows: readonly PieceRow[], sourceMasterAssetId: string): EditRecord {
  const record = recordFrom({ ...draft, joints: undefined, reaches: undefined, chains: undefined, hair: undefined, anchors: undefined, arms: undefined, turns: undefined, unmatched: [] }, rows, sourceMasterAssetId)
  return { ...record, steps: record.steps.filter(step => step.op !== 'replace' && step.op !== 'recolor') }
}

/**
 * What becomes of the colour a piece is changed to, when one of its layers is drawn from words. It `folds` into the
 * pictures when it is on the piece's own layers alone. It `stays` a change of its own, put on what is drawn, when it is
 * on others' too (its sleeves, in the arms) or when another piece's is on these: `sleeves` are those of the draft, null
 * when they could not be looked for.
 */
export function tintOf(row: PieceRow, changes: Readonly<Record<string, Change>>, playback: Playback, sleeves: readonly { target: string, layer: string }[] | null): 'none' | 'folds' | 'stays' {
  const own = isShift(changes[row.target]?.recolor)
  const others = Object.entries(changes).some(([target, change]) => target !== row.target && isShift(change.recolor))
  if (sleeves === null) return own || (others && row.arms) ? 'stays' : 'none'
  if (sleeves.some(({ target, layer }) => target !== row.target && isShift(changes[target]?.recolor) && row.layers.includes(layer))) return 'stays'
  if (!own) return 'none'
  const elsewhere = playback.layers.some(({ name, pieceRegions }) => !row.layers.includes(name) && pieceRegions?.some(({ piece }) => piece === row.target))
  return elsewhere || sleeves.some(({ target }) => target === row.target) ? 'stays' : 'folds'
}

/** What the player draws for a draft before it is saved (`Anime25DStage.previewEdits`). */
export function previewFrom(draft: Draft, rows: readonly PieceRow[], selected: string | null, sleeves: readonly Sleeve[] = []) {
  const hidden: string[] = []
  const recolor: ({ layers: string[], piece: string, marks?: Sleeve[] } & Recolor)[] = []
  for (const row of rows) {
    const change = draft.changes[row.target]
    if (change?.removed) hidden.push(...row.layers)
    else if (isShift(change?.recolor)) {
      const marks = sleeves.filter(sleeve => sleeve.target === row.target)
      recolor.push({ layers: row.layers, piece: row.target, ...shiftOf(change.recolor), ...(marks.length > 0 ? { marks } : {}) })
    }
  }
  for (const { target, recolor: shift } of draft.added ?? []) if (isShift(shift)) recolor.push({ layers: [target], piece: target, ...shiftOf(shift) })
  const chosen = rows.find(row => row.target === selected)
  return { hidden, recolor, selected: chosen?.layers ?? [], chains: chainsOf(draft, rows) }
}

/** The layers `row` is shown by: an arm as it hangs, not all it is ever held as at once. */
export function shownLayers(row: PieceRow): string[] {
  return row.arms ? row.layers.slice(0, 1) : row.layers
}

/** The row a package layer is drawn for. */
export function rowOfLayer(rows: readonly PieceRow[], layer: string): PieceRow | undefined {
  const own = rows.filter(row => row.layers.includes(layer))
  // On an old package a class may take in what was split off, too.
  return own.find(row => row.split) ?? own[0]
}

/** `rows` under the names the draft gives them; a row not renamed is the same object. */
export function named(rows: readonly PieceRow[], changes: Draft['changes']): PieceRow[] {
  return rows.map(row => {
    const name = changes[row.target]?.name?.trim()
    return name ? { ...row, label: name, ownLabel: row.label } : row
  })
}

export function withChange(draft: Draft, target: string, change: Change | undefined): Draft {
  const changes = { ...draft.changes }
  if (change === undefined || (!change.removed && !isShift(change.recolor) && !change.order && change.motion === undefined && change.name === undefined && Object.keys(change.redrawn ?? {}).length === 0)) delete changes[target]
  else {
    const { boneless, ...said } = change
    changes[target] = isStill(change) && (boneless || change.motion !== draft.changes[target]?.motion) ? { ...said, boneless: true } : said
  }
  return { ...draft, changes }
}

/** `change` with `layer` drawn over, or as the package has it. */
export function withLayer(change: Change | undefined, layer: string, drawn: Redrawn | undefined): Change {
  const { [layer]: _, ...others } = change?.redrawn ?? {}
  const redrawn = drawn ? { ...others, [layer]: drawn } : others
  return { ...change, redrawn: Object.keys(redrawn).length > 0 ? redrawn : undefined }
}

/** An added piece as a row, for the motion it may be given (`motionFor`). */
export function addedRow(added: Added): PieceRow {
  return {
    target: added.target,
    role: classOf(added.target),
    label: added.label,
    layers: [added.target],
    holdsSkin: false,
    motion: added.motion ?? undefined,
    mixedParts: false,
    hangsFrom: [Math.round(added.x + added.width / 2), Math.round(added.y)],
    side: sideOf(added.target),
  }
}

/** Whether pixels can join `row`: by its id or a coarse class (docs/edit-record.md §4.6), not a layer of a package split the old way. */
export const joinable = (row: PieceRow): boolean => !row.holdsSkin && (row.target.includes(':') || row.target === row.role)

/**
 * What the brush may make on `playback`: any of them, but on a package without pieces none whose name is that of what
 * she has of it as a whole, as a step on that would be on what was split off too (docs/edit-record.md §2).
 */
export function splitKinds(playback: Playback): readonly AddedClass[] {
  if ((playback.version ?? 0) >= PIECES_VERSION) return ADDED_CLASSES
  const free = ADDED_CLASSES.filter(kind => !playback.layers.some(({ name, role }) => role === kind && name.split('.')[0] === kind))
  return free.length > 0 ? free : ['objects']
}

/** The mounts a piece of `kind` may be worn on (§4.5), among those the package has layers for. */
export function mountsFor(kind: AddedClass, playback: Playback): string[] {
  const onHead = kind === 'headwear' || kind === 'earwear'
  return BODY_MOUNTS.filter(mount => (kind === 'objects' || mount.head === onHead)
    && playback.layers.some(layer => mount.roles.includes(layer.role ?? '') && (mount.side === undefined || !layer.side || layer.side === mount.side)))
    .map(mount => mount.name)
}

/**
 * What a piece worn on `mount` is stacked over at first: the topmost of the mount's layers, named
 * as a step names it (docs/edit-record.md §2) — its piece, or when it has none its role, which names
 * every layer of that role not split into pieces (so over all the front hair, not one lock of it);
 * or the piece it is worn on.
 */
export function mountTarget(mount: string, playback: Playback): string | undefined {
  const body = BODY_MOUNTS.find(each => each.name === mount)
  if (!body) return mount
  for (const role of body.roles) {
    let top: { layer: PlaybackLayer, z: number } | undefined
    playback.layers.forEach((layer, index) => {
      if (layer.role !== role || (body.side !== undefined && layer.side && layer.side !== body.side)) return
      const z = layer.z ?? index
      if (!top || z >= top.z) top = { layer, z }
    })
    if (top) return ((playback.version ?? 0) >= PIECES_VERSION && top.layer.piece) || role
  }
  return undefined
}

/** Parts of the body a piece may be placed in front of or behind, besides the other pieces. */
const BODY_REFERENCES = ['front-hair', 'back-hair', 'face', 'neck']

/**
 * The body parts `playback` has, as an `order` step names them (docs/edit-record.md §2): by the
 * layer's name or its role, as the import cuts the front hair into locks (`front-hair-1`, …) of one role.
 */
export function bodyReferences(playback: Playback): string[] {
  return BODY_REFERENCES.filter(name => playback.layers.some(layer => layer.name === name || layer.role === name))
}

/** Where a piece of `kind` is worn unless one says otherwise. */
export function defaultMount(kind: AddedClass, playback: Playback): string | undefined {
  const fits = mountsFor(kind, playback)
  const wanted = { headwear: 'front-hair', earwear: 'ears@l', neckwear: 'neck', objects: 'torso' }[kind]
  return fits.includes(wanted) ? wanted : fits[0]
}

/** Last parts of a slug the player takes for a side or a lining (pieces contract §1). */
const STRIPPED = ['l', 'r', 'left', 'right', 'top', 'bottom', 'lining', 'copy']

/** Coordinates a record keeps (docs/format.md §2.4). */
export const MAX_COORDINATE = 16384

/** `added` moved by (`dx`, `dy`), its motion's anchor with it (§4.8), kept within the coordinates a record takes. */
export function moved(added: Added, dx: number, dy: number): Added {
  const clamp = (value: number) => Math.max(-MAX_COORDINATE, Math.min(MAX_COORDINATE, Math.round(value)))
  const x = clamp(added.x + dx)
  const y = clamp(added.y + dy)
  const motion = added.motion && { ...added.motion, anchor: [added.motion.anchor[0] + x - added.x, added.motion.anchor[1] + y - added.y] as [number, number] }
  return { ...added, x, y, motion }
}

/** A new piece id of `kind` no layer, piece or added piece has (pieces contract: `class:slug[@l|@r]`). */
export function newPieceId(kind: AddedClass, mount: string, playback: Playback, added: readonly { target: string }[] = [], stem = 'added'): string {
  const side = mount.endsWith('@l') ? '@l' : mount.endsWith('@r') ? '@r' : ''
  const taken = new Set([
    ...playback.layers.map(layer => layer.name),
    ...playback.layers.map(layer => layer.piece ?? ''),
    ...(playback.pieces?.pieces ?? []).map(piece => piece.id),
    ...added.map(piece => piece.target),
  ])
  for (let n = 0; ; n += 1) {
    // a, b, … z, aa, ab, …: the slug's last part must be none the player strips (pieces contract §1).
    let letters = ''
    for (let k = n; ; k = Math.floor(k / 26) - 1) {
      letters = String.fromCharCode(97 + (k % 26)) + letters
      if (k < 26) break
    }
    if (STRIPPED.includes(letters)) continue
    const id = `${kind}:${stem}-${letters}${side}`
    if (!taken.has(id)) return id
  }
}

/** The side a piece id says. */
const sideOf = (target: string): 'L' | 'R' | undefined => (target.endsWith('@l') ? 'L' : target.endsWith('@r') ? 'R' : undefined)

/** The class of a piece id (its part before `:`). */
export function classOf(target: string): AddedClass {
  const kind = target.split(':')[0]
  return (ADDED_CLASSES as readonly string[]).includes(kind) ? kind as AddedClass : 'objects'
}

/** `draft` with the sizes of the added pictures `known` has: one read from a record has none until its picture is shown. */
export function sizedAs(draft: Draft, known: Draft): Draft {
  if (!draft.added) return draft
  const sizes = new Map(known.added?.map(({ image, width, height }) => [image, { width, height }]))
  return { ...draft, added: draft.added.map(piece => (piece.width > 0 ? piece : { ...piece, ...sizes.get(piece.image) })) }
}

/**
 * `after` with the bones of its new pieces where the pieces are: with a piece as it was moved, sized, turned or
 * mirrored since `before`, under its name when that changed, and gone with it, as its name is given to the next one.
 * Bones that are others than before were put so: they stay. So what was carried is not carried twice.
 */
export function carried(before: Draft, made: Draft): Draft {
  const after = withoutUnsplit(before, made)
  if (!after.chains) return after
  const [was, now] = [before.added ?? [], after.added ?? []]
  const chains = { ...after.chains }
  for (const [index, piece] of was.entries()) {
    const own = chains[piece.target]
    // One renamed stays at its place in the list.
    const next = now.find(({ target }) => target === piece.target) ?? (now.length === was.length && now[index].image === piece.image ? now[index] : undefined)
    if (!own || next === piece || own !== before.chains?.[piece.target]) continue
    delete chains[piece.target]
    if (!next) continue
    const goes = goesWith(piece, next)
    chains[next.target] = own.map(joints => joints.map(goes))
  }
  return { ...after, chains: Object.keys(chains).length > 0 ? chains : undefined }
}

/**
 * `after` without what went with the areas put back since `before`: a piece split off takes along what was changed of
 * it, its bones, its place in front of or behind another, and what was cut out of it or moved into it in turn. The
 * layers of the areas left take the names of those before them (`joinedLayers`): what is of them goes by the new ones.
 * What `before` did not have as it is, is not of it (all of `after` may be what was saved), and stays as it is.
 */
function withoutUnsplit(before: Draft, after: Draft): Draft {
  if (before.assigned === after.assigned || !before.assigned) return after
  const idsWere = areaIds(before.assigned)
  // One as it was written in `before` is that one, though the layers may be called otherwise among those left.
  const ids = areaIds(after.assigned, new Map([...idsWere].reverse().map(([each, id]) => [areaKey(each), id])))
  const layersWere = joinedLayers(before.assigned)
  const makerWas = new Map([...layersWere].map(([each, layer]) => [layer, idsWere.get(each)!]))
  /** The area that moved in what another was cut out of, by the other's. */
  const makers = new Map([...idsWere].flatMap(([each, id]) => (makerWas.has(each.from) ? [[id, makerWas.get(each.from)!] as const] : [])))
  const still = new Set(splitOff(after).map(({ target }) => target))
  const gone = new Set(splitOff(before).flatMap(({ target }) => (still.has(target) ? [] : [target])))
  let left = after.assigned ?? []
  for (;;) {
    const there = new Set(left.map(each => ids.get(each)!))
    const next = left.filter(each => {
      if (gone.has(each.from) || (each.label === undefined && gone.has(each.target))) return false
      const maker = makers.get(ids.get(each)!)
      return maker === undefined || there.has(maker)
    })
    if (next.length === left.length) break
    for (const each of left) if (each.label !== undefined && !next.includes(each)) gone.add(each.target)
    left = next
  }
  const layersAre = new Map([...joinedLayers(left)].map(([each, layer]) => [ids.get(each)!, layer]))
  /** The name each layer there was has now; null for one that went. */
  const names = new Map([...layersWere].flatMap(([each, layer]) => {
    const now = layersAre.get(idsWere.get(each)!) ?? null
    return now === layer ? [] : [[layer, now] as const]
  }))
  if (gone.size === 0 && names.size === 0 && left.length === (after.assigned?.length ?? 0)) return after
  /** `all`, by layer, under the names of now, but for what is not as `was`, what `before` had: that has them already. */
  const renamed = <T>(all: Record<string, T>, was: Record<string, T> | undefined): Record<string, T> => {
    const isIts = (layer: string) => names.has(layer) && all[layer] === was?.[layer]
    const moved = Object.entries(all).flatMap(([layer, value]) => (isIts(layer) && names.get(layer) ? [[names.get(layer)!, value] as const] : []))
    return Object.fromEntries([...Object.entries(all).filter(([layer]) => !isIts(layer)), ...moved])
  }
  const some = <T>(all: Record<string, T>) => (Object.keys(all).length > 0 ? all : undefined)
  const assigned = left.map(each => {
    const from = layersAre.get(makers.get(ids.get(each)!) ?? '') ?? each.from
    return from === each.from ? each : { ...each, from }
  })
  let next: Draft = {
    ...after,
    assigned: assigned.length > 0 ? assigned : undefined,
    changes: Object.fromEntries(Object.entries(after.changes).filter(([target]) => !gone.has(target))),
    chains: some(Object.fromEntries(Object.entries(renamed(after.chains ?? {}, before.chains)).filter(([layer]) => !gone.has(layer)))),
  }
  for (const [target, change] of Object.entries(next.changes)) {
    const order = change.order && gone.has(Object.values(change.order)[0]) ? undefined : change.order
    const redrawn = change.redrawn && some(renamed(change.redrawn, before.changes[target]?.redrawn))
    if (order !== change.order || canonical(redrawn) !== canonical(change.redrawn)) next = withChange(next, target, { ...change, order, redrawn })
  }
  return next
}

/** The name piece `target` of `was` has among `now`, when another kind or side has given it a new one; else null. */
export function renamedTo(was: readonly Added[] = [], now: readonly Added[] = [], target: string): string | null {
  const piece = was.find(each => each.target === target)
  if (!piece || now.some(each => each.target === target)) return null
  return now.find(each => each.image === piece.image && !was.some(({ target }) => target === each.target))?.target ?? null
}

/** Whether two drafts make the same record: what the save button asks. */
export function sameDraft(a: Draft, b: Draft, rows: readonly PieceRow[]): boolean {
  return canonical(recordFrom(a, rows, '').steps) === canonical(recordFrom(b, rows, '').steps)
}

/** JSON with every object's keys sorted: steps read back from a package come key-sorted. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, inner) => inner && typeof inner === 'object' && !Array.isArray(inner)
    ? Object.fromEntries(Object.entries(inner).sort(([x], [y]) => (x < y ? -1 : 1)))
    : inner)
}

export { NO_SHIFT }
