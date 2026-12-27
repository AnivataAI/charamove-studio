// Which place of a scene is being shown on the picture (ScenePlaces.tsx), as asked for beside it (ScenePanel.tsx).

export interface Placing { segment: string, key: string }
let now: Placing | null = null
const all = new Set<() => void>()
export const placing = (): Placing | null => now
export function place(what: Placing | null): void {
  now = what
  for (const tell of all) tell()
}
export function onPlacing(tell: () => void): () => void {
  all.add(tell)
  return () => { all.delete(tell) }
}
