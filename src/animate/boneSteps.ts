// What an AI may change of how a figure is bound, as data: her skeleton and the points she moves about, the bones her
// pieces and her hair swing by, those of her raised arms and where they are held, and how the parts of her head turn.
// The same changes the bones' tools make (../App.tsx), within the same bounds. The names are the edit record's.

import type { Anchor } from '../anchors.ts'
import type { ArmPoint } from '../armBind.ts'
import type { Chain } from '../chains.ts'
import type { Draft, PieceRow, Playback } from '../edits.ts'
import type { Hand, Reach } from '../reach.ts'
import type { Point } from '../skeleton.ts'
import type { Turned, Way } from '../turnBind.ts'
import type { FigureStep } from './figureSteps.ts'
import { takesChains } from '../../player/src/clothes/givenChains.ts'
import { anchorAt, anchorsOf, FACE_POINTS, HEIGHTS, SPINE } from '../anchors.ts'
import { ARM_POINTS, drawnArms, movedArm, withArm, withArms, withoutArm } from '../armBind.ts'
import { isStill } from '../boundSteps.ts'
import { MOST_CHAINS, MOST_JOINTS, whyNone } from '../chains.ts'
import { addedRow, JOINTS, motionFor, withChange } from '../edits.ts'
import { HAIR, hairOf, MOST_STRANDS, strandsOf } from '../hair.ts'
import { canvasOf } from '../newPiece.ts'
import { bendOf, bentBy, FARTHEST, handsOf, reachKey, withReach } from '../reach.ts'
import { bodyOf, hasAnchors, restOfSkeleton, skeletonOf } from '../skeleton.ts'
import { AS_FITTED, stretched, turnedBox, turnKey, turnsOf } from '../turnBind.ts'
import { Refused } from './commands.ts'

/** How far a part may be moved at a full turn, canvas pixels, and how much wider or narrower made: as the sliders go. */
const turnMost = (playback: Playback) => Math.round(canvasOf(playback).width / 10)
const [LEAST_TURNED, MOST_TURNED] = [0.5, 1.5]

const POINTS: readonly string[] = [...SPINE, ...FACE_POINTS]
export const isPoint = (name: string): name is Anchor => POINTS.includes(name)

/** `all` without what is undefined; none when nothing is left. */
function some<T>(all: Readonly<Record<string, T | undefined>>): Record<string, T> | undefined {
  const left = Object.entries(all).filter((each): each is [string, T] => each[1] !== undefined)
  return left.length > 0 ? Object.fromEntries(left) : undefined
}

function numbered(step: FigureStep, names: readonly ('x' | 'y')[], at: number, playback: Playback): number[] {
  const { width, height } = canvasOf(playback)
  return names.map(name => {
    const value = step[name]
    if (value === undefined) throw new Refused(at, `${step.do} needs ${names.join(' and ')}`)
    onCanvas(value, name === 'x' ? width : height, name, at)
    return value
  })
}

/** A bone may end a little out of the picture, as an arm that hangs does. */
function onCanvas(value: number, whole: number, name: string, at: number) {
  if (!Number.isFinite(value) || value < -whole / 2 || value > whole * 1.5) throw new Refused(at, `${name} ${value} is far off her canvas, which goes to ${whole}`)
}

/** A joint of the skeleton found on her portrait, or a point she moves about, put at x and y. */
export function jointPut(draft: Draft, step: FigureStep, at: number, playback: Playback): Draft {
  const name = step.joint
  if (!hasAnchors(playback)) throw new Refused(at, 'her package does not say where her body is: she has no joints to put')
  if (name === 'missing') {
    if (step.x !== undefined || step.y !== undefined) throw new Refused(at, 'joint missing puts each where it should be, and takes no x or y')
    const has = { ...skeletonOf(playback), ...draft.joints }
    const put = restOfSkeleton(has, bodyOf(playback, canvasOf(playback)))
    if (Object.keys(put).length === 0) throw new Refused(at, 'none of her joints that show is missing, or there is nothing to put them by')
    return { ...draft, joints: { ...draft.joints, ...put } }
  }
  if (name !== undefined && isPoint(name)) {
    const now = anchorsOf(playback, draft.anchors)
    if (!now[name]) throw new Refused(at, `she has no point ${name}; get_figure with bones lists hers`)
    const height = HEIGHTS.includes(name)
    if (height && step.x !== undefined) throw new Refused(at, `${name} is a height: it takes y alone`)
    const [y, x = now[name]![0]] = numbered(step, height ? ['y'] : ['y', 'x'], at, playback)
    return { ...draft, anchors: { ...draft.anchors, [name]: anchorAt(playback, now, name, [x, y]) } }
  }
  if (name === undefined || !JOINTS.includes(name)) throw new Refused(at, `joint must be missing, or one of ${[...JOINTS, ...POINTS].join(', ')}`)
  const [x, y] = numbered(step, ['x', 'y'], at, playback)
  return { ...draft, joints: { ...draft.joints, [name]: [x, y] } }
}

