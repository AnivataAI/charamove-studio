export type KeyEase = 'soft' | 'crisp' | 'even' | 'hold'
/** What is so `at` a moment of the scene's own (f.time, s), and how it goes on from there to the next; soft where it is not said. */
export interface Key { at: number, value: number | string, ease?: KeyEase }
export const EASES: readonly KeyEase[]
export function isKeyed(value: unknown): value is readonly Key[]
export function keyedAt(keys: readonly Key[], time: number): number | string
export function stepped<T>(value: T, min?: number, step?: number): T
export function keyedSum(keys: readonly Key[], time: number, made?: (value: number) => number): number
