// The places the user has marked in a picture (../remarks.ts), as an AI is told of them, and what it says when
// one is done.

import type { Remark } from '../remarks.ts'
import type { By } from './filmStore.ts'
import { boxIn, changeRemark, openRemarks, remarksOf } from '../remarks.ts'
import { NotDone } from './notDone.ts'

/** So many are told of at once. */
const MOST = 30

/** The words of each as an AI was last told of them, by what it is of and its number. */
const read = new Map<string, string>()

/** Those of `which` still to be done, for what an AI reads of what `about` names, a picture of `size`; nothing when there are none. */
export function remarksTold(about: string, size: { width: number, height: number }, more: (remark: Remark) => Record<string, unknown>, which: (remark: Remark) => boolean = () => true): Record<string, unknown> {
  const open = openRemarks(about).filter(which)
  if (open.length === 0) return {}
  for (const { id, words } of open.slice(0, MOST)) read.set(`${about} ${id}`, words)
  return {
    remarks: open.slice(0, MOST).map(remark => ({ id: remark.id, words: remark.words, ...boxIn(remark.area, size), ...more(remark), ...(remark.by ? { asked_again: { done_by: remark.by, said: remark.said ?? '' } } : {}) })),
    ...(open.length > MOST ? { remarks_left_out: open.length - MOST } : {}),
  }
}

/** The one numbered `id`. */
export function remarkOf(about: string, id: number): Remark {
  const remark = remarksOf(about).find(remark => remark.id === id)
  if (!remark) throw new NotDone('not_found', `There is no remark ${id}: the user may have taken it away. Read again which there are.`)
  return remark
}

/** Marks one as done, for the user to see what became of it; tells how many are left. */
export function finishRemark(about: string, id: number, said: string, by: By): Record<string, unknown> {
  const { words } = remarkOf(about, id)
  const before = read.get(`${about} ${id}`)
  read.set(`${about} ${id}`, words)
  if (before !== undefined && before !== words) throw new NotDone('changed_meanwhile', `The user has changed what remark ${id} says: “${words}”. It is still open.`)
  changeRemark(about, id, { done: true, by: by.name ?? 'AI', said: said.trim() })
  return { left: openRemarks(about).map(({ id }) => id) }
}

/** A box round `box`, with as much again of what is about it, for its place to be told; within a picture of `size`. */
export function aboutBox({ x, y, width, height }: { x: number, y: number, width: number, height: number }, size: { width: number, height: number }): { x: number, y: number, width: number, height: number } {
  const [least, most] = [Math.min(size.width, size.height) / 3, Math.max(size.width, size.height)]
  const side = Math.min(most, Math.max(least, Math.max(width, height) * 2))
  const [wide, high] = [Math.min(size.width, Math.max(side, width)), Math.min(size.height, Math.max(side, height))]
  const within = (middle: number, own: number, whole: number) => Math.max(0, Math.min(whole - own, middle - own / 2))
  return { x: within(x + width / 2, wide, size.width), y: within(y + height / 2, high, size.height), width: wide, height: high }
}
