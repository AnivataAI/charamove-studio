// Characters that others' players draw, LivLiv's (livliv/) and Catchlight's (catchlight/): what they come in, and
// what a film needs of one, whosever it is.

import type { Film } from './animate/document.ts'
import type { Can, Lack, Run } from './animate/figureRun.ts'
import type { ControlName } from './animate/motion.ts'
import type { About, Character, CharacterFrom } from './livliv/about.ts'
import type { TogglesAndFeel } from './livliv/toggles.ts'
import { LIVLIV, SHARED } from './animate/motion.ts'
import { aboutOf } from './livliv/about.ts'
import { ACTS } from './livliv/acts.ts'
import { mostFelt, ownFacesOf, togglesOf } from './livliv/toggles.ts'

export type Kind = NonNullable<NonNullable<Film['figure']>['kind']>

/** Whose they are, as they call themselves, and how their files end. As in src-tauri/src/characters.rs. */
export const MAKERS: Readonly<Record<Kind, { name: string, ending: string }>> = {
  livliv: { name: 'LivLiv', ending: 'livliv' },
  catchlight: { name: 'Catchlight', ending: 'clm' },
}
/** Every kind there is. */
export const KINDS = Object.keys(MAKERS) as Kind[]

/** Whose character is in the file at `path`, by how it ends. */
export const kindOfFile = (path: string): Kind | undefined => KINDS.find(kind => path.toLowerCase().endsWith(`.${MAKERS[kind].ending}`))

/** Which character a film calls `key`; null for what is a figure's. */
export function characterOf(key: string | undefined): { kind: Kind, hash: string } | null {
  const kind = KINDS.find(kind => key?.startsWith(`${kind}:`))
  return kind ? { kind, hash: key!.slice(kind.length + 1) } : null
}

/** What a film can have one of `kind` do that is not the same for all: the moves its player has of its own, and what curves move of it. */
export const ownTo = (kind: Kind): { acts: readonly string[], controls: readonly ControlName[] } => (kind === 'livliv' ? { acts: ACTS, controls: LIVLIV } : { acts: [], controls: SHARED })

/** What is kept of the character whose file this is: what it says of itself, and a small picture of it. `path`: its file's, or one by its name. */
export async function characterIn(file: ArrayBuffer | Opened, { hash, kind = 'livliv' }: { hash: string, kind?: Kind }, path: string, from?: CharacterFrom): Promise<Character> {
  const opened = file instanceof ArrayBuffer ? await openCharacter(kind, file) : file
  const { portraitIn } = await import('./livliv/portrait.ts')
  return { hash, ...(kind === 'livliv' ? {} : { kind }), about: opened.about(path), portrait: await portraitIn(opened.make), ...(from ? { from } : {}) }
}

/** What `path` calls it, for one whose file does not say. */
const calledIn = (path: string, kind: Kind) => path.split(/[/\\]/).pop()!.slice(0, -(MAKERS[kind].ending.length + 1)) || MAKERS[kind].name

/** One that was read, and can be drawn. */
export interface Opened {
  /** What it says of itself; `path`: where its file was. */
  about(path: string): About
  /** Has it drawn, `height` pixels high. */
  make(height?: number, chosen?: TogglesAndFeel): Promise<Run>
  /** It is drawn from head to foot; the faces of a film that are drawn for it whole; and what else it can do. */
  can(): Promise<Can & { whole: boolean, faces: readonly string[] }>
  /** Its own picture's size, and where one like it stands well in a film. */
  stands(): Promise<{ canvas: { width: number, height: number }, stand: Film['stand'] }>
}

/** Reads the file of one, and refuses what is none. */
export async function openCharacter(kind: Kind, bytes: ArrayBuffer): Promise<Opened> {
  if (kind === 'livliv') {
    const [{ readLivLiv }, { facesOf, isWhole, LivLivRun, roomOf, standFor, WITHOUT }] = await Promise.all([import('./livliv/read.ts'), import('./livliv/run.ts')])
    const file = await readLivLiv(new Blob([bytes]))
    return {
      about: () => file.about,
      make: (height, chosen) => LivLivRun.make(file, height, chosen),
      can: async () => ({ whole: isWhole(file), faces: [...facesOf(file)], own: ownFacesOf(file.model), toggles: togglesOf(file.model), felt: mostFelt(file.model.tuning), without: WITHOUT }),
      stands: async () => ({ canvas: roomOf(file), stand: standFor(file) }),
    }
  }
  const [{ readCatchlight }, { CatchlightRun, standFor }] = await Promise.all([import('./catchlight/read.ts'), import('./catchlight/run.ts')])
  const file = readCatchlight(bytes)
  // How it is made is known to its player alone: it is drawn once to be told.
  let seen: Promise<{ size: { width: number, height: number }, whole: boolean, without: readonly Lack[] }> | undefined
  const see = () => seen ??= CatchlightRun.make(file, 16).then((run) => {
    const { size, without, room: { whole } } = run
    run.dispose()
    return { size, without, whole }
  }).catch((error) => { seen = undefined; throw error })
  return {
    about: path => aboutOf({ name: calledIn(path, kind) }),
    make: height => CatchlightRun.make(file, height),
    // Its faces are the film's own: what there is of them is moved, none is drawn whole.
    can: async () => { const { whole, without } = await see(); return { whole, without, faces: [] } },
    stands: async () => { const known = await see(); return { canvas: known.size, stand: standFor(known) } },
  }
}
