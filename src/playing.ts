// What the player says of the figure it draws: what of her moves, how far it lets her, and what a frame costs.

import type { Anime25DBasicDriving, Anime25DDebugSnapshot } from '@myriad-you/figure-player'

/** The stage, as far as it tells what it plays. */
export interface Playing {
  debugSnapshot: () => Anime25DDebugSnapshot
  /** `deviationOf` what drives her. */
  deviation: () => number
}

/**
 * How much of what she was to do in the last frame was held back, near the end of her range or past it: 1 is all of one
 * movement's reach, and several add up. Turns of the body and the moves of a single arm are held back uncounted. The
 * driving keeps it to itself: the stage's own snapshot is without it.
 */
export const deviationOf = (driving: Anime25DBasicDriving): number => driving['envelopeResult'].transferredEnergy

/** Per frame, as lately measured. */
interface Cost {
  /** Milliseconds: the whole frame, and in it the deforming and the handing over to the graphics. */
  frame: number
  deform: number
  upload: number
  vertices: number
  /** Vertices left as they were. */
  skipped: number
  kilobytes: number
  /** Not handed over again. */
  saved: number
  draws: number
}

export interface PlayingNow {
  layers: number
  hair: { strands: number, layers: number }
  eyes: { open: number, close: number }
  mouth: { open: number, close: number }
  canvas: { width: number, height: number }
  /** How far of the player's whole range she is let go, percent. */
  range: { pitch: number, torso: number, sleeve: number }
  /** `Playing.deviation`, percent. */
  deviation: number
  /** Null until a frame has been measured: it is measured only while looked at. */
  cost: Cost | null
}

export function playingNow(playing: Playing): PlayingNow {
  const of = playing.debugSnapshot()
  const percent = (part: number) => Math.round(part * 100)
  const kilobytes = (bytes: number) => Math.round(bytes / 1024)
  const { motionEnvelope: range, frameCost: cost } = of
  return {
    layers: of.layerCount,
    hair: { strands: of.strandCount, layers: of.hairLayerCount },
    eyes: { open: of.eyeOpenLayers, close: of.eyeCloseLayers },
    mouth: { open: of.mouthOpenLayers + of.mouthWideLayers + of.mouthRoundLayers + of.mouthNarrowLayers, close: of.mouthCloseLayers },
    canvas: { width: Math.round(of.canvas.width), height: Math.round(of.canvas.height) },
    range: { pitch: percent(range.pitchLimit), torso: percent(range.torsoLimit), sleeve: percent(range.armLimit) },
    deviation: percent(playing.deviation()),
    cost: cost.samples === 0
      ? null
      : {
          frame: cost.frameCpuMs,
          deform: cost.deformMs,
          upload: cost.uploadSubmitMs,
          vertices: Math.round(cost.deformedVertices),
          skipped: Math.round(cost.skippedVertices),
          kilobytes: kilobytes(cost.uploadedBytes),
          saved: kilobytes(cost.savedUploadBytes),
          draws: Math.round(cost.drawCalls),
        },
  }
}

/** Milliseconds, said. The desktop app's clock tells whole ones only, so what it finds to take none may take most of one. */
export function milliseconds(taken: number): string {
  return taken < 0.05 ? '< 1 ms' : `${taken.toFixed(1)} ms`
}
