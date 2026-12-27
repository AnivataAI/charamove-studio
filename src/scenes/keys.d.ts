import type { Place } from './places.js'

export type KeyEase = 'soft' | 'crisp' | 'even' | 'hold'
/** What is so `at` a moment of the scene's own (f.time, s), and how it goes on from there to the next; soft where it is not said. */
export interface Key { at: number, value: number | string | Place, ease?: KeyEase }
export const EASES: readonly KeyEase[]
export function isKeyed(value: unknown): value is readonly Key[]
export function keyedAt<T = Key['value']>(keys: readonly Key[], time: number, as?: (value: Key['value']) => T): T
export function stepped<T>(value: T, whole?: boolean): T
export function keyedSum(keys: readonly Key[], time: number, made?: (value: number) => number): number