/** What swings by chains: the layers of a piece that take them, or a piece added or split off, which is one. */
export function bonedLayers(draft: Draft, rows: readonly PieceRow[], playback: Playback, piece: string): string[] {
  const row = rows.find(({ target }) => target === piece)
  if (!row) return [...draft.added ?? [], ...splitOff(draft)].some(({ target }) => target === piece) ? [piece] : []
  return playback.layers.filter(layer => row.layers.includes(layer.name) && takesChains(layer as never)).map(({ name }) => name)
}

/** The pieces the brush made that are not saved yet. */
export const splitOff = ({ assigned }: Draft) => (assigned ?? []).filter(({ label }) => label !== undefined)

/** The bones a piece swings by, put as `chains`: also one that was made still. */
export function bonesPut(draft: Draft, rows: readonly PieceRow[], step: FigureStep, at: number, playback: Playback): Draft {
  const { piece, layer, chains } = step
  if (piece === undefined) throw new Refused(at, 'piece is needed for bones')
  const row = rows.find(({ target }) => target === piece)
  const layers = bonedLayers(draft, rows, playback, piece)
  const why = row && !row.arms ? whyNone(playback, row, layers.length > 0) : layers.length > 0 ? null : 'cannot'
  if (why === 'shared') throw new Refused(at, `what moves in ${piece} is drawn in one with other things: split it off first`)
  if (layers.length === 0 || row?.holdsSkin) throw new Refused(at, `${piece} swings by no bones: only what is worn or held, or split off a garment, does; of her hair, strands`)
  if (layer !== undefined && !layers.includes(layer)) throw new Refused(at, `layer must be one of ${layers.join(', ')}`)
  if (layer === undefined && layers.length > 1) throw new Refused(at, `${piece} has several layers: say which of ${layers.join(', ')}`)
  if (!chains || chains.length < 1 || chains.length > MOST_CHAINS) throw new Refused(at, `chains must be 1 to ${MOST_CHAINS}`)
  const { width, height } = canvasOf(playback)
  for (const chain of chains) {
    if (chain.length < 2 || chain.length > MOST_JOINTS) throw new Refused(at, `a chain has 2 to ${MOST_JOINTS} joints`)
    for (const joint of chain) {
      if (joint.length !== 2) throw new Refused(at, 'a joint is [x, y]')
      onCanvas(joint[0], width, 'x', at)
      onCanvas(joint[1], height, 'y', at)
    }
  }
  const still = draft.changes[piece]
  const free = still && isStill(still) ? withChange(draft, piece, { ...still, motion: undefined }) : draft
  const added = draft.added?.map(each => (each.target === piece && isStill(each) ? { ...each, motion: motionFor(addedRow(each), 'flutter'), boneless: undefined } : each))
  return { ...free, ...(added ? { added } : {}), chains: { ...draft.chains, [layer ?? layers[0]]: chains.map(chain => chain.map(([x, y]): Point => [x, y])) as Chain[] } }
}

/** The strands a layer of her hair swings by. */
export function strandsPut(draft: Draft, step: FigureStep, at: number, playback: Playback): Draft {
  const own = hairLayers(playback)
  if (step.layer === undefined || !own.includes(step.layer)) throw new Refused(at, own.length > 0 ? `layer must be one of ${own.join(', ')}` : 'her hair has no strands')
  if (!step.strands || step.strands.length < 1 || step.strands.length > MOST_STRANDS) throw new Refused(at, `strands must be 1 to ${MOST_STRANDS}`)
  const { width, height } = canvasOf(playback)
  const strands = step.strands.map(({ x, root, tip }) => ({ x, rootY: root, tipY: tip })).sort((a, b) => a.x - b.x)
  for (const [index, { x, rootY, tipY }] of strands.entries()) {
    onCanvas(x, width, 'x', at)
    onCanvas(rootY, height, 'root', at)
    onCanvas(tipY, height, 'tip', at)
    if (tipY - rootY < 2) throw new Refused(at, 'a strand’s tip is below its root by 2 pixels at least')
    if (index > 0 && x - strands[index - 1].x < 2) throw new Refused(at, 'strands are 2 pixels apart at least')
  }
  return { ...draft, hair: { ...draft.hair, [step.layer]: strands } }
}

