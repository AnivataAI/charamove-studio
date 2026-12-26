// How wide the two side panels may be (PanelEdge.tsx).

export type Side = 'left' | 'right'
export type Widths = Readonly<Record<Side, number>>

/** The least here, and the middle's, are in studio.css too (.studio). */
export const LIMITS: Readonly<Record<Side, { least: number, usual: number, most: number }>> = {
  left: { least: 220, usual: 236, most: 420 },
  right: { least: 304, usual: 336, most: 560 },
}
/** What is left between them at least. */
export const MIDDLE = 400

const within = (side: Side, width: number) => Math.round(Math.min(LIMITS[side].most, Math.max(LIMITS[side].least, width)))

export function keptWidths(kept: string | null): Widths {
  let read: unknown
  try {
    read = JSON.parse(kept ?? '{}')
  } catch {
    read = null
  }
  const of = (side: Side) => {
    const width = (read as Partial<Widths> | null)?.[side]
    return typeof width === 'number' && Number.isFinite(width) ? within(side, width) : LIMITS[side].usual
  }
  return { left: of('left'), right: of('right') }
}

/**
 * The widths once the edge of the panel at `side` has gone `by` to the right; `columns`: the left one, the middle and
 * the right one as they were shown. The other panel stays as it is shown, or it would take the room that is given up.
 * With no room to go there, both are kept as they were.
 */
export function dragged(side: Side, widths: Widths, [left, middle, right]: readonly [number, number, number], by: number): Widths {
  const shown = { left, right }
  const other = side === 'left' ? 'right' : 'left'
  const width = within(side, Math.min(shown[side] + Math.max(0, middle - MIDDLE), shown[side] + (side === 'left' ? by : -by)))
  if (width === Math.round(shown[side])) return widths
  return { ...widths, [side]: width, [other]: shown[other] > 0 ? Math.min(widths[other], Math.round(shown[other])) : widths[other] }
}
