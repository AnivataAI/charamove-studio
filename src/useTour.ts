// Going through every pose, gesture, face and mouth in turn (./looking.ts), then a shake.

import type { Dispatch, SetStateAction } from 'react'
import type { Held } from './looking'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AT_REST } from './looking'

/** How long (ms) each is held. */
const EACH = 1100

/** `stops`: what is gone through. `on`: whether `figure` can be looked over now; when that ends mid-way, or another figure is opened, she is at rest again. */
export function useTour(stops: readonly Held[], on: boolean, figure: string | undefined, setHeld: Dispatch<SetStateAction<Held>>, shake: () => void) {
  /** Which of all is shown; null when not going through them. */
  const [at, setAt] = useState<number | null>(null)
  /** Whom it was started on. */
  const whom = useRef(figure)
  useEffect(() => {
    if (at === null) {
      whom.current = figure
      return
    }
    const rest = () => {
      setAt(null)
      setHeld(held => ({ ...AT_REST, wind: held.wind, light: held.light }))
    }
    if (!on || figure !== whom.current) return rest()
    if (at >= stops.length) {
      rest()
      return shake()
    }
    setHeld(held => ({ ...stops[at], wind: held.wind, light: held.light }))
    const wait = setTimeout(() => setAt(at + 1), EACH)
    return () => clearTimeout(wait)
  }, [at, stops, on, figure, setHeld, shake])
  /** Stops at the one shown, to look at it. */
  const stop = useCallback(() => setAt(null), [])
  const start = useCallback(() => setAt(0), [])
  return { at, start, stop }
}
