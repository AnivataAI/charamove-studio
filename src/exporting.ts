// Writes a version of a figure for elsewhere: for the user (./ExportSheet.tsx) or an AI (animate/agentLibrary.ts).

import type { Playback } from './edits.ts'
import type { FrameChoice } from './frames.ts'
import type { StudioHost } from './host.ts'
import type { Held } from './looking.ts'
import type { ExportReport } from './livliv/exportLivLiv.ts'
import { FIGURE_FRAME_CLIPS, recordFigureFrames } from '@charamove/player/workbench'
import { clipsFor } from './faces.ts'
import { clipsOf } from './frames.ts'
import { exportFigureToLivLiv } from './livliv/exportLivLiv.ts'
import { signed } from './livliv/sign.ts'
import { isHadOnMarket } from './livliv/take.ts'
import { drawStill } from './still.ts'

export const CANCELLED = 'export-cancelled'

/** The package exported. */
export interface ExportTarget {
  id: string
  manifest: Record<string, unknown>
  playback: Playback
  atlasUrl: string
}

/** What is written of it: the package, as one .chara file or a folder; a game engine bundle, with recorded frames when `frames` says which; one see-through picture of her as she is held; or a one-way `.livliv` v4 streaming package. */
export type Wanted =
  | { what: 'package', folder: boolean }
  | { what: 'engine', zip: boolean, frames: FrameChoice | null }
  | { what: 'picture', held: Held }
  | { what: 'livliv', onReport?: (report: ExportReport) => void }

export type Doing = 'packing' | 'drawing' | { recorded: number }

export function canvasOf(playback: Playback): { width: number, height: number } {
  return (playback as unknown as { pixelCanvas: { width: number, height: number } }).pixelCanvas
}

/** Writes `target` into `dir`, named after `name`; gives where. Throws CANCELLED once `gone` says that no one waits for it. */
export async function writeOut(host: StudioHost, target: ExportTarget, name: string, dir: string, wanted: Wanted, { gone, onDoing = () => {} }: { gone: () => boolean, onDoing?: (doing: Doing) => void }): Promise<string> {
  const refuseGone = () => { if (gone()) throw new Error(CANCELLED) }
  if (wanted.what === 'package') {
    onDoing('packing')
    return host.exportPackage(target.id, dir, name, wanted.folder)
  }
  if (wanted.what === 'picture') {
    onDoing('drawing')
    const png = await signed(target.playback, await drawStill(target.manifest, target.atlasUrl, wanted.held))
    refuseGone()
    return host.exportPicture(dir, name, png)
  }
  if (wanted.what === 'livliv') {
    onDoing('packing')
    // One made before its character was had on the Market does not say so itself (./livliv/rights.ts).
    const made = /^livliv:([0-9a-f]{64})/.exec(String(target.manifest.sourceMasterAssetId))?.[1]
    if (made && await isHadOnMarket(host, made)) throw new Error('livliv-market-locked')
    const { bytes, report } = await exportFigureToLivLiv(target.manifest, target.atlasUrl, name)
    refuseGone()
    wanted.onReport?.(report)
    return host.exportLivLiv(dir, name, bytes)
  }
  let session: string | undefined
  try {
    if (wanted.frames) {
      onDoing({ recorded: 0 })
      session = await host.beginBundleFrames()
      await record(host, target, wanted.frames, session, refuseGone, onDoing)
    }
    onDoing('packing')
    const frames = session
    // From here the shell has them: it clears them away itself.
    session = undefined
    return await host.exportEngineBundle(target.id, dir, name, wanted.zip, frames)
  } finally {
    if (session) await host.cleanupBundleFrames(session).catch(() => {})
  }
}

/** Records the frames into the kept folder `session`. */
async function record(host: StudioHost, { manifest, playback, atlasUrl }: ExportTarget, frames: FrameChoice, session: string, refuseGone: () => void, onDoing: (doing: Doing) => void): Promise<void> {
  const rig = Array.isArray(manifest.bones) && Array.isArray(manifest.parts) ? manifest : undefined
  let recorded = 0
  const index = await recordFigureFrames(playback as never, atlasUrl, rig as never, {
    clips: clipsFor(playback, clipsOf(FIGURE_FRAME_CLIPS, frames)),
    fps: Number(frames.fps),
    width: Math.min(Number(frames.width), canvasOf(playback).width),
    onFrame: async (path, png) => {
      refuseGone()
      await host.writeBundleFrameFile(session, path, await signed(playback, png))
      recorded += 1
      onDoing({ recorded })
    },
  })
  refuseGone()
  await host.writeBundleFrameFile(session, 'index.json', new TextEncoder().encode(`${JSON.stringify(index, null, 2)}\n`))
  refuseGone()
}
