// Drawing the pictures the draft's pieces are to be turned in (`Added.asks`, ./worn.ts). What a piece
// asks for is part of the draft, so every step back or forward says it whole; here it is drawn, and
// put in every step that asks for the same.

import type { Added } from './edits'
import type { StudioHost } from './host'
import type { Drawn } from './shape'
import { useCallback, useEffect, useRef } from 'react'
import { drawShape, shapeOf } from './shape'

/** How long (ms) the pieces must rest before a picture is drawn. */
const REST = 120

/** What is to be drawn for a piece, as one text; none when its picture is as it asks. */
export function wantOf(piece: Added): string | undefined {
  return piece.asks && JSON.stringify([shapeOf(piece).image, piece.asks.shape])
}

/**
 * Draws what `now()`'s pieces ask for once they rest; `finish` puts a picture in the draft, before it returns, in
 * whatever asks for it. Gives back what waits until all is drawn, and fails when one cannot be.
 */
export function useFinish(host: StudioHost, added: readonly Added[] | undefined, now: () => readonly Added[] | undefined, finish: (want: string, drawn: Drawn) => void, onError: (error: unknown) => void): () => Promise<void> {
  const latest = useRef({ now, finish, onError })
  latest.current = { now, finish, onError }
  const drawing = useRef(new Map<string, Promise<void>>())
  /** What could not be drawn, told once: tried again only when it is waited for. */
  const failed = useRef(new Set<string>())

  const draw = useCallback((want: string, shape: NonNullable<Added['asks']>['shape']) => {
    const before = drawing.current.get(want)
    if (before) return before
    const mine = drawShape(host, shape).then(drawn => latest.current.finish(want, drawn)).finally(() => drawing.current.delete(want))
    drawing.current.set(want, mine)
    return mine
  }, [host])

  useEffect(() => {
    const asking = (added ?? []).filter(piece => piece.asks && !failed.current.has(wantOf(piece)!))
    if (asking.length === 0) return
    const rested = setTimeout(() => {
      for (const piece of asking) {
        const want = wantOf(piece)!
        draw(want, piece.asks!.shape).catch(error => {
          if (failed.current.has(want)) return
          failed.current.add(want)
          latest.current.onError(error)
        })
      }
    }, REST)
    return () => clearTimeout(rested)
  }, [added, draw])

  return useCallback(async () => {
    for (;;) {
      const piece = latest.current.now()?.find(piece => piece.asks)
      if (!piece) return
      const want = wantOf(piece)!
      await draw(want, piece.asks!.shape)
      failed.current.delete(want)
    }
  }, [draw])
}
