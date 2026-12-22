// The sleeves of the garments one recolours, marked in her arms' pictures so they turn with them: found in the package,
// never asked for. Previewed as marks, saved as `region` steps (docs/edit-record.md §4.11 in the player).

import type { Anime25DEditMark } from '@myriad-you/figure-player/workbench'
import type { Rgb } from './colour'
import type { Draft, PieceRow, Playback, Region } from './edits'
import type { StudioHost } from './host'
import type { Rings } from './sleeves'
import { useCallback, useEffect, useRef, useState } from 'react'
import { armRows } from './edits'
import { pngOf } from './png'
import { sideOf, sleevedRows } from './sleeveOwner'

interface Cut { x: number, y: number, w: number, h: number }

/** The garment `target`'s sleeve in the arm picture `layer`. */
export interface Sleeve extends Anime25DEditMark {
  target: string
}

/** What the worker is asked (./sleeves.worker.ts). */
export interface SleevesAsked {
  atlas: Blob
  arms: {
    layer: string
    side: 'L' | 'R'
    /** Hanging, not held up for a gesture. */
    hangs: boolean
    atlas: Cut
    /** Drawn over: its new picture, as large as its cut. */
    redrawn?: { width: number, height: number, pixels: Uint8ClampedArray }
    x: number
    y: number
    w: number
    h: number
    /** The outline of its hand, canvas pixels from its corner; empty when not known. */
    hand: Rings
    skin?: Rgb
  }[]
  garments: { target: string, side?: 'L' | 'R', atlas: Cut[] }[]
  face?: Cut
}

type Placed = Playback['layers'][number] & { x: number, y: number, w: number, h: number, atlas: Cut }

async function findSleeves(host: StudioHost, playback: Playback, atlasUrl: string, rows: readonly PieceRow[], redrawn: Readonly<Record<string, string>>): Promise<Sleeve[]> {
  const layers = new Map(playback.layers.flatMap(layer => (layer.atlas && layer.w && layer.h && layer.x !== undefined && layer.y !== undefined ? [[layer.name, layer as Placed]] : [])))
  const garmentRows = sleevedRows(playback, rows)
  /** Whether the package says itself where a garment is in a picture. */
  const marked = (layer: Placed) => layer.pieceRegions?.some(({ piece }) => garmentRows.some(row => row.target === piece)) === true
  /** The pictures of hands by themselves, and the arm's each goes with. */
  const hands = new Map<string, string>()
  const arms = (await Promise.all(armRows(playback).flatMap(row => row.layers.map(async (name, index): Promise<SleevesAsked['arms']> => {
    const layer = layers.get(name)
    const { gesture, hand } = row.arms![index]
    if (hand) hands.set(name, row.layers.find((_, other) => row.arms![other].gesture === gesture && !row.arms![other].hand) ?? '')
    // A hand's own picture has what her arm's has, at the same place.
    if (!layer || hand || marked(layer)) return []
    const { atlas, x, y, w, h, armVariant } = layer
    return [{ layer: name, side: row.side as 'L' | 'R', hangs: gesture === 'rest', atlas, x, y, w, h, hand: armVariant?.model?.handOutline ?? [], skin: armVariant?.model?.skin as Rgb | undefined, ...(redrawn[name] ? { redrawn: await host.imagePixels(redrawn[name]) } : {}) }]
  })))).flat()
  const garments = garmentRows.map(({ target, layers: own }) => ({ target, side: sideOf(target), atlas: own.flatMap(name => layers.get(name)?.atlas ?? []) }))
  if (arms.length === 0 || garments.length === 0) return []
  const asked: SleevesAsked = { atlas: await (await fetch(atlasUrl)).blob(), arms, garments, face: [...layers.values()].find(layer => layer.role === 'face')?.atlas }
  const worker = new Worker(new URL('./sleeves.worker.ts', import.meta.url), { type: 'module' })
  try {
    const found = await new Promise<Sleeve[]>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<Sleeve[] | null>) => data ? resolve(data) : reject(new Error('sleeves'))
      worker.onerror = worker.onmessageerror = () => reject(new Error('sleeves'))
      worker.postMessage(asked)
    })
    return found.flatMap(sleeve => [sleeve, ...[...hands].flatMap(([hand, arm]) => {
      const layer = layers.get(hand)
      return arm === sleeve.layer && layer && !marked(layer) && reaches(sleeve, layer) ? [{ ...sleeve, layer: hand }] : []
    })])
  } finally {
    worker.terminate()
  }
}

