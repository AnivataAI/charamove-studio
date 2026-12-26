// The pieces that can have bones of their own, and the bones each has now: the package's pieces, those the
// brush split off and those added, the last two before they are saved too.

import type { RefObject } from 'react'
import type { Anime25DStage } from '@myriad-you/figure-player'
import type { Chain, Swinging } from './chains'
import type { Added, Assigned, Draft, PieceRow, Playback } from './edits'
import type { StudioHost } from './host'
import type { Point } from './skeleton'
import { language } from './copy'
import { useEffect, useMemo, useRef, useState } from 'react'
import { takesChains } from '../player/src/clothes/givenChains'
import { isStill } from './boundSteps'
import { firstChain, kept, whyNone } from './chains'
import { isCutOut, splitOff } from './edits'
import { rowName } from './names'
import { pointsOf } from './pictures'

/** What of the stage tells a layer's chains, and what is drawn at a point. */
export type Boned = Pick<Anime25DStage<never>, 'partChains' | 'pickPackageLayer'>

export interface PieceBonesOf {
  target: string
  name: string
  row: PieceRow
  /** The picture it is, for one split off or added in the draft. */
  image?: string
  /** Where it is drawn; none until its pixels are read. */
  points: readonly Point[]
  /** By the layer each is of. */
  parts: readonly Swinging[]
  /** All of them, one after another. */
  chains: readonly Chain[]
  /** Why there are none: `whole` can be given some. */
  none: 'shared' | 'cannot' | 'whole' | null
  /** Put by hand in the draft. */
  changed: boolean
}

/** The points of a kept picture placed at (`x`, `y`), one in every few pixels. */
async function pointsIn(host: StudioHost, image: string, x: number, y: number): Promise<Point[]> {
  const { width, height, pixels } = await host.imagePixels(image)
  const step = Math.max(1, Math.max(width, height) / 96)
  const points: Point[] = []
  for (let v = step / 2; v < height; v += step) {
    for (let u = step / 2; u < width; u += step) {
      if (pixels[(Math.floor(v) * width + Math.floor(u)) * 4 + 3] >= 128) points.push([x + u, y + v])
    }
  }
  return points
}

const asRow = (piece: Pick<Assigned | Added, 'target' | 'label'>, motion: PieceRow['motion'], points: readonly Point[]): PieceRow => {
  const top = points[0]?.[1] ?? 0
  const across = points.filter(([, y]) => y === top).map(([x]) => x)
  return { target: piece.target, role: piece.target.split(':')[0] as PieceRow['role'], label: piece.label, layers: [], holdsSkin: false, mixedParts: false, motion, hangsFrom: [Math.round((across[0] ?? 0) / 2 + (across.at(-1) ?? 0) / 2), Math.round(top)] }
}

/**
 * `on`: whether they are shown. `stage` is asked while it is `ready`: it draws the package itself, as it was last asked
 * to. `given`: the chains it is shown with that the package does not have.
 */
export function usePieceBones(on: boolean, stage: RefObject<Boned | null>, host: StudioHost, playback: Playback | undefined, atlasUrl: string | undefined, rows: readonly PieceRow[], draft: Draft, ready: boolean, given: Readonly<Record<string, unknown>>): PieceBonesOf[] {
  const [read, setRead] = useState<ReadonlyMap<string, readonly Point[]>>(new Map())
  const reading = useRef(new Set<string>())
  const pieces = useMemo(() => [
    ...rows.filter(row => !row.arms && !row.holdsSkin && !draft.changes[row.target]?.removed && (!playback || isCutOut(row, playback))).map(row => ({ key: `${atlasUrl} ${row.target}`, target: row.target, row, picture: undefined })),
    // What was split off is a piece like the others once it is cut out of the package.
    ...splitOff(draft).filter(({ target }) => !draft.changes[target]?.removed && playback && !playback.layers.some(({ name }) => name === target)).map(each => ({ key: `${each.mask} ${each.x} ${each.y}`, target: each.target, row: undefined, picture: { of: each, image: each.mask, motion: undefined } })),
    ...(draft.added ?? []).map(each => ({ key: `${each.image} ${each.x} ${each.y}`, target: each.target, row: undefined, picture: { of: each, image: each.image, motion: each.motion ?? undefined } })),
  ], [rows, draft, atlasUrl, playback])

  useEffect(() => {
    if (!on || !playback || !atlasUrl) return
    for (const { key, row, picture } of pieces) {
      if (reading.current.has(key)) continue
      reading.current.add(key)
      // One that cannot be read has no bones to show; the stage tells of it.
      const points = row ? pointsOf(playback, atlasUrl, row.layers) : pointsIn(host, picture!.image, picture!.of.x, picture!.of.y)
      points.then(points => setRead(read => new Map(read).set(key, points)), () => {})
    }
  }, [on, host, playback, atlasUrl, pieces])

  /**
   * What the player swings each layer by, as the package `of` has it: asked once, as the stage tells nothing while it
   * takes a package in; of a layer shown with bones put by hand, only once those are gone from it.
   */
  const [asked, setAsked] = useState<{ of: Playback, own: ReadonlyMap<string, readonly Chain[]> } | null>(null)
  useEffect(() => {
    if (!ready || !playback) return
    const known = asked?.of === playback ? asked.own : null
    const unknown = playback.layers.filter(({ name }) => !known?.has(name) && !given[name])
    if (known && unknown.length === 0) return
    setAsked({ of: playback, own: new Map([...known ?? [], ...unknown.map(({ name }) => [name, kept(stage.current?.partChains(name)?.rest ?? [])] as const)]) })
  }, [ready, stage, playback, asked, given])
  const own = asked && asked.of === playback ? asked.own : null

  return useMemo(() => (!on || !playback || !own ? [] : pieces.map(({ key, target, row, picture }): PieceBonesOf => {
    const points = read.get(key) ?? []
    const put = (layer: string, chains: readonly Chain[], still: boolean): Swinging => (draft.chains?.[layer] && !still ? { layer, chains: draft.chains[layer], changed: true } : { layer, chains, changed: false })
    if (!row) {
      const as = asRow(picture.of, picture.motion, points)
      // Not on the stage as a layer that swings before it is saved: the one bone what hangs gets.
      const chains = picture.motion && picture.motion.motion !== 'rigid' ? firstChain(as, points).map(joints => [joints[0], joints.at(-1)!]) : []
      const part = put(target, chains, 'motion' in picture.of && isStill(picture.of))
      return { target, name: picture.of.label!, row: as, image: picture.image, points, parts: [part], chains: part.chains, none: null, changed: part.changed }
    }
    // Made still in the draft: it has none, whatever the package says.
    const still = isStill(draft.changes[target])
    const parts = row.layers.map(layer => put(layer, still ? [] : own.get(layer) ?? [], still))
    const chains = parts.flatMap(part => part.chains)
    const why = whyNone(playback, row, playback.layers.some(layer => row.layers.includes(layer.name) && takesChains(layer as never)))
    return { target, name: rowName(row), row, points, parts, chains, none: chains.length > 0 || (still && why === 'whole') ? null : why, changed: parts.some(part => part.changed) }
  })), [on, playback, pieces, read, own, draft, language])
}
