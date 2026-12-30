// The moves LivLiv's player has of its own, as a film has them: small ones done once, there and back, that go along
// with whatever else she does. How each goes is the player's (acting.ts); here is what they are called, how long each
// takes and when it is at its fullest, as the player has it, which a test holds them to.

import { isOnce } from '../moves.ts'

interface Known {
  /** What the player calls it. */
  id: string
  /** How long it takes by itself, and when it is at its fullest, seconds. */
  seconds: number
  fullest: number
  /** Which way it goes as the player has it, −1 for the picture's left, where it may go either; the other is its mirror image. */
  way?: -1 | 1
}

/** Without those there are for every figure already: a nod, a wink, a sigh and the like. */
const KNOWN = {
  'perk': { id: 'perk', seconds: 1, fullest: 0.32, way: 1 },
  'lean-in': { id: 'lean', seconds: 2.2, fullest: 0.8, way: 1 },
  'fidget': { id: 'fidget', seconds: 2.6, fullest: 0.5, way: -1 },
  'turn-away': { id: 'turnAway', seconds: 2.8, fullest: 0.9, way: 1 },
  'blinks': { id: 'blinks', seconds: 1.2, fullest: 0.35 },
  'droop': { id: 'droop', seconds: 3.2, fullest: 1.4, way: 1 },
  'cast-down': { id: 'downcast', seconds: 2.6, fullest: 1, way: 1 },
  'huff': { id: 'huff', seconds: 2.2, fullest: 0.7, way: -1 },
  'glare': { id: 'glare', seconds: 2, fullest: 0.8 },
  'ponder': { id: 'ponder', seconds: 2.4, fullest: 1, way: -1 },
  'tremble': { id: 'tremble', seconds: 1.6, fullest: 0.8 },
  'bow': { id: 'bow', seconds: 2, fullest: 0.8 },
  'giggle': { id: 'laugh', seconds: 1.8, fullest: 0.5, way: 1 },
  'look-away': { id: 'lookAway', seconds: 2.4, fullest: 1, way: 1 },
  'come-closer': { id: 'approach', seconds: 2.4, fullest: 1 },
  'step-back': { id: 'stepBack', seconds: 2.4, fullest: 0.9 },
  'squint': { id: 'squint', seconds: 2.2, fullest: 0.9, way: 1 },
  'skeptical': { id: 'skeptical', seconds: 2, fullest: 0.8, way: -1 },
  'gasp': { id: 'gasp', seconds: 1.35, fullest: 0.3, way: -1 },
  'flinch': { id: 'flinch', seconds: 0.95, fullest: 0.2, way: 1 },
  'hop': { id: 'hop', seconds: 0.65, fullest: 0.4 },
} as const satisfies Record<string, Known>

export type Act = keyof typeof KNOWN
export const ACTS = Object.keys(KNOWN) as readonly Act[]
export const isAct = (kind: string | undefined): kind is Act => kind !== undefined && Object.hasOwn(KNOWN, kind)
export const actOf = (kind: Act): Known => KNOWN[kind]
/** Whether it may go either way. */
export const hasWay = (kind: string | undefined): boolean => isAct(kind) && actOf(kind).way !== undefined

/** What is done once, there and back, and added to whatever else she does: those every figure has, and these. */
export const isAdded = (kind: string | undefined): boolean => isOnce(kind) || isAct(kind)
