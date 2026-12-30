// The moves CSS cannot make alone: what React took out is seen to go, the chosen one's ground goes to the next,
// panels slide, rows close up. The rules and the times are in motion.css.

import type { ComponentPropsWithRef, RefObject } from 'react'
import { useImperativeHandle, useLayoutEffect, useRef } from 'react'
import { moved } from './places'

/** Whether nothing is to move: asked for of the system, or nobody sees it. */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden

/** One of the times of motion.css, in ms. */
function lasts(name: '--come' | '--go' | '--move'): number {
  const said = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return Number.parseFloat(said) * (said.endsWith('ms') ? 1 : 1000)
}
const settling = (name: '--come' | '--move'): KeyframeAnimationOptions => ({ duration: lasts(name), easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })

/**
 * Puts `element`, taken out of the page by now, back into `place` where it was seen, for nothing but to be seen going:
 * it is the very one, with all that was drawn and typed in it, and nobody's any more.
 */
function putBack(element: HTMLElement, place: Element, seen: Seen): void {
  element.classList.add('leaving')
  element.inert = true
  // The figure's size comes of its canvas, watched no more: as it was.
  Object.assign(element.style, { gridArea: 'auto', inset: 'auto', margin: '0', maxWidth: 'none', maxHeight: 'none', width: seen.width, height: seen.height, left: '0px', top: '0px' })
  if (element instanceof HTMLDialogElement) {
    if (document.querySelector('dialog[open]')) element.classList.add('over')
    element.popover = 'manual'
    place.append(element)
    element.showPopover()
  } else {
    if (getComputedStyle(element).position !== 'fixed') element.style.position = 'absolute'
    place.append(element)
    if (getComputedStyle(element).position !== 'fixed') element.style.position = 'absolute'
  }
  const { left, top } = element.getBoundingClientRect()
  element.style.left = `${seen.left - left}px`
  element.style.top = `${seen.top - top}px`
  for (const [each, x, y] of seen.scrolled) each.scrollTo(x, y)
}

interface Seen { left: number, top: number, width: string, height: string, scrolled: [Element, number, number][] }

/** Where it is, and how far what is in it is scrolled. */
function seenNow(element: HTMLElement): Seen {
  const { left, top } = element.getBoundingClientRect()
  const scrolled = [element, ...element.querySelectorAll('*')].filter(each => each.scrollTop || each.scrollLeft).map(each => [each, each.scrollLeft, each.scrollTop] as [Element, number, number])
  // To the fraction: a pixel's part too narrow, its words would go on two lines.
  const { width, height } = getComputedStyle(element)
  return { left, top, width, height, scrolled }
}

/** Once it is taken out of the page it is seen to go, as motion.css has it go. */
export function useLeaving(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    return () => {
      // An older web view cannot put a sheet over everything without making it a sheet again.
      if (still() || (element instanceof HTMLDialogElement && !('showPopover' in element))) return
      // Over everything, it is nobody's; else in the nearest that is still there and that it can be placed by.
      const places: Element[] = []
      if (element instanceof HTMLDialogElement || element.classList.contains('menu-over')) places.push(document.body)
      else for (let place = element.offsetParent; place; place = (place as HTMLElement).offsetParent) places.push(place)
      // What is fixed to the window is placed by nothing.
      places.push(element.closest('.studio') ?? document.body)
      const seen = seenNow(element)
      // Not all there yet, it goes from there.
      const { opacity } = getComputedStyle(element)
      queueMicrotask(() => {
        const place = places.find(place => place.isConnected)
        // Still there: React only tried it out, or it was moved. Hidden: it went with all that is around it.
        if (element.isConnected || !place || getComputedStyle(place).visibility === 'hidden') return
        if (element instanceof HTMLDialogElement) element.close()
        putBack(element, place, seen)
        if (opacity !== '1') element.style.opacity = opacity
        // Not what goes round in it for ever.
        const all = element.getAnimations({ subtree: true }).filter(each => each.effect?.getComputedTiming().endTime !== Infinity)
        void Promise.allSettled(all.map(each => each.finished)).then(() => element.remove())
      })
    }
  }, [ref])
}

/** A box that is there for a while: how it comes is in motion.css by its class, and so is how it goes. */
export function Passing({ ref, ...rest }: ComponentPropsWithRef<'div'>) {
  const own = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => own.current!)
  useLeaving(own)
  return <div ref={own} {...rest} />
}

/** The ground of the one that is pressed in `strip` goes from the last one to it. */
export function useGround(strip: RefObject<HTMLElement | null>, value: string): void {
  const last = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const [was, now] = [last.current, strip.current?.querySelector<HTMLElement>(':scope > [aria-pressed="true"]') ?? null]
    last.current = now
    if (!was || !now || was === now || !was.isConnected || still()) return
    now.animate(
      [
        { left: `${was.offsetLeft - now.offsetLeft}px`, top: `${was.offsetTop - now.offsetTop}px`, width: `${was.offsetWidth}px`, height: `${was.offsetHeight}px` },
        { left: '0px', top: '0px', width: `${now.offsetWidth}px`, height: `${now.offsetHeight}px` },
      ],
      { ...settling('--move'), pseudoElement: '::before' },
    )
  }, [strip, value])
}

