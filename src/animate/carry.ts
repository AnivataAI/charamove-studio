// What is offered at the right, carried onto the timeline by the pointer instead of clicked: the playhead goes along
// under it, and where it is let go it is clicked, so that everything put at the playhead is put there.

import type { PointerEvent as Press } from 'react'

/** How far (CSS pixels) the pointer goes before a press is a carry. */
const BEGINS = 4

/** The rows of the timeline, while there are any. */
export interface Landing {
  /** Goes to the time under a point of the screen, which it gives; null where there is none. */
  over: (x: number, y: number) => number | null
  /** It is over: `back` when nothing was put, to where the playhead was. */
  end: (back: boolean) => void
}
let landing: Landing | null = null
/** Has `rows` be where things are let go; what is returned ends that. */
export function lands(rows: Landing): () => void {
  landing = rows
  return () => { if (landing === rows) landing = null }
}

let begins: number | null = null
/** When what is clicked just now is to begin, if it was carried there: not at its fullest at the playhead, as else. */
export const carriedTo = () => begins

/** For whatever holds buttons with `data-carry`. */
export function carry(event: Press<HTMLElement>): void {
  const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-carry]') : null
  if (!button || button.disabled || event.button !== 0 || !landing) return
  const { pointerId, clientX, clientY } = event
  let shown: HTMLElement | null = null
  const move = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return
    if (!shown) {
      if (Math.hypot(event.clientX - clientX, event.clientY - clientY) < BEGINS) return
      shown = document.createElement('div')
      shown.className = 'carried'
      shown.setAttribute('aria-hidden', 'true')
      shown.append(...[...button.childNodes].map(node => node.cloneNode(true)))
      document.body.append(shown)
      document.documentElement.dataset.carrying = ''
    }
    shown.style.translate = `${event.clientX}px ${event.clientY}px`
    shown.toggleAttribute('data-lands', (landing?.over(event.clientX, event.clientY) ?? null) !== null)
  }
  const end = () => {
    shown?.remove()
    delete document.documentElement.dataset.carrying
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', leave)
    window.removeEventListener('blur', leave)
    window.removeEventListener('keydown', key, true)
  }
  const leave = () => {
    end()
    if (shown) landing?.end(true)
  }
  const up = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return
    const at = shown ? landing?.over(event.clientX, event.clientY) ?? null : null
    end()
    if (!shown) return
    // Brought back to where it was taken, it is not clicked.
    const not = (event: Event) => {
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('click', not, true)
    setTimeout(() => window.removeEventListener('click', not, true))
    landing?.end(at === null)
    if (at === null || !button.isConnected) return
    window.removeEventListener('click', not, true)
    begins = at
    try {
      button.click()
    } finally {
      begins = null
    }
  }
  const key = (event: KeyboardEvent) => {
    if (!shown) return
    // No other key does anything meanwhile.
    event.preventDefault()
    event.stopPropagation()
    if (event.key === 'Escape') leave()
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', leave)
  window.addEventListener('blur', leave)
  window.addEventListener('keydown', key, true)
}
