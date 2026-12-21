// The stage's foot, as tall as what is in it: the stage above it is told, so the figure stands clear.

import { useCallback, useRef } from 'react'

/** A ref for the foot: its height is its parent's `--drawer`. */
export function useDrawer() {
  const watching = useRef<ResizeObserver | null>(null)
  return useCallback((foot: HTMLElement | null) => {
    watching.current?.disconnect()
    if (!foot) return
    watching.current = new ResizeObserver(() => foot.parentElement?.style.setProperty('--drawer', `${foot.offsetHeight}px`))
    watching.current.observe(foot)
  }, [])
}
