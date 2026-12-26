export interface Letter { text: string, start: number, end: number }
export interface SaidLine { index: number, text: string, under: string | null, strong: boolean, start: number, end: number, /** Its letters go by the voice, not evenly. */ timed: boolean, letters: Letter[] }
/** What there is to know of the film around a scene, by the scene's own time (seconds). */
export interface Sheet {
  beats: number[]
  bars: { start: number, end: number, loud: number }[]
  inBar: number
  each: number
  /** So many values a second in what follows, from the scene's time 0 on. */
  rate: number
  loud: Uint8Array
  /** BANDS values each time. */
  bands: Uint8Array
  voice: Uint8Array
  lines: SaidLine[]
  /** Where words go beside whoever stands there, in the frame's units: the same all through the film. */
  rooms: Room[]
}
export interface Room { x: number, y: number, width: number, height: number, side: string }
export const BANDS: number
export function hashed(...keys: number[]): number
export function numbersFrom(seed: number): () => number
export function noised(x: number, y?: number, z?: number): number
export function beatAt(sheet: Pick<Sheet, 'beats' | 'bars' | 'inBar' | 'each'>, time: number): { known: boolean, index: number, since: number, phase: number, pulse: number, bar: number, inBar: number, barPhase: number, perBar: number, seconds: number, loud: number }
export function musicAt(sheet: Pick<Sheet, 'rate' | 'loud' | 'bands'>, time: number): { loud: number, low: number, mid: number, high: number, bands: number[] }
export function voiceAt(sheet: Pick<Sheet, 'rate' | 'voice'>, time: number): { loud: number }
export function lineAt(sheet: Pick<Sheet, 'lines'>, time: number): (SaidLine & { time: number, progress: number, letters: (Letter & { progress: number })[] }) | null
