// Whether a component is still on the page, for work that ends after an `await`.

import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'

/**
 * An effect that keeps `alive` true while its component is mounted. It sets it on every mount, not
 * only at first: React's StrictMode (in development) unmounts and mounts each component once more,
 * keeping its refs, and one only ever set false would stay so.
 */
export function trackAlive(alive: { current: boolean }): () => void {
  alive.current = true
  return () => { alive.current = false }
}

/** True until the component is gone. */
export function useAlive(): RefObject<boolean> {
  const alive = useRef(true)
  useEffect(() => trackAlive(alive), [])
  return alive
}
