// What is offered at the right, carried onto the timeline by the pointer instead of clicked: the playhead goes along
// under it, and where it is let go it is clicked, so that everything put at the playhead is put there.

import type { PointerEvent as Press } from 'react'

/** How far (CSS pixels) the pointer goes before a press is a carry. */
const BEGINS = 4

/** The rows of the timeline, while there are any. */
export interface Landing {
  /** Goes to the time under a point of the screen, which it gives; null where there is none. */
  over: (x: number, y: number) => number | null
  /** The row under a point where there is a time. */
  row: (x: number, y: number) => string | null
  /** It is over: `back` when nothing was put, to where the playhead was. */
  end: (back: boolean) => void
}
let landing: Landing | null = null
/** The rows there are, for what comes from outside the window. */
export const landingNow = () => landing
/** Has `rows` be where things are let go; what is returned ends that. */
export function lands(rows: Landing): () => void {
  landing = rows
  return () => { if (landing === rows) landing = null }
}

let begins: number | null = null
/** When what is clicked just now is to begin, if it was carried there: not at its fullest at the playhead, as else. */
export const carriedTo = () => begins

/** Let go where it was taken, a button is not clicked. */
function unclicked(): void {
  const not = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', not, true)
  setTimeout(() => window.removeEventListener('click', not, true))
}

/** For whatever holds buttons with `data-carry`. */
export function carry(event: Press<HTMLElement>): void {
  const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-carry]') : null
  if (!button || button.disabled || event.button !== 0 || event.ctrlKey || !landing) return
  const { pointerId, clientX, clientY } = event
  let shown: HTMLElement | null = null
  const move = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return
    // Let go where nothing told of it.
    if ((event.buttons & 1) === 0) return leave()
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
    window.removeEventListener('pointermove', move, true)
    window.removeEventListener('pointerup', up, true)
    window.removeEventListener('pointercancel', leave, true)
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
    const puts = at !== null && button.isConnected && !button.disabled
    landing?.end(!puts)
    if (!puts) return unclicked()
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
    if (event.key !== 'Escape') return
    leave()
    // It is still held down: what comes of letting go is no click either.
    const done = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return
      window.removeEventListener('pointerup', done, true)
      window.removeEventListener('pointercancel', done, true)
      if (event.type === 'pointerup') unclicked()
    }
    window.addEventListener('pointerup', done, true)
    window.addEventListener('pointercancel', done, true)
  }
  // Before whatever is under the pointer, which may keep it to itself.
  window.addEventListener('pointermove', move, true)
  window.addEventListener('pointerup', up, true)
  window.addEventListener('pointercancel', leave, true)
  window.addEventListener('blur', leave)
  window.addEventListener('keydown', key, true)
}
