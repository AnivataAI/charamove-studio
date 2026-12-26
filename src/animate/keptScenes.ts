// The scenes the user keeps on this computer (../scenes/kept.ts): which there are, one more, one less, and one as a
// file. Each has a small picture of itself, drawn over a picture that is always the same: nobody's figure goes with it.

import type { Bench } from './bench.ts'
import type { Film, Segment } from './document.ts'
import type { StudioHost } from '../host.ts'
import type { KeptScene } from '../scenes/kept.ts'
import { cardFor } from '../scenes/card.ts'
import { fromFile, isSame, keptOf, readKept, SCENE_FILE, written } from '../scenes/kept.ts'
import { rowFor } from '../scenes/ready.ts'
import { paramsOf, Scenes } from '../scenes/scenes.ts'
import { usesOf } from '../scenes/uses.ts'
import { newFilm } from './document.ts'

export interface Kept { id: string, scene: KeptScene }

/** How large (px) the small picture is, and how large what it is made from. */
const [WIDE, HIGH] = [288, 162]
const DRAWN = 540
/** So far (s) into it one is looked at, where it is long enough; a transition on its way, where one that hides all does not yet. */
const INTO = 6

export class KeptScenes {
  /** The one kept last first; null until they were read. */
  all: readonly Kept[] | null = null
  private readonly told = new Set<() => void>()
  private reading: Promise<readonly Kept[]> | null = null

  constructor(private readonly host: Pick<StudioHost, 'keptScenes' | 'keepScene' | 'removeScene' | 'sceneText' | 'beginFile' | 'writeFile' | 'endFile'>, private readonly bench: Pick<Bench, 'sounds' | 'pictures'>) {}

  readonly subscribe = (tell: () => void) => {
    this.told.add(tell)
    return () => { this.told.delete(tell) }
  }

  readonly snapshot = () => this.all

  /** Those there are, looked for once. */
  async read(): Promise<readonly Kept[]> {
    return this.all ?? await (this.reading ??= this.list().catch(error => {
      this.reading = null
      throw error
    }))
  }

  private async list(): Promise<readonly Kept[]> {
    this.all = (await this.host.keptScenes()).flatMap(({ id, scene }) => { try { return [{ id, scene: readKept(scene) }] } catch { return [] } })
    for (const tell of this.told) tell()
    return this.all
  }

  /** The one there is that is the same as `scene`. */
  had(scene: KeptScene): Kept | undefined {
    return this.all?.find(kept => isSame(kept.scene, scene))
  }

  /** Keeps the scene on `segment` as it is set there. */
  async keep(film: Film, segment: Segment): Promise<Kept> {
    return this.add(keptOf(film, segment, await paramsOf(film.scenes![segment.scene!])), { film, segment })
  }

  /** Takes in the scene in the file at `path`. */
  async take(path: string): Promise<Kept> {
    return this.add(fromFile(await this.host.sceneText(path), path.split(/[\\/]/).pop()!))
  }

  private async add(scene: KeptScene, at?: { film: Film, segment: Segment }): Promise<Kept> {
    await this.read()
    const had = this.had(scene)
    if (had) return had
    const picture = scene.picture ?? await this.pictureOf(scene, at)
    // It may have been kept while that was drawn.
    const meanwhile = this.had(scene)
    if (meanwhile) return meanwhile
    const id = await this.host.keepScene(written({ ...scene, ...(picture ? { picture } : {}) }))
    return (await this.list()).find(kept => kept.id === id)!
  }

  /** Keeps one again that was taken off. */
  back(scene: KeptScene): Promise<Kept> {
    return this.add(scene)
  }

  async remove(id: string): Promise<void> {
    await this.host.removeScene(id)
    await this.list()
  }

  /** Writes one as a file in `dir`; gives where. */
  async write(scene: KeptScene, dir: string): Promise<string> {
    const session = await this.host.beginFile(dir, scene.name, SCENE_FILE)
    try {
      await this.host.writeFile(session, 0, new TextEncoder().encode(JSON.stringify(written(scene))))
    } catch (error) {
      await this.host.endFile(session, false).catch(() => {})
      throw error
    }
    return (await this.host.endFile(session, true))!
  }

  /** How `scene` looks: where it stands in a film, by its music, or by itself. None where it cannot be drawn. */
  private async pictureOf(scene: KeptScene, at?: { film: Film, segment: Segment }): Promise<string | undefined> {
    const { film, segment } = at ? shown(scene, at) : alone(scene)
    const scenes = new Scenes(this.bench, { needed: true })
    try {
      const time = segment.start + (scene.group === 'cut' ? segment.duration * (usesOf(scene.code).length > 0 ? 0.45 : 0.3) : Math.min(INTO, segment.duration * 0.6))
      await scenes.ready(film, time, { run: null, high: DRAWN, card: 'soft' })
      const still = scenes.still(segment)
      if (!still) return undefined
      const small = new OffscreenCanvas(WIDE, HIGH)
      const context = small.getContext('2d', { alpha: false })!
      context.imageSmoothingQuality = 'high'
      if (segment.row === 'front' && usesOf(scene.code).length === 0) {
        const { picture } = cardFor([], WIDE, HIGH, true)
        context.drawImage(picture!, 0, 0)
        picture!.close()
      }
      const scale = Math.max(WIDE / still.width, HIGH / still.height)
      still.draw(context, (WIDE - still.width * scale) / 2, (HIGH - still.height * scale) / 2, still.width * scale, still.height * scale)
      return await asUrl(await small.convertToBlob({ type: 'image/webp', quality: 0.85 }))
    } catch {
      return undefined
    } finally {
      scenes.dispose()
    }
  }
}

/** What is sung where a scene shows the words. */
const SUNG = 'La la la'

/** `film` as far as the small picture of `scene` may show it: its music, and `segment` as it is kept. It goes out with the scene: the film's pictures and words do not. */
export function shown({ values }: KeptScene, { film, segment: { values: _, ...segment } }: { film: Film, segment: Segment }): { film: Film, segment: Segment } {
  const own: Segment = { ...segment, ...(values ? { values } : {}) }
  const sung: Segment = { id: 'sung', row: 'caption', kind: 'line', start: own.start, duration: own.duration, text: SUNG, amount: 1, source: 'hand' }
  return { segment: own, film: { ...film, words: undefined, media: Object.fromEntries(Object.entries(film.media).filter(([, { kind }]) => kind === 'sound')), segments: [...film.segments.filter(({ row }) => row === 'sound' || row === 'camera'), own, sung] } }
}

/** A film with nothing but `scene`. */
function alone({ name, code, group, values }: KeptScene): { film: Film, segment: Segment } {
  const duration = group === 'cut' ? 1 : 10
  const segment = { id: 's1', row: rowFor(group), kind: 'code', start: 0, duration, scene: 'x1', amount: 1, source: 'hand' } as Segment
  return shown({ name, code, group, ...(values ? { values } : {}) }, { film: { ...newFilm('kept', ''), seconds: duration, scenes: { x1: { name, code } }, segments: [] }, segment })
}

const asUrl = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result as string)
  reader.onerror = () => reject(reader.error!)
  reader.readAsDataURL(blob)
})
