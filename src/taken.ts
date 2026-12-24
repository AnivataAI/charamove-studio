// Which layer each saved picture is of: pieces of one garment are of one size, so a wrong file is not told by
// that, and drawing on one can outlast the program.

const KEY = 'studio-taken'
const KEPT = 400

interface Taken {
  base: string
  /** Empty for a picture to draw by, which is of no layer. */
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

/**
 * Which layer each of `paths` is of, told by where it was saved or, exported elsewhere since, by its name.
 * `twice`: layers with several files, none of them taken; `unknown`: the files of no layer here.
 */
export function layersOfFiles(base: string, paths: readonly string[], layers: readonly string[]): { found: Map<string, string>, twice: string[], unknown: string[] } {
  const own = all().filter(each => each.base === base)
  const files = new Map<string, string[]>()
  const unknown: string[] = []
  for (const path of paths) {
    const layer = (own.find(each => each.path === path) ?? own.findLast(each => fileOf(each.path) === fileOf(path)))?.layer
    if (layer !== undefined && layers.includes(layer)) files.set(layer, [...(files.get(layer) ?? []), path])
    else if (layer !== '') unknown.push(fileOf(path))
  }
  const several = [...files].filter(([, paths]) => paths.length > 1).map(([layer]) => layer)
  return { found: new Map([...files].flatMap(([layer, paths]) => (paths.length === 1 ? [[layer, paths[0]] as const] : []))), twice: several, unknown }
}

export const fileOf = (path: string) => path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1)

function all(): Taken[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter(each => ['base', 'layer', 'path'].every(key => typeof each?.[key] === 'string')) : []
  } catch {
    return []
  }
}
