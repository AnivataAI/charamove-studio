// A piece taken out of a figure's package with the bones it swings by there, to be put on another
// (./newPiece.ts): by the user (./App.tsx) or an AI (animate/agentFigure.ts).

import type { Playback } from './edits'
import type { StudioHost, Taken } from './host'
import { Anime25DBasicDriving, Anime25DStage } from '@myriad-you/figure-player'
import { kept, MOST_CHAINS } from './chains.ts'
import { splitSwinging } from './newPiece.ts'

/**
 * Takes `target` out of package `id`, whose manifest is `manifest`. A piece split out of a garment swings by bones the
 * package does not have: the player works them out from what the piece is there (docs/format.md §5.10.1), and on
 * another figure it would only swing whole. They are asked of the player, and go with it.
 */
export async function takenWithBones(host: StudioHost, id: string, manifest: Record<string, unknown>, target: string): Promise<Taken> {
  const taken = await host.takePiece(id, target)
  const playback = manifest.anime25dPlayback as Playback
  const layers = taken.chains ? [] : splitSwinging(playback, target)
  if (layers.length === 0) return taken
  const atlasUrl = await host.atlasUrl(id)
  const driving = new Anime25DBasicDriving()
  let stage: Anime25DStage<never> | undefined
  try {
    stage = new Anime25DStage(document.createElement('canvas'), playback as never, manifest as never, driving as never, driving.shared as never)
    await stage.loadAtlas(atlasUrl)
    const chains = layers.flatMap(layer => kept(stage!.partChains(layer)?.rest ?? [])).slice(0, MOST_CHAINS)
    return { ...taken, chains: chains.length > 0 ? chains : null }
  } catch (error) {
    // Without a stage to ask, it comes as the package has it, and swings whole.
    console.error(error)
    return taken
  } finally {
    stage?.dispose()
    URL.revokeObjectURL(atlasUrl)
  }
}
