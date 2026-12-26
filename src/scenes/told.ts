// What a scene tells once for all the time it is on, so that it is known at any moment without asking it: the same on
// the page and in a file. Until it was read there is nothing.

import type { Film, Scene, Segment } from '../animate/document.ts'
import { codeOf } from './code.ts'

/** So many times a second it is told; between it goes straight. */
export const EACH = 60
/** So many are remembered by their names, and of one segment by the codes its scene had. */
const [MOST, TRIED] = [200, 4]

const nameOf = ({ id }: Segment, scene: Scene) => `${id} ${codeOf(scene)}`

/** What was told, by the segment as it is and the code of its scene; and the last of each by its name, for while it is read again for how it is set now. */
export class Told<Each extends { told: Float32Array }> {
  private own = new WeakMap<Segment, Map<string, Each>>()
  private readonly last = new Map<string, Each>()
  /** Another number once something else is told. */
  turns = 0

  get any(): boolean {
    return this.last.size > 0
  }

  put(segment: Segment, scene: Scene, each: Each): void {
    const those = this.own.get(segment) ?? new Map<string, Each>()
    const code = codeOf(scene)
    const had = those.get(code)
    if (had && (had === each || (had.told.length === each.told.length && had.told.every((value, index) => value === each.told[index])))) return
    this.own.set(segment, those)
    this.turns += 1
    for (const [all, key, most] of [[those, code, TRIED], [this.last, nameOf(segment, scene), MOST]] as const) {
      all.delete(key)
      all.set(key, each)
      if (all.size > most) all.delete(all.keys().next().value!)
    }
  }

  of(film: Pick<Film, 'scenes'>, segment: Segment): Each | undefined {
    const scene = segment.kind === 'code' && this.any ? film.scenes?.[segment.scene!] : undefined
    return scene && (this.own.get(segment)?.get(codeOf(scene)) ?? this.last.get(nameOf(segment, scene)))
  }

  clear(): void {
    this.own = new WeakMap()
    this.last.clear()
    this.turns += 1
  }
}

/** What `told`, so many numbers (`many`) a time, says `into` seconds from its beginning. */
export function toldAt(told: Float32Array, many: number, into: number): number[] {
  const last = told.length / many - 1
  const at = Math.max(0, Math.min(last, into * EACH))
  const [a, b] = [Math.floor(at), Math.min(last, Math.floor(at) + 1)]
  return Array.from({ length: many }, (_, index) => told[a * many + index] + (told[b * many + index] - told[a * many + index]) * (at - a))
}
