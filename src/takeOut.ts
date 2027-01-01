// A piece taken out of a figure's package with the bones it swings by there, to be put on another
// (./newPiece.ts): by the user (./App.tsx) or an AI (animate/agentFigure.ts).

import type { Chain } from './chains'
import type { Playback } from './edits'
import type { StudioHost, Taken } from './host'
import { Anime25DBasicDriving, Anime25DStage } from '@charamove/player'
import { armless } from './binding.ts'
import { kept, MOST_CHAINS } from './chains.ts'
import { mayTake } from './livliv/take.ts'
import { layersToAsk } from './newPiece.ts'

/**
 * Takes `target` out of package `id`, whose manifest is `manifest`, for the figure whose manifest is `onto`; refused
 * (`livliv-stays-on`) where it may not go there. A piece split out of a garment swings by bones the
 * package does not have: the player works them out from what the piece is there (docs/format.md §5.10.1), and on
 * another figure it would only swing whole. They are asked of the player, and go with it. `whole`: they could not be.
 */
export async function takenWithBones(host: StudioHost, id: string, manifest: Record<string, unknown>, target: string, onto: Record<string, unknown>): Promise<Taken & { whole?: boolean }> {
  if (!await mayTake(host, manifest, onto)) throw new Error('livliv-stays-on')
  const taken = await host.takePiece(id, target)
  const layers = layersToAsk(manifest.anime25dPlayback as Playback, target)
  if (layers.length === 0) return taken
  try {
    const own = await swungBy(host, id, manifest, layers)
    const chains = layers.flatMap(layer => own.get(layer) ?? []).slice(0, MOST_CHAINS)
    return chains.length > 0 ? { ...taken, chains } : taken
  } catch (error) {
    console.error(error)
    return { ...taken, whole: !taken.chains }
  }
}

/** The bones the player swings each of `layers` of package `id` by, those it works out for itself too. */
export async function swungBy(host: StudioHost, id: string, manifest: Record<string, unknown>, layers: readonly string[]): Promise<Map<string, Chain[]>> {
  const playback = armless(manifest.anime25dPlayback as Playback)
  const atlasUrl = await host.atlasUrl(id)
  const driving = new Anime25DBasicDriving()
  let stage: Anime25DStage<never> | undefined
  try {
    stage = new Anime25DStage(document.createElement('canvas'), playback as never, { ...manifest, anime25dPlayback: playback } as never, driving as never, driving.shared as never)
    await stage.loadAtlas(atlasUrl)
    return new Map(layers.map(layer => [layer, kept(stage!.partChains(layer)?.rest ?? [])]))
  } finally {
    stage?.dispose()
    URL.revokeObjectURL(atlasUrl)
  }
}
