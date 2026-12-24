// Where a gesture's drawn arm has its bones (docs/format.md §5.3.6), put right by hand: an import finds them on the
// picture, and an arm bends and wears its sleeve wrongly by one found off it. On the canvas here; the package keeps
// them from the layer's corner, each with how deep it is. The shoulder is the one the arm hangs from and turns about:
// one for all of a side's gestures. The hand stays where it is drawn. How long the bones are follows (./armModel.ts).

import type { Anime25DArmSide } from '@myriad-you/figure-player'
import type { Playback } from './edits.ts'
import type { Point } from './skeleton.ts'
import { withJoint } from './armModel.ts'

export const ARM_POINTS = ['shoulder', 'elbow', 'wrist'] as const
export type ArmPoint = (typeof ARM_POINTS)[number]
export type DrawnArm = Record<ArmPoint, Point>
/** By layer. */
export type DrawnArms = Readonly<Record<string, DrawnArm>>

export interface ModelledArm { layer: string, side: Anime25DArmSide, gesture: string, arm: DrawnArm }

/** One joint of an arm put elsewhere, as a step says it (docs/edit-record.md §4.15). */
export interface ArmPut { target: string, side: Anime25DArmSide, pose: 'rest' | 'raised', joint: ArmPoint, x: number, y: number }

/** The gestures' arms that are modelled, where `put` has them. */
export function drawnArms(playback: Playback, put: DrawnArms = {}): ModelledArm[] {
  return playback.layers.flatMap(({ name, side, armVariant, x = 0, y = 0 }) => {
    const model = armVariant?.model
    if (!model || (side !== 'L' && side !== 'R')) return []
    const at = ([px, py]: readonly number[]): Point => [px + x, py + y]
    const arm = put[name] ?? { shoulder: at(model.rest.shoulder), elbow: at(model.raised.elbow), wrist: at(model.raised.wrist) }
    return [{ layer: name, side, gesture: armVariant.gesture, arm }]
  })
}

/** Whether two points are apart by more than reading them from two layers' corners makes. */
const off = (a: Point, b: Point) => Math.abs(a[0] - b[0]) > 1e-6 || Math.abs(a[1] - b[1]) > 1e-6

/** An arm with one point put at `to`. */
export const movedArm = ({ arm }: Pick<ModelledArm, 'arm'>, which: ArmPoint, to: Point): DrawnArm => ({ ...arm, [which]: to })

/** `put` with `arm` as it is now moved; its shoulder is that of all the gestures of its side. */
export function withArm(playback: Playback, put: DrawnArms, moved: ModelledArm): DrawnArms {
  const others = drawnArms(playback, put).filter(({ layer, side, arm }) => side === moved.side && layer !== moved.layer && off(arm.shoulder, moved.arm.shoulder))
  return { ...put, ...Object.fromEntries(others.map(({ layer, arm }) => [layer, { ...arm, shoulder: moved.arm.shoulder }])), [moved.layer]: moved.arm }
}

/** `put` with the arm in `layer` back as the package has it, and the shoulder it shares with its side's other gestures. */
export function withoutArm(playback: Playback, put: DrawnArms, layer: string): DrawnArms {
  const drawn = drawnArms(playback)
  const side = drawn.find(arm => arm.layer === layer)?.side
  return Object.fromEntries(Object.entries(put).flatMap(([name, arm]) => {
    const own = drawn.find(each => each.layer === name)
    if (name === layer) return []
    if (own?.side !== side || !own) return [[name, arm]]
    const back = { ...arm, shoulder: own.arm.shoulder }
    return ARM_POINTS.every(point => !off(back[point], own.arm[point])) ? [] : [[name, back]]
  }))
}

/** What `put` changes of `arms`, those the package has: each side's shoulder, then each gesture's elbow and wrist. */
export function armPuts(arms: readonly ModelledArm[], put: DrawnArms): ArmPut[] {
  return (['L', 'R'] as const).flatMap(side => {
    const own = arms.filter(arm => arm.side === side)
    const at = ({ gesture }: ModelledArm, pose: ArmPut['pose'], joint: ArmPoint, [x, y]: Point): ArmPut => ({ target: gesture, side, pose, joint, x, y })
    const shoulder = own.find(({ layer, arm }) => put[layer] && off(put[layer].shoulder, arm.shoulder))
    return [
      ...(shoulder ? [at(own[0], 'rest', 'shoulder', put[shoulder.layer].shoulder)] : []),
      ...own.flatMap(arm => (['elbow', 'wrist'] as const).flatMap(joint => (put[arm.layer] && off(put[arm.layer][joint], arm.arm[joint]) ? [at(arm, 'raised', joint, put[arm.layer][joint])] : []))),
    ]
  })
}

/** `put` with what one step says; null for a joint that is not put here (the hanging elbow and wrist, a raised shoulder). */
export function withPut(arms: readonly ModelledArm[], put: DrawnArms, { target, side, pose, joint, x, y }: ArmPut): DrawnArms | null {
  if ((joint === 'shoulder') !== (pose === 'rest')) return null
  const own = arms.filter(arm => arm.side === side && (joint === 'shoulder' || arm.gesture === target))
  if (!own.some(arm => arm.gesture === target)) return null
  return { ...put, ...Object.fromEntries(own.map(({ layer, arm }) => [layer, { ...(put[layer] ?? arm), [joint]: [x, y] as Point }])) }
}

/** The package with those arms' bones there, as a save makes it. */
export function withArms(playback: Playback, put: DrawnArms): Playback {
  let layers = playback.layers
  for (const { target, side, pose, joint, x, y } of armPuts(drawnArms(playback), put)) {
    const made = layers.map(layer => {
      const model = layer.armVariant?.model
      if (!model || layer.side !== side || (pose === 'raised' && layer.armVariant!.gesture !== target)) return layer
      const next = withJoint(model as never, pose, joint, [x - (layer.x ?? 0), y - (layer.y ?? 0)])
      return next && { ...layer, armVariant: { ...layer.armVariant!, model: next } }
    })
    // One with no place there is skipped whole, as it is in a save.
    if (made.every(layer => layer !== null)) layers = made as Playback['layers']
  }
  return layers === playback.layers ? playback : { ...playback, layers }
}
