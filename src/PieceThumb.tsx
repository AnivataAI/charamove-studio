// A small picture of one piece. A changed colour is shown roughly (a CSS hue turn), as a list only
// needs to tell the pieces apart.

import type { Playback, Recolor } from './edits'
import type { Look } from './pictures'
import { useEffect, useRef, useState } from 'react'
import { lookOf, paintPiece } from './pictures'

export function PieceThumb({ playback, atlasUrl, layers, size = 28, recolor }: {
  playback: Playback
  atlasUrl: string
  layers: string[]
  /** CSS pixels, each way. */
  size?: number
  recolor?: Recolor
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let gone = false
    // An atlas that cannot be read is told by the stage; here the picture is only left out.
    if (canvas.current) paintPiece(canvas.current, playback, atlasUrl, layers, size, () => gone).catch(() => {})
    return () => { gone = true }
  }, [playback, atlasUrl, layers, size])

  const filter = recolor
    ? `hue-rotate(${recolor.hue}deg) saturate(${100 + recolor.saturation}%) brightness(${100 + recolor.lightness / 2}%)`
    : undefined
  return <canvas ref={canvas} style={{ width: size, height: size, filter }} aria-hidden />
}

/** Where a piece is on the figure, and its colour, once its pixels are read. */
export function useLook(playback: Playback | undefined, atlasUrl: string | undefined, layers: string[] | undefined): Look | null {
  const [found, setFound] = useState<{ layers: string[], look: Look | null } | null>(null)
  useEffect(() => {
    if (!playback || !atlasUrl || !layers) return
    let gone = false
    lookOf(playback, atlasUrl, layers).then(look => { if (!gone) setFound({ layers, look }) }, () => {})
    return () => { gone = true }
  }, [playback, atlasUrl, layers])
  return found && found.layers === layers ? found.look : null
}
