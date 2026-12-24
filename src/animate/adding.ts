// What a move is when it is put on the timeline and nothing more is said of it: how long and how far.

import type { Asked } from './commands.ts'
import type { Part } from './document.ts'

const USUAL: Record<Part, { duration: number, amount: number }> = {
  head: { duration: 1.6, amount: 0.5 },
  body: { duration: 2.4, amount: 0.5 },
  face: { duration: 2.4, amount: 0.8 },
  gaze: { duration: 1.2, amount: 0.8 },
  gesture: { duration: 2.4, amount: 1 },
  light: { duration: 4, amount: 1 },
}
const OWN: Record<string, Partial<Asked>> = {
  nod: { duration: 0.7, amount: 0.45 },
  shake: { duration: 1.1, amount: 0.4, repeat: 2 },
  sway: { duration: 4, amount: 0.4, repeat: 2 },
  blink: { duration: 0.2 },
  shut: { duration: 1.2, amount: 1 },
}

export function usual(part: Part, kind: string, start: number): Asked {
  return { row: 'her', part, kind, start, ...USUAL[part], ...OWN[kind] }
}
