// Drawing an added piece's picture again as it is made larger, turned or mirrored (./shape.ts): what
// is asked for stands at once in the panel, the picture and the draft follow. One place holds what
// is still to be drawn, so a save can wait for it and an undo can drop it.

import type { Drawn, Shape } from './shape'
import type { StudioHost } from './host'
import type { Put } from './worn'
import { useCallback, useMemo, useRef, useState } from 'react'
import { drawShape } from './shape'

/** How long (ms) a slider must rest before the picture is drawn. */
const REST = 120

export interface Asked {
  shape: Shape
  /** Which control asked, for the step to undo. */
  key?: string
  /** The change this drawing finishes: what it put in the draft, askew until its picture is drawn. It is no step of its own. */
  half?: Put
}

export interface Reshape {
  /** What is asked for and not drawn yet, by piece. */
  asked: Readonly<Record<string, Asked>>
  ask: (target: string, shape: Shape, key?: string, half?: Put) => void
  /** The piece has another id now: what was asked for it goes with it. */
  rename: (was: string, target: string) => void
  /** Drops what is not drawn yet, of one piece or of all. */
  forget: (target?: string) => void
  /** Until all that is asked for is drawn and in the draft; fails when one cannot be. */
  settle: () => Promise<void>
}

/** `put`: puts a piece's drawn picture in the draft, before it returns. */
export function useReshape(host: StudioHost, put: (target: string, drawn: Drawn, key?: string, half?: Put) => void, onError: (error: unknown) => void): Reshape {
  const [asked, setAsked] = useState<Record<string, Asked>>({})
  /** The latest asked for each piece: one drawn after it was replaced or dropped is not put. */
  const waiting = useRef(new Map<string, Asked & { done: Promise<void> }>())
  /** What went wrong with a drawing, for whoever waits for it. */
  const failed = useRef<unknown[]>([])
  const latest = useRef({ put, onError })
  latest.current = { put, onError }

  const show = useCallback(() => setAsked(Object.fromEntries([...waiting.current].map(([target, { shape, key, half }]) => [target, { shape, key, half }]))), [])

  const ask = useCallback((target: string, shape: Shape, key?: string, half?: Put) => {
    const mine: Asked & { done: Promise<void> } = { shape, key, half, done: Promise.resolve() }
    const current = () => waiting.current.get(target) === mine
    mine.done = (async () => {
      await new Promise(rested => setTimeout(rested, REST))
      if (!current()) return
      try {
        const drawn = await drawShape(host, shape)
        if (current()) latest.current.put(target, drawn, key, half)
      } catch (error) {
        if (current()) {
          failed.current.push(error)
          latest.current.onError(error)
        }
      }
      if (!current()) return
      waiting.current.delete(target)
      show()
    })()
    waiting.current.set(target, mine)
    show()
  }, [host, show])

  const rename = useCallback((was: string, target: string) => {
    const old = waiting.current.get(was)
    if (!old || was === target) return
    waiting.current.delete(was)
    ask(target, old.shape, old.key, old.half)
  }, [ask])

  const forget = useCallback((target?: string) => {
    if (target === undefined ? waiting.current.size === 0 : !waiting.current.has(target)) return
    if (target === undefined) waiting.current.clear()
    else waiting.current.delete(target)
    show()
  }, [show])

  const settle = useCallback(async () => {
    failed.current = []
    while (waiting.current.size > 0) await Promise.all([...waiting.current.values()].map(each => each.done))
    if (failed.current.length > 0) throw failed.current[0]
  }, [])

  return useMemo(() => ({ asked, ask, rename, forget, settle }), [asked, ask, rename, forget, settle])
}
