// The strands her hair swings by (docs/format.md §5.3.4), as an import bound them: upright lines from root to
// tip, several to a layer. Each is shown and moved as a chain of one bone.

import type { Chain, Knot, Swinging } from './chains.ts'
import type { Playback } from './edits.ts'
import type { Point } from './skeleton.ts'

export interface Strand { x: number, rootY: number, tipY: number }
type Layer = Playback['layers'][number]

export const HAIR = ['front-hair', 'back-hair'] as const
export type HairRole = (typeof HAIR)[number]

/** The most a layer can have (docs/format.md §5.3.4). */
export const MOST_STRANDS = 32
/** The least two strands are apart, and the least one is long: canvas pixels. */
const APART = 2

const half = (value: number) => Math.round(value * 2) / 2
const boundBy = (layer: Layer): readonly Strand[] => (layer as { strands?: Strand[] }).strands ?? []

/** The strands of her front or back hair by the layer each is of, where the draft has them. */
export function hairOf(playback: Playback, role: HairRole, put: Readonly<Record<string, readonly Strand[]>> = {}): Swinging[] {
  return playback.layers
    .filter(layer => layer.role === role && boundBy(layer).length > 0)
    .map(layer => ({ layer: layer.name, chains: chainsOf(put[layer.name] ?? boundBy(layer)), changed: put[layer.name] !== undefined }))
}

const chainsOf = (strands: readonly Strand[]): Chain[] => strands.map(({ x, rootY, tipY }) => [[x, rootY], [x, tipY]])
export const strandsOf = (chains: readonly Chain[]): Strand[] => chains.map(([[x, rootY], [, tipY]]) => ({ x, rootY, tipY }))

/** An end of a strand put at `point`: the strand goes across with it, and stays between its neighbours. */
export function movedStrand(chains: readonly Chain[], { chain, joint }: Knot, [x, y]: Point): Chain[] {
  const left = (chains[chain - 1]?.[0][0] ?? -Infinity) + APART
  const right = (chains[chain + 1]?.[0][0] ?? Infinity) - APART
  // Neighbours closer than that leave it no room: it stays where it is.
  const across = left > right ? chains[chain][0][0] : Math.min(right, Math.max(left, x))
  const [[, root], [, tip]] = chains[chain]
  const next: Chain = joint === 0 ? [[across, Math.min(y, tip - APART)], [across, tip]] : [[across, root], [across, Math.max(y, root + APART)]]
  return chains.map((each, index) => (index === chain ? next : each))
}

/** One more strand beside `chain`, on the side with more room, as long as it; null with no room for one. */
export function addedStrand(chains: readonly Chain[], { chain }: Knot, layer: Layer): { chains: Chain[], knot: Knot } | null {
  const own = chains[chain]
  if (!own || chains.length >= MOST_STRANDS) return null
  const x = own[0][0]
  const left = x - (chains[chain - 1]?.[0][0] ?? layer.x ?? x)
  const right = (chains[chain + 1]?.[0][0] ?? (layer.x ?? x) + (layer.w ?? 0)) - x
  if (Math.max(left, right) < APART * 2) return null
  const at = half(right >= left ? x + right / 2 : x - left / 2)
  const index = right >= left ? chain + 1 : chain
  const added: Chain = [[at, own[0][1]], [at, own[1][1]]]
  return { chains: [...chains.slice(0, index), added, ...chains.slice(index)], knot: { chain: index, joint: 1 } }
}

/** The package with her hair bound as the draft has it, for the stage to swing her hair so. */
export function withHair(playback: Playback, put: Readonly<Record<string, readonly Strand[]>>): Playback {
  return { ...playback, layers: playback.layers.map(layer => (put[layer.name] ? { ...layer, strands: put[layer.name] } : layer)) }
}