export const hairLayers = (playback: Playback): string[] => HAIR.flatMap(role => hairOf(playback, role).map(({ layer }) => layer))

function armOf(step: FigureStep, playback: Playback, draft: Draft, at: number) {
  const all = drawnArms(playback, draft.arms)
  const own = all.find(({ gesture, side }) => gesture === step.gesture && side === step.side)
  if (!own) throw new Refused(at, all.length > 0 ? `give gesture and side, one of ${all.map(({ gesture, side }) => `${gesture} ${side}`).join(', ')}` : 'no arm of hers is drawn raised with bones')
  return own
}

/** A joint of an arm as a gesture draws it raised. */
export function armPut(draft: Draft, step: FigureStep, at: number, playback: Playback): Draft {
  const own = armOf(step, playback, draft, at)
  if (!(ARM_POINTS as readonly (string | undefined)[]).includes(step.joint)) throw new Refused(at, `joint must be one of ${ARM_POINTS.join(', ')}`)
  const [x, y] = numbered(step, ['x', 'y'], at, playback)
  const arms = withArm(playback, draft.arms ?? {}, { ...own, arm: movedArm(own, step.joint as ArmPoint, [x, y]) })
  // One the model cannot be made for is left as it was: a save would skip it.
  const made = drawnArms(withArms(playback, arms)).find(({ layer }) => layer === own.layer)!.arm[step.joint as ArmPoint]
  if (Math.hypot(made[0] - x, made[1] - y) > 0.01) throw new Refused(at, `the ${step.joint} cannot be there: a bone would have no length, or lie too far off`)
  return { ...draft, arms }
}

/** Where a gesture holds her hand, off where it was drawn. */
export function holdPut(draft: Draft, step: FigureStep, at: number, playback: Playback): Draft {
  const { gesture, side, out, up, forward, elbow } = step
  if ([out, up, forward, elbow].every(value => value === undefined)) throw new Refused(at, 'hold needs out, up, forward or elbow')
  const all = (['wave', 'point', 'chest', 'chin'] as const).flatMap(gesture => handsOf(playback, { gesture, hand: 'both' }))
  const hand = all.find(each => each.gesture === gesture && each.side === side)
  if (!hand) throw new Refused(at, all.length > 0 ? `give gesture and side, one of ${all.map(({ gesture, side }) => `${gesture} ${side}`).join(', ')}` : 'no hand of hers is drawn raised so that it can be moved')
  const was: Partial<Reach> = draft.reaches?.[hand.key] ?? {}
  const to = { out: out ?? was.out ?? 0, up: up ?? was.up ?? 0 }
  if (Math.hypot(to.out, to.up) > FARTHEST + 1e-9) throw new Refused(at, `out and up together go ${FARTHEST} arm lengths at most`)
  return { ...draft, reaches: withReach(draft.reaches, hand.key, { ...to, ...bentBy(hand, { elbow, forward }) }) }
}

/** How a part of her head lies at a full turn, off how it was fitted. */
export function turnPut(draft: Draft, step: FigureStep, at: number, playback: Playback): Draft {
  const parts = turnsOf(playback)
  const part = parts.find(({ family }) => family === step.part)
  if (!part) throw new Refused(at, parts.length > 0 ? `part must be one of ${parts.map(({ family }) => family).join(', ')}` : 'her head turns by no keys')
  if (!part.ways.includes(step.way as Way)) throw new Refused(at, `way must be one of ${part.ways.join(', ')}`)
  if ([step.x, step.y, step.wide, step.high].every(value => value === undefined)) throw new Refused(at, 'turn needs x, y, wide or high')
  const way = step.way as Way
  const key = turnKey(part.family, way)
  const was = draft.turns?.[key] ?? AS_FITTED
  const most = turnMost(playback)
  for (const name of ['wide', 'high'] as const) if (step[name] !== undefined && !(step[name]! >= LEAST_TURNED && step[name]! <= MOST_TURNED)) throw new Refused(at, `${name} must be ${LEAST_TURNED} to ${MOST_TURNED}`)
  let now: Turned = was
  if (step.wide !== undefined || step.high !== undefined) {
    // About the middle of what is drawn, as it is stretched beside the figure.
    const box = turnedBox(playback, part.family, way, was)
    const size = { wide: step.wide ?? was.wide, high: step.high ?? was.high }
    now = { ...was, ...(box ? stretched(playback, part.family, way, was, box, size) : size) }
  }
  now = { ...now, ...(step.x === undefined ? {} : { x: step.x }), ...(step.y === undefined ? {} : { y: step.y }) }
  if (Math.abs(now.x) > most || Math.abs(now.y) > most) throw new Refused(at, `x and y must be −${most} to ${most}`)
  return { ...draft, turns: some({ ...draft.turns, [key]: now.x === 0 && now.y === 0 && now.wide === 1 && now.high === 1 ? undefined : now }) }
}

