// What a menu holds and where it opens. How it looks is in Menu.tsx.

import type { ReactNode } from 'react'
import type { Command } from './keys'

export interface Item {
  name: string
  /** Drawn before the name: whose it is. */
  mark?: ReactNode
  /** Its keys, shown beside it. */
  command?: Exclude<Command, 'nudge'>
  disabled?: boolean
  run: () => void
}

/** A line between two groups. */
export const LINE = 'line'
/** The items in order; those that mean nothing now are left out by being falsy. */
export type Items = readonly (Item | typeof LINE | false | null | undefined)[]

/** `items` without what is left out, and with lines only between two groups. */
export function tidied(items: Items): (Item | typeof LINE)[] {
  const kept: (Item | typeof LINE)[] = []
  for (const item of items) {
    if (!item || (item === LINE && (kept.length === 0 || kept.at(-1) === LINE))) continue
    kept.push(item)
  }
  if (kept.at(-1) === LINE) kept.pop()
  return kept
}

interface Size { width: number, height: number }
/** How near the window's edge it comes. */
const EDGE = 8

/** Where a menu of `size` opened at (`x`, `y`) has its corner: down and to the right, or the other way where there is no room. */
export function placed({ x, y }: { x: number, y: number }, size: Size, room: Size): { left: number, top: number } {
  const along = (at: number, long: number, all: number) => Math.max(EDGE, Math.min(at + long + EDGE > all && at - long >= EDGE ? at - long : at, all - long - EDGE))
  return { left: along(x, size.width, room.width), top: along(y, size.height, room.height) }
}
