// Project files (project_file.rs): which figures go with a film, and what is left to do once one was taken in.

import type { Copying, Figure, ProjectElsewhere, ProjectFigure, ProjectOpened, StudioHost } from './host.ts'
import { mergeFrom, sanitizeFrom } from './livliv/about.ts'
import { bringDraft } from './drafts.ts'

export const PROJECT_FILE = 'charaproj'
export const isProject = (path: string): boolean => path.toLowerCase().endsWith(`.${PROJECT_FILE}`)

/** A project's file, to be opened; another each time. */
export interface Given { path: string }

/** A figure as a film names it, wherever in the film that is. */
interface Named { key: string, package: string, name: string, from?: unknown }

/** The figures `value` names, not the characters of others'; or the characters of `kind`. */
function* namedFigures(value: unknown, kind?: 'livliv'): Generator<Named> {
  if (typeof value !== 'object' || value === null) return
  const named = value as Record<string, unknown>
  if (['key', 'package', 'name'].every(name => typeof named[name] === 'string') && named.kind === kind) yield named as unknown as Named
  for (const each of Object.values(value)) yield* namedFigures(each, kind)
}

const shownOf = ({ versions, shown }: Figure) => versions[shown ?? versions.length - 1]

/** The figures of `film` as they go with it: the versions it has of each, and the one she is shown as now. */
export function figuresOf(film: unknown, figures: readonly Figure[]): ProjectFigure[] {
  const wanted = new Map<string, { of: Figure | undefined, name: string, packages: Set<string> }>()
  for (const named of namedFigures(film)) {
    const has = figures.filter(({ versions }) => versions.includes(named.package))
    const of = has.find(({ key }) => key === named.key) ?? has[0]
    // One removed since is no figure here: there she is one of her own.
    const key = of?.key ?? named.package
    if (!wanted.has(key)) wanted.set(key, { of, name: of?.name ?? named.name, packages: new Set(of ? [shownOf(of)] : []) })
    wanted.get(key)!.packages.add(named.package)
  }
  return [...wanted].map(([key, { of, name, packages }]) => ({
    key, name, versions: of ? of.versions.filter(id => packages.has(id)) : [...packages], ...(of ? { shown: shownOf(of) } : {}),
  }))
}

/** `film` with its figures named as they are here. */
export function withFigures<T>(film: T, came: ProjectOpened['figures']): T {
  const told = structuredClone(film)
  for (const named of namedFigures(told)) {
    const has = came.filter(({ figure }) => figure.versions.includes(named.package))
    const her = has.find(({ key }) => key === named.key) ?? has[0]
    if (her) named.key = her.figure.key
  }
  return told
}

/** `film` with where the characters of `elsewhere`, which are not in the project's file, are to be had. */
export function withElsewhere<T>(film: T, elsewhere: readonly ProjectElsewhere[]): T {
  const came = new Map(elsewhere.map(({ hash, from }) => [hash, sanitizeFrom(from)]))
  const told = structuredClone(film)
  for (const named of namedFigures(told, 'livliv')) {
    const from = came.get(named.package)
    if (from) named.from = mergeFrom(sanitizeFrom(named.from), from)
  }
  return told
}

export interface ProjectTaken {
  figures: Figure[]
  film: object | null
  characters: string[]
  /** Those whose draft did not come: something else is unsaved on them here (`mine`), or there is no room. */
  draftsLeft: { figure: Figure, why: 'mine' | 'room' }[]
}

/** Takes in the project in the file at `path`: its figures are there then, with what was unsaved on them. */
export async function takeProject(host: StudioHost, path: string, how: Copying): Promise<ProjectTaken> {
  const { figures, film, characters, elsewhere = [] } = await host.openProject(path, how)
  const draftsLeft = figures.flatMap(({ figure, unsaved }) => {
    const why = unsaved && bringDraft(figure, unsaved.base, unsaved.draft)
    return why ? [{ figure, why }] : []
  })
  return { figures: figures.map(({ figure }) => figure), film: film === null ? null : withElsewhere(withFigures(JSON.parse(film) as object, figures), elsewhere), characters, draftsLeft }
}

/** The version of the studio that opens what `error` says is newer than this one; '' when it is not told, null when it is not that. */
export function newerBy(error: string): string | null {
  return /^(?:package-newer|project-newer(?::([\w.-]{1,32}))?)$/.exec(error)?.slice(1).map(version => version ?? '')[0] ?? null
}