/** Rows of `list` go to their places when one came, went or was moved. */
export function useRows(list: RefObject<HTMLElement | null>): void {
  const places = useRef<Map<HTMLElement, number> | null>(null)
  // With whatever is drawn anew: where the rows were is known only from the last time.
  useLayoutEffect(() => {
    const before = places.current
    const rows = [...list.current?.children ?? []].filter((row): row is HTMLElement => row instanceof HTMLElement && !row.classList.contains('leaving'))
    const now = places.current = new Map(rows.map(row => [row, row.offsetTop]))
    const by = before && moved(before, now)
    if (!by || still()) return
    for (const [row, y] of by.from) row.animate({ transform: [`translateY(${y}px)`, 'none'] }, settling('--move'))
    for (const row of by.came) row.animate({ opacity: [0, 1] }, settling('--move'))
  })
}

/** A list whose rows go to their places. */
export function Rows({ ref, ...rest }: ComponentPropsWithRef<'ul'>) {
  const own = useRef<HTMLUListElement>(null)
  useImperativeHandle(ref, () => own.current!)
  useRows(own)
  return <ul ref={own} {...rest} />
}

type Way = 'left' | 'right'
const PANELS: Record<Way, string> = { left: ':scope > .library:not(.leaving)', right: ':scope > .panel:not(.leaving)' }
/** What is in the middle, and goes along with it. */
const MIDDLE = ':scope > .stage > *, :scope > .messages > *'
interface Before { studio: HTMLElement, panels: Record<Way, { element: HTMLElement, seen: Seen } | null>, middle: Map<Element, number> }

const middleOf = (element: Element) => {
  const { left, width } = element.getBoundingClientRect()
  return left + width / 2
}
let before: Before | null = null

/** Said right before a panel is folded or opened: how things are. */
export function panelsWillMove(): void {
  before = null
  const studio = document.querySelector<HTMLElement>('.studio:not([inert])')
  if (!studio || still()) return
  const panel = (way: Way) => {
    const element = studio.querySelector<HTMLElement>(PANELS[way])
    return element && { element, seen: seenNow(element) }
  }
  before = { studio, panels: { left: panel('left'), right: panel('right') }, middle: new Map([...studio.querySelectorAll(MIDDLE)].map(each => [each, middleOf(each)])) }
}

/** The panels slide in and out, and what is in the middle goes along. The room itself is given at once: the figure is laid out anew once, not at every step. */
export function usePanelsMoving(left: boolean, right: boolean): void {
  useLayoutEffect(() => {
    const was = before
    before = null
    if (!was?.studio.isConnected) return
    for (const way of ['left', 'right'] as const) {
      const now = was.studio.querySelector<HTMLElement>(PANELS[way])
      const out = way === 'left' ? 'translateX(-100%)' : 'translateX(100%)'
      const gone = was.panels[way]
      if (gone && !now) {
        gone.element.classList.add('slid')
        putBack(gone.element, was.studio, gone.seen)
        const slides = gone.element.animate({ transform: ['none', out] }, { ...settling('--move'), fill: 'forwards' })
        void slides.finished.catch(() => {}).then(() => gone.element.remove())
      } else if (now && !gone) {
        now.classList.add('arriving')
        const slides = now.animate({ transform: [out, 'none'] }, settling('--move'))
        void slides.finished.catch(() => {}).then(() => now.classList.remove('arriving'))
      }
    }
    // What goes along is not cut off where its room begins while it is on its way there.
    const stage = was.studio.querySelector<HTMLElement>(':scope > .stage')
    const going: Promise<unknown>[] = []
    for (const [each, x] of was.middle) {
      const by = each.isConnected ? x - middleOf(each) : 0
      if (Math.abs(by) >= 1) going.push(each.animate({ transform: [`translateX(${by}px)`, 'translateX(0px)'] }, { ...settling('--move'), composite: 'add' }).finished)
    }
    if (stage && going.length > 0) {
      const turn = String(Number(stage.dataset.shifting ?? 0) + 1)
      stage.dataset.shifting = turn
      void Promise.allSettled(going).then(() => {
        if (stage.dataset.shifting !== turn) return
        delete stage.dataset.shifting
        // Whoever measured on the way does it again.
        stage.dispatchEvent(new Event('shifted'))
      })
    }
  }, [left, right])
}

/** One workspace fades into the other: the one that was in front is over it until it is gone. Both have the same bar at the top, which stays. */
export function useFronts(front: string): void {
  const last = useRef(front)
  const studios = useRef<{ front: Element | null }>({ front: null })
  useLayoutEffect(() => {
    const was = studios.current.front
    const now = studios.current.front = document.querySelector('.studio:not([inert])')
    if (last.current === front) return
    last.current = front
    if (!was || was === now || still()) return
    was.animate({ opacity: [1, 0], visibility: ['visible', 'visible'], zIndex: [3, 3] }, { duration: lasts('--come'), easing: 'linear' })
  })
}

/** Does `change`, to the look of all of the page at once, and has it fade over where the web view can. */
export function fadeInto(change: () => void): void {
  if (still() || !('startViewTransition' in document)) return change()
  // Another change before it is over: that one is faded to instead.
  document.startViewTransition(change).ready.catch(() => {})
}
