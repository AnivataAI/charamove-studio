// What is looked at pulled along by hand, as paper on a table: with the right button or the middle one anywhere on it,
// and with the left one where nothing else is dragged. A right click that goes nowhere is still for the menu.

import { isText } from './Menu'

/** How far (CSS pixels) the pointer goes before a press is a pull. */
const BEGINS = 4

export interface Pulled {
  /** Whether a press here with the left button may pull; the others always may. */
  left: (event: PointerEvent) => boolean
  /** Whether there is anything to pull now. */
  can: () => boolean
  /** Pulled so far since the last time. */
  by: (x: number, y: number) => void
}

/** Lets `box` be pulled; what is returned ends that. While it is, `box` has `data-pulled`. */
export function pulls(box: HTMLElement, { left, can, by }: Pulled): () => void {
  let held: { id: number, button: number, x: number, y: number, moved: boolean, menu: MouseEvent | null } | null = null
  /** Not told to what is under it: after a pull, whatever some systems ask for once it is let go. */
  const once = (type: string) => {
    const stop = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener(type, stop, true)
    setTimeout(() => window.removeEventListener(type, stop, true), type === 'click' ? 50 : 300)
  }
  const end = () => {
    held = null
    delete box.dataset.pulled
    window.removeEventListener('pointermove', move, true)
    window.removeEventListener('pointerup', up, true)
    window.removeEventListener('pointercancel', end, true)
    window.removeEventListener('blur', end)
  }
  const move = (event: PointerEvent) => {
    if (!held || event.pointerId !== held.id) return
    // Let go where nothing told of it.
    if ((event.buttons & [1, 4, 2][held.button]) === 0) return end()
    if (!held.moved) {
      if (Math.hypot(event.clientX - held.x, event.clientY - held.y) < BEGINS) return
      held.moved = true
      box.dataset.pulled = ''
      box.setPointerCapture(event.pointerId)
    }
    event.stopPropagation()
    by(event.clientX - held.x, event.clientY - held.y)
    held.x = event.clientX
    held.y = event.clientY
  }
  const up = (event: PointerEvent) => {
    if (!held || event.pointerId !== held.id) return
    const { moved, button, menu } = held
    end()
    if (moved) once(button === 0 ? 'click' : 'contextmenu')
    else if (menu) menu.target!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: menu.clientX, clientY: menu.clientY, button: 2 }))
  }
  const down = (event: PointerEvent) => {
    // There the web view's own menu comes, which only the system can ask for.
    if (event.button !== 0 && isText(event.target)) return
    if (held || event.button > 2 || !can() || (event.button === 0 && (event.ctrlKey || !left(event)))) return
    held = { id: event.pointerId, button: event.button, x: event.clientX, y: event.clientY, moved: false, menu: null }
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', end, true)
    window.addEventListener('blur', end)
  }
  const menu = (event: MouseEvent) => {
    // Some systems ask for it when the button goes down, others when it is let go: until then it may be a pull.
    if (held?.button !== 2) return
    event.preventDefault()
    event.stopPropagation()
    held.menu = event
  }
  /** The middle button is not for the system's own scrolling. */
  const own = (event: MouseEvent) => { if (event.button === 1 && held) event.preventDefault() }
  box.addEventListener('pointerdown', down)
  box.addEventListener('contextmenu', menu, true)
  box.addEventListener('mousedown', own)
  return () => {
    end()
    box.removeEventListener('pointerdown', down)
    box.removeEventListener('contextmenu', menu, true)
    box.removeEventListener('mousedown', own)
  }
}
