// The figure as she is held and lit (./looking.ts), drawn once, see-through, at the size she is painted.

import type { Playback } from './edits'
import type { Held } from './looking'
import type { Arms } from './worn'
import { Anime25DBasicDriving, Anime25DStage } from '@myriad-you/figure-player'
import { breathe } from './breathe.ts'
import { lightAtlasOf, shades } from './lightAtlas.ts'
import { facesOf, followed } from './faces.ts'
import { moveDrawings } from './drawings.ts'
import { driverOf, lightOf, shaken } from './looking.ts'
import { pngOf } from './png.ts'
import { aimMoved, NO_REACH } from './reach.ts'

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

/** The same, held in several ways one after another. `handsStill`: a raised hand is where it was drawn, and does not wave. */
export function drawFigures(manifest: Record<string, unknown>, atlasUrl: string, helds: readonly Held[], handsStill = false): Promise<HTMLCanvasElement[]> {
  return drawn(manifest, atlasUrl, helds, null, handsStill)
}

/** Her held as `held` and shaken once, `times` (seconds, in order) after it began: how what is on her swings. */
export function drawShaken(manifest: Record<string, unknown>, atlasUrl: string, held: Held, times: readonly number[]): Promise<HTMLCanvasElement[]> {
  return drawn(manifest, atlasUrl, times.map(() => held), times, false)
}

/** Her arms as she holds them in `held`, for what is worn on them to be put where it is seen; `done` lets her go. */
export async function armsHeld(manifest: Record<string, unknown>, atlasUrl: string, held: Held): Promise<{ arms: Arms, done: () => void }> {
  const playback = manifest.anime25dPlayback as Playback & { pixelCanvas: { width: number, height: number } }
  const driving = new Anime25DBasicDriving()
  const player = new Anime25DStage(document.createElement('canvas'), playback as never, manifest as never, driving, driving.shared)
  try {
    player.resize(playback.pixelCanvas.width, playback.pixelCanvas.height, 1)
    await player.loadAtlas(atlasUrl)
    driving.set({ ...driving.target, ...followed(playback, driverOf(held, facesOf(playback))), autoBlink: false, idleSway: false, breathing: false })
    let turn = performance.now()
    for (let clock = -SETTLE; clock < 0; clock += STEP) {
      player.tick(STEP)
      if (performance.now() - turn < AT_A_TIME) continue
      await breathe()
      turn = performance.now()
    }
    return { arms: player as unknown as Arms, done: () => player.dispose() }
  } catch (error) {
    player.dispose()
    throw error
  }
}

async function drawn(manifest: Record<string, unknown>, atlasUrl: string, helds: readonly Held[], times: readonly number[] | null, handsStill: boolean): Promise<HTMLCanvasElement[]> {
  const playback = manifest.anime25dPlayback as Playback & { pixelCanvas: { width: number, height: number } }
  const canvas = document.createElement('canvas')
  const driving = new Anime25DBasicDriving()
  const player = new Anime25DStage(canvas, playback as never, manifest as never, driving, driving.shared)
  try {
    player.resize(playback.pixelCanvas.width, playback.pixelCanvas.height, 1)
    await player.loadAtlas(atlasUrl)
    const all: HTMLCanvasElement[] = []
    const rest = { ...driving.target }
    let clock = -SETTLE
    for (const [index, held] of helds.entries()) {
      const light = lightOf(held)
      player.setLight(null, { immediate: true })
      // Held still: a picture is not to be caught in a blink or a breath.
      const still = { ...rest, ...followed(playback, driverOf(held, facesOf(playback))), autoBlink: false, idleSway: false, breathing: false }
      if (!times || index === 0) driving.set(still)
      // A drawn mouth gives way to one held in a shape.
      moveDrawings(driving, null, held.mouth === 'rest' ? 1 : 0)
      let turn = performance.now()
      if (!times) clock = -SETTLE
      // One clock through all of a shake: each moment is as far on from the last as it says.
      for (const to = times?.[index] ?? 0; clock < to - 1e-6; clock += STEP) {
        if (times && clock > -1e-6) driving.set(shaken(still, clock) ?? still)
        if (handsStill) {
          for (const side of ['L', 'R'] as const) {
            // Aimed, an arm goes up: only one that is held up.
            const own = held.gesture !== 'rest' && (held.hand === 'both' || held.hand === side) ? player.armGestureAim(side, held.gesture) : null
            player.aimArm(side, own ? aimMoved(own, NO_REACH) : null)
          }
        }
        player.tick(STEP)
        if (performance.now() - turn < AT_A_TIME) continue
        await breathe()
        turn = performance.now()
      }
      // Lit only for the last: light takes the longest to draw. Without its light atlas she is lit by her outline alone.
      if (shades(light)) player.setLightAtlas(await lightAtlasOf(playback, atlasUrl).catch(() => null))
      player.setLight(light, { immediate: true })
      player.tick(times ? 0 : STEP)
      // Copied before the page draws again: what a WebGL canvas shows is not kept after that.
      const copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      copy.getContext('2d')!.drawImage(canvas, 0, 0)
      all.push(copy)
    }
    return all
  } finally {
    player.dispose()
  }
}
