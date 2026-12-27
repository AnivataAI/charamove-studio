// What of the film's picture a scene works on (row `front`): it says so itself, in one plain line, so that it is known
// before it runs.

/**
 * `picture`: all that is under it. `before` and `after`: the film as it is seen on either side of the cut under it.
 * `behind`: what stands behind everyone alone; `people`: everyone alone, on nothing; `each`: that of each by themself,
 * on what is told of them; `parts`: which part of them is seen where, by colours (parts.ts).
 */
export const USES = ['picture', 'before', 'after', 'behind', 'people', 'each', 'parts'] as const
export type Use = (typeof USES)[number]

const LINE = /^[ \t]*export\s+const\s+uses\s*=\s*(\[[^\]]*\]|'[^']*'|"[^"]*")/m
const NONE: readonly Use[] = []
const known = new Map<string, readonly Use[]>()

/** What the scene of `code` works on; nothing for one that only draws. */
export function usesOf(code: string): readonly Use[] {
  let uses = known.get(code)
  if (uses) return uses
  const line = LINE.exec(code)?.[1]
  const named = (line?.match(/[\w$-]+/g) ?? []) as string[]
  uses = named.length > 0 ? USES.filter(use => named.includes(use)) : NONE
  if (known.size > 200) known.clear()
  known.set(code, uses)
  return uses
}

/** Whether `code` gives out something called `name`, as far as that can be read of it. */
const gives = (code: string, name: string) => new RegExp(`(?:^|[;}])[ \\t]*export\\s+(?:(?:async\\s+)?function\\s*\\*?\\s*|(?:const|let|var)\\s+(?:[^;]*,\\s*)?)${name}\\b`, 'm').test(code) || new RegExp(`\\bexport\\s*\\{[^}]*\\b${name}\\b`).test(code)
/** Whether a scene asks what a number of it came to: `f.sum`, or `sum` out of `f`. */
export const sums = (code: string): boolean => /\bf\s*\.\s*sum\b|\.\s*sum\s*\(|[{,]\s*sum\s*[,}:]/.test(code)
/** Whether something is set of a scene by a place in the picture, as far as its code says so plainly. */
export const hasPlaces = (code: string): boolean => /\btype['"`]?\s*:\s*['"`](?:point|area)['"`]/.test(code)
/** Whether a scene draws nothing: it moves the camera, or lights the figures. */
export const drawsNothing = (code: string): boolean => !gives(code, 'draw') && (gives(code, 'camera') || gives(code, 'light'))
/** Whether a scene lights the figures. */
export const givesLight = (code: string): boolean => gives(code, 'light')
/** Whether a scene takes the camera somewhere, and draws nothing. */
export const onlySteers = (code: string): boolean => gives(code, 'camera') && !gives(code, 'draw')
