// The pieces that can have bones of their own, and the bones each has now: the package's pieces, those the
// brush split off and those added, the last two before they are saved too.

import type { Chain } from './chains'
import type { Added, Assigned, Draft, PieceRow, Playback } from './edits'
import type { StudioHost } from './host'
import type { Point } from './skeleton'
import { useEffect, useMemo, useRef, useState } from 'react'
import { automaticChains } from './chains'
import { rowName } from './names'
import { pointsOf } from './pictures'

export interface PieceBonesOf {
  target: string
  name: string
  row: PieceRow
  /** The picture it is, for one split off or added in the draft. */
  image?: string
  /** Where it is drawn; none until its pixels are read. */
  points: readonly Point[]
  chains: readonly Chain[]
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

export function usePieceBones(on: boolean, host: StudioHost, playback: Playback | undefined, atlasUrl: string | undefined, rows: readonly PieceRow[], draft: Draft): PieceBonesOf[] {
  const [read, setRead] = useState<ReadonlyMap<string, readonly Point[]>>(new Map())
  const reading = useRef(new Set<string>())
  const pieces = useMemo(() => [
    ...rows.filter(row => !row.arms && !row.holdsSkin && !draft.changes[row.target]?.removed).map(row => ({ key: `${atlasUrl} ${row.target}`, target: row.target, row, picture: undefined })),
    ...(draft.assigned ?? []).filter(each => each.label !== undefined).map(each => ({ key: `${each.mask} ${each.x} ${each.y}`, target: each.target, row: undefined, picture: { of: each, image: each.mask, motion: undefined } })),
    ...(draft.added ?? []).map(each => ({ key: `${each.image} ${each.x} ${each.y}`, target: each.target, row: undefined, picture: { of: each, image: each.image, motion: each.motion ?? undefined } })),
  ], [rows, draft, atlasUrl])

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

  return useMemo(() => (!on || !playback ? [] : pieces.map(({ key, target, row, picture }) => {
    const points = read.get(key) ?? []
    const motion = draft.changes[target]?.motion
    const as = row ? (motion === undefined ? row : { ...row, motion: motion ?? undefined }) : asRow(picture!.of, picture!.motion, points)
    const own = draft.chains?.[target]
    return { target, name: row ? rowName(row) : as.label!, row: as, image: picture?.image, points, chains: own ?? automaticChains(playback, as, points), changed: own !== undefined }
  })), [on, playback, pieces, read, draft])
}
