// What a layer held when its picture was saved to be drawn over: that can outlast the program, and by then
// the layer may hold something else.

const KEY = 'studio-taken'
const KEPT = 200

interface Taken {
  base: string
  layer: string
  path: string
  /** The fingerprint of what the layer held. */
  of: string
}

export function keepTaken(taken: Taken) {
  try {
    const others = all().filter(each => each.path !== taken.path)
    localStorage.setItem(KEY, JSON.stringify([...others, taken].slice(-KEPT)))
  } catch {
    // Not remembered: what is put back is then not checked.
  }
}

/** What the layer held when the file at `path` was saved; for a file of another name, when the last one was. Undefined when none is known. */
export function takenOf(base: string, layer: string, path: string): string | undefined {
  const own = all().filter(each => each.base === base && each.layer === layer)
  return (own.find(each => each.path === path) ?? own.at(-1))?.of
}

/** The layer the file at `path` was saved from; undefined when it is not known. Pieces of one garment are of one size, so a wrong file is not told by that. */
export function layerOfFile(base: string, path: string): string | undefined {
  return all().find(each => each.base === base && each.path === path)?.layer
}

function all(): Taken[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter(each => ['base', 'layer', 'path', 'of'].every(key => typeof each?.[key] === 'string')) : []
  } catch {
    return []
  }
}
