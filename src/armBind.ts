// Where a gesture's drawn arm has its bones (docs/format.md §5.3.6), put right by hand: an import finds them on the
// picture, and an arm bends and wears its sleeve wrongly by one found off it. On the canvas here; the package keeps
// them from the layer's corner, each with how deep it is. The shoulder is the one the arm hangs from: one for all of
// a side's gestures. The hand stays where it is drawn.

import type { Anime25DArmSide } from '@myriad-you/figure-player'
import type { Playback } from './edits.ts'
import type { Point } from './skeleton.ts'

type Deep = [number, number, number]

export const ARM_POINTS = ['shoulder', 'elbow', 'wrist'] as const
export type ArmPoint = (typeof ARM_POINTS)[number]
export type DrawnArm = Record<ArmPoint, Point>
/** By layer. */
export type DrawnArms = Readonly<Record<string, DrawnArm>>

export interface ModelledArm { layer: string, side: Anime25DArmSide, gesture: string, arm: DrawnArm, upper: number, fore: number }

/** The gestures' arms that are modelled, where `put` has them. */
export function drawnArms(playback: Playback, put: DrawnArms = {}): ModelledArm[] {
  return playback.layers.flatMap(({ name, side, armVariant, x = 0, y = 0 }) => {
    const model = armVariant?.model
    if (!model || (side !== 'L' && side !== 'R')) return []
    const at = ([px, py]: readonly number[]): Point => [px + x, py + y]
    const arm = put[name] ?? { shoulder: at(model.rest.shoulder), elbow: at(model.raised.elbow), wrist: at(model.raised.wrist) }
    return [{ layer: name, side, gesture: armVariant.gesture, arm, upper: model.upper, fore: model.fore }]
  })
}

const limited = (from: Point, to: Point, most: number): Point => {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const share = Math.min(1, most / Math.max(1e-6, Math.hypot(dx, dy)))
  return [from[0] + dx * share, from[1] + dy * share]
}

/** An arm with one point put at `to`, or as near as its bones reach: neither is drawn longer than it is. */
export function movedArm({ arm, upper, fore }: Pick<ModelledArm, 'arm' | 'upper' | 'fore'>, which: ArmPoint, to: Point): DrawnArm {
  if (which === 'shoulder') return { ...arm, shoulder: limited(arm.elbow, to, upper) }
  if (which === 'wrist') return { ...arm, wrist: limited(arm.elbow, to, fore) }
  // Within reach of both: brought back to each in turn.
  let elbow = to
  for (let turn = 0; turn < 8; turn += 1) elbow = limited(arm.wrist, limited(arm.shoulder, elbow, upper), fore)
  return { ...arm, elbow }
}

/** `put` with `arm` as it is now moved; its shoulder is that of all the gestures of its side. */
export function withArm(playback: Playback, put: DrawnArms, moved: ModelledArm): DrawnArms {
  const others = drawnArms(playback, put).filter(({ layer, side, arm }) => side === moved.side && layer !== moved.layer && arm.shoulder.some((at, index) => at !== moved.arm.shoulder[index]))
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
    return ARM_POINTS.every(point => back[point].every((at, axis) => at === own.arm[point][axis])) ? [] : [[name, back]]
  }))
}

/** The package with those arms' bones there: each as deep as its length needs, on the side it was. */
export function withArms(playback: Playback, put: DrawnArms): Playback {
  return { ...playback, layers: playback.layers.map(layer => {
    const arm = put[layer.name]
    const model = layer.armVariant?.model
    if (!arm || !model) return layer
    const local = ([x, y]: Point): [number, number] => [x - (layer.x ?? 0), y - (layer.y ?? 0)]
    const deep = (from: readonly number[], to: Point, length: number, was: number): Deep => {
      const [x, y] = local(to)
      const z = Math.sqrt(Math.max(0, length ** 2 - (x - from[0]) ** 2 - (y - from[1]) ** 2))
      return [x, y, from[2] + (was < 0 ? -z : z)]
    }
    const { rest, raised } = model
    const shoulder: Deep = [...local(arm.shoulder), rest.shoulder[2]]
    const elbow = deep(shoulder, arm.elbow, model.upper, raised.elbow[2] - raised.shoulder[2])
    const wrist = deep(elbow, arm.wrist, model.fore, raised.wrist[2] - raised.elbow[2])
    return { ...layer, armVariant: { ...layer.armVariant!, model: { ...model, rest: { ...rest, shoulder }, raised: { shoulder, elbow, wrist } } } }
  }) }
}
