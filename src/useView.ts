// Looking nearer at the figure: pinched or scrolled with ⌘ (Ctrl) she is nearer about the pointer, scrolled or pulled she is moved.

import type { RefObject } from 'react'
import type { View } from './zoom'
import { useEffect, useRef, useState } from 'react'
import { pulls } from './pulled'
import { WHOLE, within, ZOOM_STEP, zoomedAt } from './zoom'

/** What the web view of a Mac tells a pinch by. */
export interface Pinch extends UIEvent { scale: number, clientX: number, clientY: number }

export type Nearer = 'closer' | 'farther' | 'whole'

/** `area`: her place, moved with her. `whole`: her size when all of her is in sight. `pulled`: whether a press with the left button pulls her along, and nothing else. */
export function useView(area: RefObject<HTMLElement | null>, stands: boolean, whole: () => { width: number, height: number } | null, pulled: (event: PointerEvent) => boolean) {
  const [view, setView] = useState(WHOLE)
  const latest = useRef({ view, stands, whole, pulled })
  latest.current = { view, stands, whole, pulled }

  const put = useRef((next: (view: View) => View) => {
    const size = latest.current.whole()
    const box = area.current
    if (!size || !box) return
    const made = within(next(latest.current.view), size, { width: box.offsetWidth, height: box.offsetHeight }, latest.current.stands)
    // Several may come before the page is drawn anew: each goes on from the last.
    latest.current.view = made
    setView(made)
  }).current

  /** A client point, from where she grows about. */
  const from = (client: { clientX: number, clientY: number }) => {
    const box = area.current!.getBoundingClientRect()
    const { view, stands } = latest.current
    return { x: client.clientX - (box.left - view.x + box.width / 2), y: client.clientY - (box.top - view.y + (stands ? box.height / 2 : box.height)) }
  }

  useEffect(() => {
    const stage = area.current!.parentElement!
    // What floats over her scrolls itself.
    const floats = (event: Event) => event.target instanceof Element && event.target.closest('.float') !== null
    const wheel = (event: WheelEvent) => {
      if (floats(event)) return
      event.preventDefault()
      const step = event.deltaMode === 1 ? 16 : 1
      if (event.ctrlKey || event.metaKey) {
        // A pinch comes in small steps, a wheel's notch in one large one.
        const by = Math.max(-60, Math.min(60, event.deltaY * step))
        const at = from(event)
        put(view => zoomedAt(view, view.zoom * Math.exp(-by * 0.01), at))
      } else {
        put(view => ({ ...view, x: view.x - event.deltaX * step, y: view.y - event.deltaY * step }))
      }
    }
    let began = 1
    const pinch = (event: Event) => {
      event.preventDefault()
      const { type, scale, clientX, clientY } = event as Pinch
      if (type === 'gesturestart') began = latest.current.view.zoom
      const at = from({ clientX, clientY })
      put(view => zoomedAt(view, began * scale, at))
    }
    const pinches = ['gesturestart', 'gesturechange', 'gestureend']
    stage.addEventListener('wheel', wheel, { passive: false })
    for (const type of pinches) stage.addEventListener(type, pinch, { passive: false })
    const noMore = pulls(stage, {
      left: event => !floats(event) && latest.current.pulled(event),
      can: () => latest.current.view.zoom > 1,
      by: (x, y) => put(view => ({ ...view, x: view.x + x, y: view.y + y })),
    })
    // Her place is another size: she may be moved too far for it.
    const resized = new ResizeObserver(() => put(view => view))
    resized.observe(area.current!)
    return () => {
      stage.removeEventListener('wheel', wheel)
      for (const type of pinches) stage.removeEventListener(type, pinch)
      noMore()
      resized.disconnect()
    }
  }, [])

  /** Nearer or farther about the middle of what is in sight, or all of her; false when she is so already. */
  const look = (how: Nearer): boolean => {
    const { view, stands } = latest.current
    if (how === 'whole') put(() => WHOLE)
    else put(view => zoomedAt(view, how === 'closer' ? view.zoom * ZOOM_STEP : view.zoom / ZOOM_STEP, { x: 0, y: stands ? 0 : -area.current!.offsetHeight / 2 }))
    return latest.current.view !== view
  }
  return { view, look }
}