/** Which one a `reset` of each may say. */
const RESETS: Record<NonNullable<FigureStep['what']>, readonly string[]> = { colour: ['piece'], name: ['piece'], order: ['piece'], motion: ['piece'], split: ['piece', 'index'], unmatched: [], all: ['piece'], picture: ['piece', 'layer'], bones: ['piece', 'layer'], strands: ['layer'], joints: ['joint'], arms: ['gesture', 'side'], hold: ['gesture', 'side'], turns: ['part', 'way'] }

/** What a `reset` puts back of how she is bound; null for one that is of a piece. */
export function boundReset(draft: Draft, rows: readonly PieceRow[], step: FigureStep, at: number, playback: Playback): Draft | null {
  const { what = 'all', piece, joint, gesture, side, part, way, layer, index } = step
  const other = Object.entries({ piece, layer, joint, gesture, side, part, way, index }).find(([name, value]) => value !== undefined && !RESETS[what].includes(name))
  if (other) throw new Refused(at, `reset ${what} takes no ${other[0]}; it takes ${RESETS[what].join(', ')}`)
  const only = <T>(all: Readonly<Record<string, T>> | undefined, goes: (name: string) => boolean) => some(Object.fromEntries(Object.entries(all ?? {}).filter(([name]) => !goes(name))))
  switch (what) {
    case 'unmatched': return { ...draft, unmatched: [] }
    case 'joints': {
      if (joint !== undefined && !isPoint(joint) && !JOINTS.includes(joint)) throw new Refused(at, `there is no joint ${joint}`)
      const goes = (name: string) => joint === undefined || name === joint
      return { ...draft, joints: only(draft.joints, goes), anchors: only(draft.anchors, goes) }
    }
    case 'bones': {
      if (piece === undefined) throw new Refused(at, 'piece is needed to put its bones back')
      const own = [...rows.find(({ target }) => target === piece)?.layers ?? [], ...bonedLayers(draft, rows, playback, piece)]
      if (own.length === 0) throw new Refused(at, `there is no piece ${piece}`)
      if (layer !== undefined && !own.includes(layer)) throw new Refused(at, `layer must be one of ${own.join(', ')}`)
      return { ...draft, chains: only(draft.chains, name => own.includes(name) && (layer === undefined || name === layer)) }
    }
    case 'strands': {
      const own = HAIR.flatMap(role => hairOf(playback, role, draft.hair)).map(({ layer }) => layer)
      if (layer !== undefined && !own.includes(layer)) throw new Refused(at, `layer must be one of ${own.join(', ')}`)
      return { ...draft, hair: only(draft.hair, name => layer === undefined || name === layer) }
    }
    case 'arms': {
      const own = drawnArms(playback).filter(arm => (gesture === undefined || arm.gesture === gesture) && (side === undefined || arm.side === side))
      if (own.length === 0 && (gesture !== undefined || side !== undefined)) throw new Refused(at, 'she has no such arm drawn with bones')
      return { ...draft, arms: some(own.reduce((arms, { layer }) => withoutArm(playback, arms, layer), draft.arms ?? {})) }
    }
    case 'hold': {
      const keys = (['wave', 'point', 'chest', 'chin'] as const).flatMap(gesture => handsOf(playback, { gesture, hand: 'both' })).filter(hand => (gesture === undefined || hand.gesture === gesture) && (side === undefined || hand.side === side)).map(({ key }) => key)
      if (keys.length === 0 && (gesture !== undefined || side !== undefined)) throw new Refused(at, 'she has no such hand that can be moved')
      return { ...draft, reaches: only(draft.reaches, name => (gesture === undefined && side === undefined) || keys.includes(name)) }
    }
    case 'turns': {
      const parts = turnsOf(playback)
      if (part !== undefined && !parts.some(({ family }) => family === part)) throw new Refused(at, `part must be one of ${parts.map(({ family }) => family).join(', ')}`)
      return { ...draft, turns: only(draft.turns, name => (part === undefined || name.startsWith(`${part} `)) && (way === undefined || name.endsWith(` ${way}`))) }
    }
    default: return null
  }
}

