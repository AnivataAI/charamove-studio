// One see-through picture of the figure as she is held (./looking.ts), at the size she is painted.

import type { Held } from './looking'
import { FigurePlayer } from '@myriad-you/figure-player'
import { driverOf } from './looking'
import { pngOf } from './png'

/** How long (s) she is given to reach the pose, and what hangs to come to rest. */
const SETTLE = 5
const STEP = 1 / 30

export async function drawStill(manifest: Record<string, unknown>, atlasUrl: string, held: Held): Promise<Uint8Array> {
  const playback = manifest.anime25dPlayback as { pixelCanvas: { width: number, height: number } }
  const canvas = document.createElement('canvas')
  const player = new FigurePlayer(canvas, playback as never, manifest as never)
  try {
    player.resize(playback.pixelCanvas.width, playback.pixelCanvas.height, 1)
    await player.loadAtlas(atlasUrl)
    // Held still: a picture is not to be caught in a blink or a breath.
    player.set({ ...driverOf(held), autoBlink: false, idleSway: false, breathing: false })
    for (let time = 0; time < SETTLE; time += STEP) player.tick(STEP)
    // Read before the page draws again: what a WebGL canvas shows is not kept after that.
    return pngOf(canvas)
  } finally {
    player.dispose()
  }
}
