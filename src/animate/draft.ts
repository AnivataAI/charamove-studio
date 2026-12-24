// The first draft of what she does, by the pauses in what she says: every phrase a way to hold her
// head and a face, blinks where one looks elsewhere, now and then a hand. Not on every word: one who
// talks moves little, and what does not change for a while is held, not left.

import type { Gestures } from '../looking.ts'
import type { Asked } from './commands.ts'
import type { Side } from './document.ts'
import { chances } from './sample.ts'

export interface Phrase { start: number, end: number, loud: number }

/** Heads that may follow one another: from side to side and back to the middle, never twice the same. */
const HEADS = ['tilt-left', 'turn-right', 'down-left', 'tilt-right', 'turn-left', 'up-right', 'down-right', 'up-left'] as const
/** So many phrases to a gesture. */
const GESTURE_EVERY = 8
/** A phrase longer than this is halved, for something to happen in it. */
const LONG = 6

export function draft(phrases: readonly Phrase[], { seconds, seed, lively, gestures }: { seconds: number, seed: number, lively: number, gestures: Gestures }): Asked[] {
  const chance = chances(seed)
  const pick = <T>(from: readonly T[]): T => from[Math.min(from.length - 1, Math.floor(chance() * from.length))]
  const between = (least: number, most: number) => least + (most - least) * chance()
  const far = (amount: number) => Math.round(Math.max(0, Math.min(1, amount * (0.4 + 0.6 * lively))) * 100) / 100
  const made: Asked[] = []
  const parts = phrases.flatMap(phrase => {
    const count = Math.max(1, Math.round((phrase.end - phrase.start) / LONG))
    const each = (phrase.end - phrase.start) / count
    return Array.from({ length: count }, (_, index) => ({ start: phrase.start + index * each, end: phrase.start + (index + 1) * each, loud: phrase.loud, first: index === 0 }))
  })
  if (parts.length === 0) return []
  const loudest = Math.max(...parts.map(({ loud }) => loud))
  const quietest = Math.min(...parts.map(({ loud }) => loud))
  let head = Math.floor(chance() * HEADS.length)
  let sinceGesture = GESTURE_EVERY - 2 - Math.floor(chance() * 2)
  const hands = (['L', 'R'] as Side[]).filter(side => gestures[side as 'L' | 'R'].length > 0)
  for (const [index, part] of parts.entries()) {
    const next = parts[index + 1]
    const strong = loudest - quietest > 2 ? (part.loud - quietest) / (loudest - quietest) : 0.5
    // She turns a little before she speaks; it lasts until the next, or until she has done.
    const start = Math.max(0, part.start - 0.15)
    const end = next && next.start - part.end < 1.5 ? Math.max(0, next.start - 0.15) : Math.min(seconds, part.end + 0.4)
    const duration = Math.max(0.6, end - start)
    // Straight again every third or so: always looking away is not talking to anyone.
    const straight = index % 3 === 2 && chance() < 0.8
    if (!straight) {
      head = (head + 1 + Math.floor(chance() * 2)) % HEADS.length
      const kind = HEADS[head]
      made.push({ row: 'her', part: 'head', kind, start, duration, amount: far(between(0.18, 0.3) + 0.08 * strong), fadeIn: Math.min(0.7, between(0.4, 0.6)), fadeOut: 0.6 })
      if (kind !== 'tilt-left' && kind !== 'tilt-right' && chance() < 0.6) made.push({ row: 'her', part: 'gaze', kind: kind.includes('left') ? 'left' : 'right', start: Math.max(0, start - 0.08), duration: Math.min(duration, between(0.6, 1.1)), amount: far(0.4) })
    } else if (duration > 1.2) {
      made.push({ row: 'her', part: 'head', kind: 'nod', start: Math.max(0, part.start - 0.1), duration: between(0.6, 0.8), amount: far(between(0.2, 0.32)) })
    }
    if (chance() < 0.35 + 0.3 * lively) made.push({ row: 'her', part: 'body', kind: strong > 0.65 ? pick(['forward', 'rise'] as const) : pick(['lean-left', 'lean-right'] as const), start, duration, amount: far(between(0.2, 0.35)), fadeIn: 0.8, fadeOut: 0.8 })
    // One face for as long as it is said, the quiet ones softer.
    const face = strong > 0.75 ? pick(['smile', 'smile', 'surprised'] as const) : strong < 0.25 ? pick(['shut', 'smile', 'blush'] as const) : 'smile'
    if (part.first || chance() < 0.4) {
      const shut = face === 'shut' && duration > 1.6 && duration < 3.2
      made.push({ row: 'her', part: 'face', kind: face === 'shut' && !shut ? 'smile' : face, start: start + 0.05, duration: Math.max(0.5, duration - (face === 'surprised' ? Math.max(0, duration - 1.4) : 0.05)), amount: shut ? 1 : far(face === 'surprised' ? 0.45 : between(0.4, 0.65)), fadeIn: 0.35, fadeOut: 0.4 })
    }
    if (index > 0 && chance() < 0.7) made.push({ row: 'her', part: 'face', kind: 'blink', start: Math.max(0, start - 0.05), duration: 0.2 })
    sinceGesture += 1
    if (hands.length > 0 && lively > 0.2 && sinceGesture >= GESTURE_EVERY / Math.max(0.5, lively) && duration > 1.6) {
      sinceGesture = 0
      const side = pick(hands)
      made.push({ row: 'her', part: 'gesture', kind: pick(gestures[side as 'L' | 'R']), side, start: Math.max(0, start + 0.1), duration: Math.min(duration, between(1.8, 3.2)), amount: 1 })
    }
  }
  const last = Math.max(0, seconds - 0.05)
  return made.filter(({ start }) => start < last).map(each => ({ ...each, duration: Math.max(0.05, Math.min(each.duration, seconds - each.start)) }))
}
