// How a move comes, as a curve one draws: the time it takes goes across, how much of the move is there goes up.

import type { Curve, Ease } from './document.ts'

/** The curves that are the same as what is there to pick. */
export const CURVES: Record<Ease, Curve> = { soft: [1 / 3, 0, 2 / 3, 1], crisp: [1 / 3, 1, 2 / 3, 1], even: [1 / 3, 1 / 3, 2 / 3, 2 / 3] }

/** Between 0 and 1, by way of `a` and `b`. */
const along = (a: number, b: number, t: number) => ((1 + 3 * (a - b)) * t + 3 * (b - 2 * a)) * t * t + 3 * a * t

/** How much of the move is there, `x` of its time over: 0 at first and 1 at last, and between them maybe past either. */
export function curveAt([x1, y1, x2, y2]: Curve, x: number): number {
  if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1
  let [low, high] = [0, 1]
  for (let step = 0; step < 40; step += 1) {
    const middle = (low + high) / 2
    if (along(x1, x2, middle) < x) low = middle
    else high = middle
  }
  return along(y1, y2, (low + high) / 2)
}
