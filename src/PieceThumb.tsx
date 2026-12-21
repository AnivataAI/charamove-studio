// A small picture of one piece, in the colour it is changed to.

import type { Playback, Recolor } from './edits'
import type { Look } from './pictures'
import { useEffect, useRef, useState } from 'react'
import { recoloured } from './colour'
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
  /** Its pixels as the package has them. */
  const [drawn, setDrawn] = useState<ImageData | null>(null)

  useEffect(() => {
    let gone = false
    // An atlas that cannot be read is told by the stage; here the picture is only left out.
    if (canvas.current) paintPiece(canvas.current, playback, atlasUrl, layers, size, () => gone).then(drawn => { if (drawn && !gone) setDrawn(drawn) }, () => {})
    return () => { gone = true }
  }, [playback, atlasUrl, layers, size])

  useEffect(() => {
    if (!drawn) return
    const shown = new ImageData(new Uint8ClampedArray(drawn.data), drawn.width, drawn.height)
    const { data } = shown
    if (recolor) {
      for (let at = 0; at < data.length; at += 4) {
        if (data[at + 3] > 0) data.set(recoloured([data[at], data[at + 1], data[at + 2]], recolor), at)
      }
    }
    canvas.current?.getContext('2d')?.putImageData(shown, 0, 0)
  }, [drawn, recolor])

  return <canvas ref={canvas} style={{ width: size, height: size }} aria-hidden />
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
