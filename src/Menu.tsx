// The menu a right click opens, or a button: one at a time, for the whole window. The web
// view's own is only for text being typed or selected.

import type { DependencyList, MouseEvent as Press } from 'react'
import type { Items } from './menuItems'
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { Caps } from './controls'
import { LINE, placed, tidied } from './menuItems'
import { useLeaving } from './motion'

interface Opened {
  x: number
  y: number
  items: ReturnType<typeof tidied>
  /** What it is of: marked while it is open. */
  of: HTMLElement | SVGElement
  /** What had the keyboard. */
  had: Element | null
}

let opened: Opened | null = null
const told = new Set<() => void>()

function put(next: Opened | null) {
  delete opened?.of.dataset.menu
  opened = next
  if (next) next.of.dataset.menu = ''
  for (const tell of told) tell()
}

/** A right click, as the page or React tells of it. */
type Asked = Pick<MouseEvent, 'target' | 'clientX' | 'clientY' | 'preventDefault' | 'stopPropagation'>

/** Opens `items` of `of` where `event` was; nothing opens when there are none, or where text is. */
export function menuAt(event: Asked, items: Items, of: Element | EventTarget | null): void {
  if (isText(event.target)) return
  event.preventDefault()
  event.stopPropagation()
  const kept = tidied(items)
  if (kept.length === 0 || !(of instanceof HTMLElement || of instanceof SVGElement)) return
  // From the keyboard it may have no place: it opens on what has the keyboard then.
  const box = event.clientX || event.clientY ? null : of.getBoundingClientRect()
  put({ x: box ? box.left + 16 : event.clientX, y: box ? box.top + box.height / 2 : event.clientY, items: kept, of, had: document.activeElement })
}

/** Opens `items` under the button that was pressed. */
export function menuUnder(event: Press<HTMLElement>, items: Items): void {
  const box = event.currentTarget.getBoundingClientRect()
  const kept = tidied(items)
  if (kept.length > 0) put({ x: box.left, y: box.bottom + 4, items: kept, of: event.currentTarget, had: event.currentTarget })
}

/** Closes it; the keyboard goes back where it was. */
function close() {
  const had = opened?.had
  put(null)
  if (had instanceof HTMLElement && had.isConnected && had !== document.body) had.focus({ preventScroll: true })
}

/** What a menu offered is of what was there then: once one of `of` is another, it closes. */
export function useMenuOf(of: DependencyList): void {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => () => { if (opened) put(null) }, of)
}

/** What is coming up over everything: one there closes. */
export function useMenuEnds(): void {
  useLayoutEffect(() => { if (opened) put(null) }, [])
}

/** Whether the web view's own menu is of use at `target`: to copy and paste. */
export function isText(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest('textarea, input:not([type="range"], [type="checkbox"], [type="radio"], [type="color"])')) return true
  // WebKit has it under its own name alone.
  const { userSelect, webkitUserSelect } = getComputedStyle(target)
  return getSelection()?.isCollapsed === false && (userSelect || webkitUserSelect) === 'text'
}

export function MenuHost() {
  const menu = useSyncExternalStore(tell => { told.add(tell); return () => { told.delete(tell) } }, () => opened)
  useEffect(() => {
    const own = (event: MouseEvent) => { if (!isText(event.target)) event.preventDefault() }
    window.addEventListener('contextmenu', own)
    return () => window.removeEventListener('contextmenu', own)
  }, [])
  return menu && <Menu key={`${menu.x} ${menu.y}`} menu={menu} />
}

const OWN = ['Escape', 'Tab', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' ']

function Menu({ menu }: { menu: Opened }) {
  const over = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useLeaving(over)
  const go = (way: 1 | -1, from?: 'edge') => {
    const all = [...box.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    const now = from ? -1 : all.indexOf(document.activeElement as HTMLButtonElement)
    all[now < 0 ? (way === 1 ? 0 : all.length - 1) : (now + way + all.length) % all.length]?.focus()
  }
  useLayoutEffect(() => {
    const { offsetWidth: width, offsetHeight: height, style } = box.current!
    const { left, top } = placed(menu, { width, height }, { width: innerWidth, height: innerHeight })
    style.left = `${left}px`
    style.top = `${top}px`
    style.transformOrigin = `${menu.x - left}px ${menu.y - top}px`
    // Its own keys are the menu's from the start. Any other closes it, and does what it does without one: the menu
    // shows what some do.
    const press = (event: KeyboardEvent) => {
      if (['Meta', 'Control', 'Shift', 'Alt'].includes(event.key)) return
      if (event.metaKey || event.ctrlKey || event.altKey || !OWN.includes(event.key)) return close()
      event.stopPropagation()
      if (event.key === 'Escape' || event.key === 'Tab') close()
      else if (event.key === 'ArrowDown') go(1)
      else if (event.key === 'ArrowUp') go(-1)
      else if (event.key === 'Home') go(1, 'edge')
      else if (event.key === 'End') go(-1, 'edge')
      // What had the keyboard before does not have it now.
      else if (box.current!.contains(document.activeElement)) return
      event.preventDefault()
    }
    window.addEventListener('keydown', press, true)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    // While the click is still being told of, the focus does not move.
    const focus = setTimeout(() => { if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true }) })
    return () => {
      clearTimeout(focus)
      window.removeEventListener('keydown', press, true)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
    }
  }, [])
  return (
    <div
      ref={over}
      className="menu-over"
      onPointerDown={event => { if (event.target === event.currentTarget && event.button === 0) close() }}
      onContextMenu={event => {
        event.preventDefault()
        if (event.target !== event.currentTarget) return
        // Elsewhere: that one's opens in its place.
        const { clientX, clientY } = event
        flushSync(close)
        document.elementFromPoint(clientX, clientY)?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY, button: 2 }))
      }}
    >
      <div ref={box} className="float menu" role="menu" tabIndex={-1}>
        {menu.items.map((item, index) => item === LINE
          ? <hr key={index} />
          : (
              <button
                key={index}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onPointerEnter={event => event.currentTarget.focus({ preventScroll: true })}
                onPointerLeave={() => box.current?.focus({ preventScroll: true })}
                onClick={() => {
                  close()
                  item.run()
                }}
              >
                {item.mark && <span className="mark">{item.mark}</span>}
                <span>{item.name}</span>
                {item.command && <Caps command={item.command} />}
              </button>
            ))}
      </div>
    </div>
  )
}