/** Whether any of `mask` lies on `layer`. */
function reaches({ mask, x, y }: Sleeve, layer: Placed): boolean {
  const [left, right] = [Math.max(0, Math.ceil(layer.x - x)), Math.min(mask.width, Math.floor(layer.x + layer.w - x))]
  for (let row = Math.max(0, Math.ceil(layer.y - y)); row < Math.min(mask.height, layer.y + layer.h - y); row += 1) {
    for (let column = left; column < right; column += 1) if (mask.pixels[(row * mask.width + column) * 4 + 3] > 0) return true
  }
  return false
}

/** The steps that mark `sleeves`, their masks kept. */
export async function regionsOf(host: StudioHost, sleeves: readonly Sleeve[]): Promise<Region[]> {
  // An arm's mask is its hand's too.
  const kept = new Map<Uint8ClampedArray, ReturnType<StudioHost['keepPicture']>>()
  return Promise.all(sleeves.map(async ({ target, layer, mask, x, y }) => {
    let keeping = kept.get(mask.pixels)
    if (!keeping) {
      const canvas = document.createElement('canvas')
      canvas.width = mask.width
      canvas.height = mask.height
      canvas.getContext('2d')!.putImageData(new ImageData(mask.pixels as Uint8ClampedArray<ArrayBuffer>, mask.width, mask.height), 0, 0)
      keeping = host.keepPicture(pngOf(canvas))
      kept.set(mask.pixels, keeping)
    }
    const { image, left, top } = await keeping
    return { op: 'region' as const, target, layer, mask: image.hash, x: x + left, y: y + top }
  }))
}

/**
 * The sleeves of the garments on `base`, looked for once one that could have them is chosen or recoloured, and again
 * when an arm is drawn over. `find` is them for a draft; it rejects when they cannot be looked for.
 */
export function useSleeves(host: StudioHost, base: { playback: Playback, atlasUrl: string } | null, rows: readonly PieceRow[], draft: Draft, chosen: string | null) {
  const [sleeves, setSleeves] = useState<readonly Sleeve[]>([])
  const asked = useRef<{ base: object, drawn: string, found: Promise<Sleeve[]> } | null>(null)

  const find = useCallback((draft: Draft): Promise<Sleeve[]> => {
    if (!base) return Promise.resolve([])
    const redrawn = redrawnArms(rows, draft)
    const drawn = JSON.stringify(redrawn)
    if (asked.current?.base !== base || asked.current.drawn !== drawn) {
      const next = { base, drawn, found: findSleeves(host, base.playback, base.atlasUrl, rows, redrawn) }
      asked.current = next
      next.found.then(
        found => { if (asked.current === next) setSleeves(found) },
        // Looked for again the next time.
        () => { if (asked.current === next) asked.current = null },
      )
    }
    return asked.current.found
  }, [host, base, rows])

  // Those of the figure before are not this one's.
  useEffect(() => () => {
    asked.current = null
    setSleeves([])
  }, [base])

  const wanted = base !== null && sleevedRows(base.playback, rows).some(({ target }) => target === chosen || draft.changes[target]?.recolor !== undefined)
  // What goes wrong is told when it is saved or tried.
  useEffect(() => { if (wanted) find(draft).catch(() => {}) }, [wanted, find, draft])

  return { sleeves, find }
}

/** The arms' pictures `draft` has drawn over, by layer. */
function redrawnArms(rows: readonly PieceRow[], draft: Draft): Record<string, string> {
  return Object.fromEntries(rows.flatMap(row => row.arms?.flatMap(({ hand }, index) => {
    const drawn = draft.changes[row.target]?.redrawn?.[row.layers[index]]
    return drawn && !hand ? [[row.layers[index], drawn.image]] : []
  }) ?? []))
}