/** How a hand is held, in the words of the step `hold`. */
export const holdTold = (reach: Reach | undefined, hand: Hand) => ({ out: reach?.out ?? 0, up: reach?.up ?? 0, ...bendOf(hand, reach) })

const near = ([x, y]: readonly number[]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]
export const plainChains = (chains: readonly (readonly (readonly number[])[])[]) => chains.map(chain => chain.map(near))

/** A box by its middle and size, as an AI is told it. */
export const middled = (box: { x: number, y: number, w: number, h: number } | null) => box && { x: Math.round(box.x + box.w / 2), y: Math.round(box.y + box.h / 2), width: Math.round(box.w), height: Math.round(box.h) }

/** How she is bound, for an AI to read, in the words of edit_figure; `chains`: what each layer swings by, as she is now. */
export function boundTold(draft: Draft, rows: readonly PieceRow[], playback: Playback, chains: ReadonlyMap<string, readonly Chain[]>): Record<string, unknown> {
  const found = skeletonOf(playback)
  const joints = { ...found, ...draft.joints }
  const points = anchorsOf(playback, draft.anchors)
  const canvas = canvasOf(playback)
  const arms = drawnArms(playback, draft.arms)
  const hands = (['wave', 'point', 'chest', 'chin'] as const).flatMap(gesture => handsOf(playback, { gesture, hand: 'both' }))
  const parts = turnsOf(playback)
  const listed = <T>(all: readonly T[], tell: (each: T) => [string, unknown]) => Object.fromEntries(all.map(tell))
  const pieces = [
    ...rows.filter(row => !row.arms && !row.holdsSkin && !draft.changes[row.target]?.removed).map(row => ({ piece: row.target, layers: bonedLayers(draft, rows, playback, row.target), none: whyNone(playback, row, bonedLayers(draft, rows, playback, row.target).length > 0), still: isStill(draft.changes[row.target]) })),
    ...[...draft.added ?? [], ...splitOff(draft)].map(each => ({ piece: each.target, layers: [each.target], none: null, still: 'motion' in each && isStill(each) })),
  ]
  return {
    ...(hasAnchors(playback)
      ? {
          joints: listed(Object.entries(joints), ([name, at]) => [name, near(at)]),
          joints_missing: Object.keys(restOfSkeleton(joints, bodyOf(playback, canvas))),
          moved_by_hand: [...Object.keys(draft.joints ?? {}), ...Object.keys(draft.anchors ?? {})],
          points: listed(Object.entries(points), ([name, at]) => [name, HEIGHTS.includes(name as Anchor) ? { y: near(at)[1] } : near(at)]),
        }
      : { joints: null }),
    pieces: pieces.map(({ piece, layers, none, still }) => ({
      piece,
      ...(layers.length === 0 ? { takes: 'none' } : none === 'shared' ? { takes: 'none', how: 'What moves in it is drawn in one with other things: split it off first.' } : {
        layers: listed(layers, layer => {
          const own = still ? [] : draft.chains?.[layer] ?? chains.get(layer) ?? []
          return [layer, { chains: plainChains(own), ...(draft.chains?.[layer] && !still ? { put_by_hand: true } : {}) }]
        }),
      }),
    })),
    strands: listed(HAIR.flatMap(role => hairOf(playback, role, draft.hair)), ({ layer, chains, changed }) => [layer, { strands: strandsOf(chains).map(({ x, rootY, tipY }) => ({ x: near([x, 0])[0], root: near([rootY, 0])[0], tip: near([tipY, 0])[0] })), ...(changed ? { put_by_hand: true } : {}) }]),
    raised_arms: arms.map(({ gesture, side, layer, arm }) => ({ gesture, side, ...Object.fromEntries(ARM_POINTS.map(point => [point, near(arm[point])])), ...(draft.arms?.[layer] ? { changed: true } : {}) })),
    holds: hands.map(hand => ({ gesture: hand.gesture, side: hand.side, arm_length: Math.round(hand.arm), ...holdTold(draft.reaches?.[hand.key], hand) })),
    turns: { parts: parts.map(({ family, ways }) => ({ part: family, ways, drawn_at: listed(ways, way => [way, middled(turnedBox(playback, family, way, draft.turns?.[turnKey(family, way)]))]) })), most: turnMost(playback), changed: listed(Object.entries(draft.turns ?? {}), each => each) },
  }
}
