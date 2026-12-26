// The edge of a side panel, dragged to make it wider or narrower; both workspaces share how wide each is, and it is
// kept for next time. A narrower window takes room from both, down to the least (studio.css, .studio).

import type { PointerEvent } from 'react'
import { useRef, useSyncExternalStore } from 'react'
import { copy } from './copy'
import { dragged, keptWidths, LIMITS, type Side, type Widths } from './panelWidths'

const KEY = 'studio-panel-widths'
let widths: Widths = keptWidths((() => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
})())
const told = new Set<() => void>()

function show() {
  for (const side of ['left', 'right'] as const) document.documentElement.style.setProperty(`--${side}-panel`, `${widths[side]}px`)
}
show()

function set(next: Widths, keep: boolean) {
  widths = next
  show()
  told.forEach(tell => tell())
  if (!keep) return
  try {
    localStorage.setItem(KEY, JSON.stringify(widths))
  } catch {
    // Storage full or off: they are as usual next time.
  }
}

/** The widths of the window's three columns, as they are now. */
const columnsOf = (edge: HTMLElement) => getComputedStyle(edge.parentElement!).gridTemplateColumns.split(' ').map(Number.parseFloat) as [number, number, number]

export function PanelEdge({ side }: { side: Side }) {
  const { [side]: width } = useSyncExternalStore(tell => (told.add(tell), () => told.delete(tell)), () => widths)
  const from = useRef<{ x: number, widths: Widths, columns: [number, number, number], moved: boolean } | null>(null)
  const { least, most, usual } = LIMITS[side]
  const end = (event: PointerEvent) => {
    if (from.current?.moved) set(widths, true)
    from.current = null
    event.currentTarget.classList.remove('held')
  }
  return (
    <div
      className={`panel-edge ${side}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={copy.panelWidth[side]}
      aria-valuemin={least}
      aria-valuemax={most}
      aria-valuenow={width}
      tabIndex={0}
      // Dragged, it does not take the arrow keys from what they moved.
      onMouseDown={event => event.preventDefault()}
      onPointerDown={event => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        event.currentTarget.classList.add('held')
        from.current = { x: event.clientX, widths, columns: columnsOf(event.currentTarget), moved: false }
      }}
      onPointerMove={event => {
        const held = from.current
        if (!held) return
        const by = event.clientX - held.x
        held.moved ||= Math.abs(by) >= 3
        if (held.moved) set(dragged(side, held.widths, held.columns, by), false)
      }}
      onLostPointerCapture={end}
      onDoubleClick={() => set({ ...widths, [side]: usual }, true)}
      onKeyDown={event => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
        const by = event.key === 'ArrowLeft' ? -16 : event.key === 'ArrowRight' ? 16 : 0
        if (by === 0) return
        event.preventDefault()
        event.stopPropagation()
        set(dragged(side, widths, columnsOf(event.currentTarget), by), true)
      }}
    />
  )
}
