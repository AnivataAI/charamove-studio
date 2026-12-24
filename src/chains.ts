// The bones of a piece's own: chains of joints it bends along, from where it is held to its tips.

import type { PieceRow, Playback } from './edits.ts'
import type { Point } from './skeleton.ts'

/** Joints from the one that stays where it is held to the tip, canvas pixels. */
export type Chain = Point[]
/** One joint of a piece: which chain, and how far along it. */
export interface Knot { chain: number, joint: number }

export const MOST_CHAINS = 8
export const MOST_JOINTS = 16

const far = ([ax, ay]: Point, [bx, by]: Point) => Math.hypot(ax - bx, ay - by)
const half = (value: number) => Math.round(value * 2) / 2
const between = ([ax, ay]: Point, [bx, by]: Point, share: number): Point => [half(ax + (bx - ax) * share), half(ay + (by - ay) * share)]
const farthest = (points: readonly Point[], how: (point: Point) => number): Point | null =>
  points.reduce<{ point: Point, by: number } | null>((best, point) => { const by = how(point); return best && best.by >= by ? best : { point, by } }, null)?.point ?? null

/** How far `point` is from the bone `a`–`b`. */
function off([x, y]: Point, a: Point, b: Point): number {
  const [ex, ey] = [b[0] - a[0], b[1] - a[1]]
  const share = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1)))
  return Math.hypot(x - a[0] - share * ex, y - a[1] - share * ey)
}

/** A chain from `root` to `tip`, `bones` long. */
const straight = (root: Point, tip: Point, bones: number): Chain => Array.from({ length: bones + 1 }, (_, index) => between(root, tip, index / bones))

/** What one layer of a piece swings by: chains are kept by the layer (docs/edit-record.md §7), or by the name of a piece not saved yet. */
export interface Swinging { layer: string, chains: readonly Chain[], changed: boolean }

/** The part of a piece `knot` is in, and the knot as that part counts it; `start`: the chains before it. */
export function within(parts: readonly Swinging[], { chain, joint }: Knot): { part: Swinging, knot: Knot, start: number } | null {
  let start = 0
  for (const part of parts) {
    if (chain < start + part.chains.length) return { part, knot: { chain: chain - start, joint }, start }
    start += part.chains.length
  }
  return null
}

/** Joints as the player gives them, to the half pixel they are kept in. */
export const kept = (chains: readonly (readonly (readonly [number, number])[])[]): Chain[] => chains.map(joints => joints.map(([x, y]): Point => [half(x), half(y)]))

/**
 * Why a piece of the package has no chains the player tells of: what moves in it is drawn with other things (`shared`),
 * it is of a kind that takes none (`cannot`), or it swings as one (`whole`), and can be given some.
 */
export function whyNone(playback: Playback, row: PieceRow, takes: boolean): 'shared' | 'cannot' | 'whole' | null {
  const parts = ((playback.partProfile?.parts ?? []) as unknown as { layer: string | null, separate: boolean, motion: string }[]).filter(part => part.motion !== 'rigid' && part.layer !== null && row.layers.includes(part.layer))
  if (parts.some(part => !part.separate)) return 'shared'
  return !takes ? 'cannot' : parts.length > 0 ? 'whole' : null
}

/** The first chain of a piece that has none: from where it hangs, or its top, to its far end. */
export function firstChain(row: PieceRow, points: readonly Point[]): Chain[] {
  if (points.length === 0) return []
  // Its rectangle may reach higher than what is drawn in it: from the middle of its highest row.
  const top = Math.min(...points.map(([, y]) => y))
  const across = points.filter(([, y]) => y === top).map(([x]) => x)
  const root: Point = row.motion?.anchor ?? [half((Math.min(...across) + Math.max(...across)) / 2), half(top)]
  const tip = farthest(points, point => far(point, root))
  return tip ? [straight(root, tip, 3)] : []
}

export function moved(chains: readonly Chain[], { chain, joint }: Knot, point: Point): Chain[] {
  const was = chains[chain][joint]
  // Chains held at one place are held there together.
  const together = (each: number, index: number) => (each === chain && index === joint) || (joint === 0 && index === 0 && far(chains[each][0], was) < 1)
  return chains.map((joints, each) => joints.map((at, index) => (together(each, index) ? point : at)))
}

/** One more joint, in the middle of the bone after `knot`; at a tip, the chain goes on as far again. */
export function lengthened(chains: readonly Chain[], { chain, joint }: Knot): { chains: Chain[], knot: Knot } | null {
  const joints = chains[chain]
  if (!joints || joints.length >= MOST_JOINTS) return null
  const next = joints[joint + 1]
  const added = next ? between(joints[joint], next, 0.5) : between(joints[joint - 1], joints[joint], 2)
  return { chains: chains.map((each, index) => (index === chain ? [...joints.slice(0, joint + 1), added, ...joints.slice(joint + 1)] : each)), knot: { chain, joint: joint + 1 } }
}

/** Without the joint `knot`; a chain left with no bone goes with it. */
export function shortened(chains: readonly Chain[], { chain, joint }: Knot): Chain[] {
  const left = chains[chain].filter((_, index) => index !== joint)
  return left.length < 2 ? chains.filter((_, index) => index !== chain) : chains.map((each, index) => (index === chain ? left : each))
}

/** One more chain, from `from` to where the piece is drawn farthest from the bones it has. */
export function branched(chains: readonly Chain[], from: Knot, points: readonly Point[]): { chains: Chain[], knot: Knot } | null {
  const root = chains[from.chain]?.[from.joint]
  if (!root || chains.length >= MOST_CHAINS) return null
  const bones = chains.flatMap(joints => joints.slice(1).map((joint, index): [Point, Point] => [joints[index], joint]))
  const tip = farthest(points, point => Math.min(...bones.map(([a, b]) => off(point, a, b))))
  if (!tip || far(tip, root) < 2) return null
  return { chains: [...chains, straight(root, tip, 2)], knot: { chain: chains.length, joint: 2 } }
}

export const boneCount = (chains: readonly Chain[]): number => chains.reduce((sum, joints) => sum + joints.length - 1, 0)
