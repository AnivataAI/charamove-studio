// The figure as she is held and lit (./looking.ts), drawn once, see-through, at the size she is painted.

import type { Playback } from './edits'
import type { Held } from './looking'
import { FigurePlayer } from '@myriad-you/figure-player'
import { breathe } from './breathe.ts'
import { lightAtlasOf, shades } from './lightAtlas.ts'
import { driverOf, lightOf } from './looking.ts'
import { pngOf } from './png.ts'

/** How long (s) she is given to reach the pose, and what hangs to come to rest. */
const SETTLE = 5
const STEP = 1 / 30

export async function drawStill(manifest: Record<string, unknown>, atlasUrl: string, held: Held): Promise<Uint8Array> {
  return pngOf(await drawFigure(manifest, atlasUrl, held))
}

export async function drawFigure(manifest: Record<string, unknown>, atlasUrl: string, held: Held): Promise<HTMLCanvasElement> {
  const [drawn] = await drawFigures(manifest, atlasUrl, [held])
  return drawn
}

/** How long (ms) she is drawn at a time before the page has a go. */
const AT_A_TIME = 24

/** The same, held in several ways one after another. */
export async function drawFigures(manifest: Record<string, unknown>, atlasUrl: string, helds: readonly Held[]): Promise<HTMLCanvasElement[]> {
  const playback = manifest.anime25dPlayback as Playback & { pixelCanvas: { width: number, height: number } }
  const canvas = document.createElement('canvas')
  const player = new FigurePlayer(canvas, playback as never, manifest as never)
  try {
    player.resize(playback.pixelCanvas.width, playback.pixelCanvas.height, 1)
    await player.loadAtlas(atlasUrl)
    const all: HTMLCanvasElement[] = []
    const rest = player.get()
    for (const held of helds) {
      const light = lightOf(held)
      player.setLight(null, { immediate: true })
      // Held still: a picture is not to be caught in a blink or a breath.
      player.set({ ...rest, ...driverOf(held), autoBlink: false, idleSway: false, breathing: false })
      let turn = performance.now()
      for (let time = 0; time < SETTLE; time += STEP) {
        player.tick(STEP)
        if (performance.now() - turn < AT_A_TIME) continue
        await breathe()
        turn = performance.now()
      }
      // Lit only for the last: light takes the longest to draw. Without its light atlas she is lit by her outline alone.
      if (shades(light)) player.setLightAtlas(await lightAtlasOf(playback, atlasUrl).catch(() => null))
      player.setLight(light, { immediate: true })
      player.tick(STEP)
      // Copied before the page draws again: what a WebGL canvas shows is not kept after that.
      const drawn = document.createElement('canvas')
      drawn.width = canvas.width
      drawn.height = canvas.height
      drawn.getContext('2d')!.drawImage(canvas, 0, 0)
      all.push(drawn)
    }
    return all
  } finally {
    player.dispose()
  }
}
