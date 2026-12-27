/** How near (px) an edge what is dragged takes the rows along, and how fast (px/s) it does so at most. */
export const NEAR = 32
export const FASTEST = 1800
/** What was pressed near an edge is taken this much (px) further out before it goes along. */
const SLACK = 8

/**
 * How fast (px/s) the rows go along with the pointer at `x`, between the edges `left` and `right`: faster the further it is past where
 * that begins. What was `pressed` near an edge, and has not been away from it since, goes along only from a little outside of there.
 */
export function paceAt(x: number, left: number, right: number, pressed = (left + right) / 2): number {
  const [least, most] = [Math.min(left + NEAR, pressed - SLACK), Math.max(right - NEAR, pressed + SLACK)]
  const over = x > most ? x - most : x < least ? x - least : 0
  const share = Math.min(1, Math.abs(over) / (NEAR * 1.5))
  return Math.sign(over) * share * share * FASTEST
}

/**
 * How far a turn of the wheel takes the rows along the time, or null where it is not for that: with Shift always; without, on the
 * ruler, or where there are no more rows to go down to. What goes sideways by itself is left to the page.
 */
export function wheelAlong({ deltaX, deltaY, deltaMode, shiftKey }: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'deltaMode' | 'shiftKey'>, page: number, onRuler: boolean, hasMoreRows: boolean): number | null {
  if (Math.abs(deltaX) * 3 >= Math.abs(deltaY)) return null
  if (!shiftKey && !onRuler && hasMoreRows) return null
  return deltaY * (deltaMode === 1 ? 20 : deltaMode === 2 ? page : 1)
}

/** Takes `box` along while the pointer is held at an edge of it, `gutter` px of it on the left being no part of the time; `onMove` after each step. */
export class Along {
  /** From when a drag begins until it ends: nothing else is to move the box then. */
  held = false
  private frame = 0
  /** What was too little to go yet: a box goes by whole pixels in some systems. */
  private rest = 0
  private last = 0
  private x = 0
  private pressed: number | undefined
  private onMove = () => {}

  constructor(private readonly box: () => HTMLElement | null, private readonly gutter: number) {}

  /** A drag begins at `clientX`. */
  from(clientX: number): void {
    this.stop()
    this.held = true
    this.pressed = clientX
  }

  /** The pointer is at `clientX` now. */
  to(clientX: number, onMove: () => void): void {
    this.x = clientX
    this.onMove = onMove
    if (this.frame || this.pace() === 0) return
    this.last = performance.now()
    this.rest = 0
    this.frame = requestAnimationFrame(this.step)
  }

  stop(): void {
    this.held = false
    cancelAnimationFrame(this.frame)
    this.frame = 0
  }

  private pace(): number {
    const box = this.box()
    if (!box) return 0
    const { left } = box.getBoundingClientRect()
    const edges = [left + this.gutter, left + box.clientWidth] as const
    if (this.x >= edges[0] + NEAR && this.x <= edges[1] - NEAR) this.pressed = undefined
    return paceAt(this.x, ...edges, this.pressed)
  }

  private readonly step = (now: number) => {
    this.frame = 0
    const [box, pace] = [this.box(), this.pace()]
    if (!box || pace === 0) return
    const was = box.scrollLeft
    this.rest += pace * Math.min(0.05, Math.max(0, now - this.last) / 1000)
    this.last = now
    const by = Math.trunc(this.rest)
    this.rest -= by
    if (by !== 0) box.scrollLeft = was + by
    this.frame = requestAnimationFrame(this.step)
    if (box.scrollLeft !== was) this.onMove()
  }
}
