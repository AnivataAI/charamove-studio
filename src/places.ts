// What rows do when some came or went: worked out apart from the page (motion.tsx plays it).

/** More than so many come or gone at once are another list, not a change to this one. */
const FEW = 3

/** How far off (px) each row that is still there was, and which are new; null when nothing is to be seen to move. */
export function moved<T>(before: ReadonlyMap<T, number>, now: ReadonlyMap<T, number>): { from: Map<T, number>, came: T[] } | null {
  const came = [...now.keys()].filter(row => !before.has(row))
  const gone = [...before.keys()].filter(row => !now.has(row)).length
  const stayed = [...now.keys()].filter(row => before.has(row))
  if (came.length > FEW || gone > FEW || (stayed.length === 0 && gone > 0)) return null
  const order = [...before.keys()].filter(row => now.has(row))
  // The same rows in the same order: something else grew, and they are where they are.
  if (came.length === 0 && gone === 0 && stayed.every((row, index) => row === order[index])) return null
  return { came, from: new Map(stayed.map(row => [row, before.get(row)! - now.get(row)!] as const).filter(([, by]) => by !== 0)) }
}
