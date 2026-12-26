// Reads a LivLiv character's file (.livliv, a ZIP). It comes from anyone: LivLiv's own reader holds it to so many
// files, so many bytes in all, and to paths within it, and its model to so many layers and images, before anything of
// it is drawn; here it is seen to that the pictures it names are there, and not too large once unpacked.

import type { KeyformFile, ModelDef } from '@livliv-dev/player/runtime'
import type { About } from './about.ts'
import { aboutOf } from './about.ts'
import { sizeOf } from './size.ts'

/** The most a file may be, bytes: as much as LivLiv's reader unpacks. As in src-tauri/src/characters.rs. */
export const MOST_BYTES = 256 * 1024 * 1024

/** The most a picture may have to a side, and all of them together, pixels: half a gigabyte once unpacked. */
export const LARGEST_SIDE = 8192
export const MOST_PIXELS = 128 * 1024 * 1024

export interface LivLivFile {
  /** What is in it, by path from the folder its model.json is in. */
  files: ReadonlyMap<string, Blob>
  /** Its model, checked, in one shape whichever version it was written in. */
  model: ModelDef
  keyforms: KeyformFile | undefined
  about: About
}

/** Why a file is not taken: it is no such character; it needs a newer player; it is too large; it is damaged. */
export class LivLivRefused extends Error {
  constructor(readonly code: 'not-one' | 'newer' | 'large' | 'broken', cause?: unknown) {
    super(`livliv-${code}`, { cause })
  }
}

const CODES: Record<string, LivLivRefused['code']> = { 'not-a-model': 'not-one', 'missing-file': 'not-one', 'newer-format': 'newer', 'missing-feature': 'newer', 'too-large': 'large' }
const refused = (error: unknown) => new LivLivRefused(CODES[(error as { code?: string }).code ?? ''] ?? 'broken', error)

/** What `layer` is drawn from, by path. */
export const picturesOf = ({ texture, frames = [], mask, talk, brow_tex, webp }: ModelDef['layers'][number]) =>
  [texture, ...frames, mask, talk, brow_tex].flatMap(path => (path ? [webp ? path.replace(/\.png$/, '.webp') : path] : []))

export async function readLivLiv(file: Blob): Promise<LivLivFile> {
  if (file.size > MOST_BYTES) throw new LivLivRefused('large')
  const [{ modelFiles, packageModelJson }, { readModel, LIMITS }] = await Promise.all([import('@livliv-dev/player'), import('@livliv-dev/player/runtime')])
  const all = await modelFiles(file).catch(error => { throw refused(error) })
  const at = packageModelJson(all.keys())
  if (at === undefined) throw new LivLivRefused('not-one')
  const within = at.slice(0, -'model.json'.length)
  const files = new Map([...all].flatMap(([path, blob]) => (path.startsWith(within) ? [[path.slice(within.length), blob] as const] : [])))
  const json = all.get(at)!
  if (json.size > LIMITS.modelJson) throw new LivLivRefused('large')
  let model: ModelDef
  try {
    model = readModel(JSON.parse(await json.text()))
  } catch (error) {
    throw error instanceof SyntaxError ? new LivLivRefused('not-one', error) : refused(error)
  }
  let pixels = 0
  for (const path of new Set(model.layers.flatMap(picturesOf))) {
    const size = await sizeOf(files.get(path) ?? new Blob())
    if (!size) throw new LivLivRefused('broken')
    pixels += size[0] * size[1]
    if (Math.max(...size) > LARGEST_SIDE || pixels > MOST_PIXELS) throw new LivLivRefused('large')
  }
  const turns = model.keyforms === undefined ? undefined : files.get(model.keyforms)
  // Without them it turns by its rig alone, as in LivLiv's player.
  const keyforms = turns && turns.size <= LIMITS.keyforms ? await turns.text().then(JSON.parse, () => undefined).catch(() => undefined) as KeyformFile | undefined : undefined
  return { files, model, keyforms, about: aboutOf(model) }
}
