// Which layer each saved picture is of: pieces of one garment are of one size, so a wrong file is not told by
// that, and drawing on one can outlast the program.

const KEY = 'studio-taken'
const KEPT = 200

interface Taken {
  base: string
  layer: string
  path: string
}

export function keepTaken(taken: Taken) {
  try {
    const others = all().filter(each => each.path !== taken.path)
    localStorage.setItem(KEY, JSON.stringify([...others, taken].slice(-KEPT)))
  } catch {
    // Not remembered: a wrong file is then not told.
  }
}

/** The layer the file at `path` was saved from; undefined when it is not known. */
export function layerOfFile(base: string, path: string): string | undefined {
  return all().find(each => each.base === base && each.path === path)?.layer
}

function all(): Taken[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter(each => ['base', 'layer', 'path'].every(key => typeof each?.[key] === 'string')) : []
  } catch {
    return []
  }
}
