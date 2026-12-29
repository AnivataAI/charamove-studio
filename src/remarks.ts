// What the user marks in a picture for an AI to do: a place, a few words, and how she was held or when in the
// film it was. Kept on this computer by the figure or film it is of, until the user takes it away.

import type { Held } from './looking'
import { AT_REST, FINE_NAMES } from './looking.ts'
import { forgetPortraits } from './portraits.ts'

/** A place in a picture: shares of its width and height, 0 to 1. */
export interface Area { x: number, y: number, w: number, h: number }

export interface Remark {
  /** Its number, as the user sees it. */
  id: number
  words: string
  area: Area
  /** Of a figure: how she was held, and which of her pieces are there, the one with the most of it first. */
  held?: Held
  pieces?: readonly string[]
  /** Of a film: when, seconds. */
  at?: number
  /** Of a plan of the film and not of a place in it: which of its parts, or of all of it. */
  plan?: string | true
  /** Who did it and what they said of it; kept when the user asks for it again (`done` is gone then). */
  by?: string
  said?: string
  done?: true
}

interface Kept { next: number, all: readonly Remark[] }

export const REMARKED = 'studio-remarks:'
export const ofFigure = (key: string) => `figure:${key}`
export const ofFilm = (id: string) => `film:${id}`

const NONE: Kept = { next: 1, all: [] }
/** As they are, each the same object until it changes; also those that could not be written down. */
const read = new Map<string, Kept>()
const told = new Set<() => void>()

const isShare = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 1
const isRemark = (value: unknown): value is Remark => {
  const { id, words, area, at } = (value ?? {}) as Remark
  return Number.isInteger(id) && typeof words === 'string' && [area?.x, area?.y, area?.w, area?.h].every(isShare) && (at === undefined || Number.isFinite(at))
}

function kept(about: string): Kept {
  if (read.has(about)) return read.get(about)!
  let now = NONE
  try {
    const { next, all } = JSON.parse(localStorage.getItem(REMARKED + about) ?? 'null') as Kept ?? NONE
    const good = Array.isArray(all) ? all.filter(isRemark).map(remark => (remark.held ? { ...remark, held: { ...AT_REST, ...remark.held } } : remark)) : []
    now = { next: Math.max(1, Number(next) || 1, ...good.map(({ id }) => id + 1)), all: good }
  } catch {
    // What cannot be read is none.
  }
  read.set(about, now)
  return now
}

function keep(about: string, now: Kept) {
  read.set(about, now)
  for (const room of [() => {}, forgetPortraits]) {
    try {
      room()
      localStorage.setItem(REMARKED + about, JSON.stringify(now))
      break
    } catch {
      // It is there for as long as the window is open.
    }
  }
  for (const tell of told) tell()
}

export function onRemarks(tell: () => void): () => void {
  told.add(tell)
  return () => { told.delete(tell) }
}

/** All of what `about` names, in the order they were made. */
export const remarksOf = (about: string): readonly Remark[] => kept(about).all

/** Those still to be done. */
export const openRemarks = (about: string): readonly Remark[] => remarksOf(about).filter(({ done }) => !done)

/** Its number is never another's, also once it is taken away: an AI may still go by it. */
export function addRemark(about: string, remark: Omit<Remark, 'id'>): number {
  const { next, all } = kept(about)
  keep(about, { next: next + 1, all: [...all, { ...remark, id: next }] })
  return next
}

/** Changes the one numbered `id`; false when it is not there. */
export function changeRemark(about: string, id: number, change: Partial<Omit<Remark, 'id'>>): boolean {
  const { next, all } = kept(about)
  if (!all.some(remark => remark.id === id)) return false
  keep(about, { next, all: all.map(remark => (remark.id === id ? { ...remark, ...change } : remark)) })
  return true
}

export function dropRemarks(about: string, which: (remark: Remark) => boolean): void {
  const { next, all } = kept(about)
  if (all.some(which)) keep(about, { next, all: all.filter(remark => !which(remark)) })
}

/** All of what `about` names, which is gone. */
export function forgetRemarks(about: string): void {
  localStorage.removeItem(REMARKED + about)
  read.delete(about)
  for (const tell of told) tell()
}

/** The box dragged from `a` to `b`, shares of the picture, as far as it is in it. */
export function areaOf(a: { x: number, y: number }, b: { x: number, y: number }): Area {
  const inside = (value: number) => Math.min(1, Math.max(0, value))
  const [left, right] = [inside(Math.min(a.x, b.x)), inside(Math.max(a.x, b.x))]
  const [top, bottom] = [inside(Math.min(a.y, b.y)), inside(Math.max(a.y, b.y))]
  return { x: left, y: top, w: right - left, h: bottom - top }
}

/** In pixels of a picture of `size`. */
export const boxIn = ({ x, y, w, h }: Area, size: { width: number, height: number }) => ({
  x: Math.round(x * size.width), y: Math.round(y * size.height), width: Math.max(1, Math.round(w * size.width)), height: Math.max(1, Math.round(h * size.height)),
})

/** Whether she is held as she was then. */
export function heldAlike(a: Held, b: Held): boolean {
  const near = (one = 0, other = 0) => Math.abs(one - other) < 0.02
  const hands = a.gesture === b.gesture && (a.gesture === 'rest' || a.hand === b.hand)
  return hands && a.face === b.face && a.sign === b.sign && a.mouth === b.mouth && near(a.headYaw, b.headYaw) && near(a.headPitch, b.headPitch) && near(a.headRoll, b.headRoll) && (a.lids ?? -1) === (b.lids ?? -1) && FINE_NAMES.every(name => (a.fine?.[name] === undefined) === (b.fine?.[name] === undefined) && near(a.fine?.[name], b.fine?.[name]))
}

/** How many places across and down a box is looked at for what is there. */
const LOOKED = 7

/** What is in a box, the most of it first: `at` tells it of a point, shares of the box. */
export function thereIn(at: (x: number, y: number) => string | null): string[] {
  const seen = new Map<string, number>()
  for (let down = 0; down < LOOKED; down += 1) {
    for (let across = 0; across < LOOKED; across += 1) {
      const there = at((across + 0.5) / LOOKED, (down + 0.5) / LOOKED)
      if (there !== null) seen.set(there, (seen.get(there) ?? 0) + 1)
    }
  }
  return [...seen].sort(([, a], [, b]) => b - a).slice(0, 8).map(([name]) => name)
}
