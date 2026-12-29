// A LivLiv character as far as a figure is made of it: what of its model (read.ts, which checked it) the making uses,
// its layers laid on whole pixels within the canvas.

import type { LayerDef, ModelDef } from '@livliv-dev/player/runtime'
import type { About } from './about.ts'
import type { MadeFrom } from './made.ts'
import type { LivLivFile } from './read.ts'
import { sourceOf } from './made.ts'

export type Group = LayerDef['group']
export type Box = [x0: number, y0: number, x1: number, y1: number]
export type Point = [x: number, y: number]

export interface LivlivLayer {
  id: string
  texture: string
  frames: string[]
  visemes: string[]
  mask?: string
  /** An expression as it is drawn while the character talks: without its mouth. */
  talk?: string
  /** Where it lies: whole pixels, within the canvas. */
  x: number
  y: number
  w: number
  h: number
  /** Where its whole picture lies, which may be larger and between pixels. */
  whole: { x: number, y: number, w: number, h: number }
  group: Group
  role: string
  expression?: string
  pivot?: [number, number]
}

export interface LivlivModel {
  about: About
  /** What the figure says of it. */
  from: Omit<MadeFrom, 'lost'>
  canvas: [width: number, height: number]
  /** So many chains that swing something that is not hair; that its hair does not swing is said by itself. */
  chains: number
  /** Those shown while nothing is asked of the character. */
  layers: LivlivLayer[]
  expressions: { id: string, labels: Record<string, string> }[]
  toggles: number
  parts: number
  anchors: {
    head: { cx: number, cy: number, rx: number, ry: number }
    neckY: number
    brows: (Box | null)[]
    chest: { cx: number, cy: number, rx: number, ry: number } | null
    body: Record<string, Point> | null
    groundY: number | null
  }
}

/** The most a figure's canvas may be to a side (docs/format.md §5). */
const LARGEST = 8192

/** `layer`'s picture at `path` as its file is called. */
export const fileOf = ({ webp }: Pick<LayerDef, 'webp'>, path: string) => (webp ? path.replace(/\.png$/, '.webp') : path)

/** The toggles that are on when nothing was chosen: of a group, the first that says so. */
function onAtFirst(toggles: ModelDef['toggles'] = []): (slot: string) => boolean {
  const [on, taken] = [new Set<string>(), new Set<string>()]
  for (const { id, group, default: wanted } of toggles) {
    if (wanted === false || (group !== undefined && taken.has(group))) continue
    on.add(id)
    if (group !== undefined) taken.add(group)
  }
  return slot => (slot.startsWith('!') ? !on.has(slot.slice(1)) : on.has(slot))
}

/** How many chains bend an ornament, a cord or the like, and no hair. */
function ornamentsOf({ rig, layers }: ModelDef): number {
  const bent = (hair: boolean) => new Set(layers.filter(({ group }) => group.startsWith('hair_') === hair).flatMap(({ bones = [] }) => bones))
  const [hair, other] = [bent(true), bent(false)]
  return rig?.chains?.filter(({ id }) => other.has(id) && !hair.has(id)).length ?? 0
}

export function modelOf({ model, about }: Pick<LivLivFile, 'model' | 'about'>): LivlivModel {
  const [width, height] = model.canvas.map(side => Math.ceil(side))
  if (Math.max(width, height) > LARGEST) throw new Error('livliv-figure-large')
  const isOn = onAtFirst(model.toggles)
  const layers = model.layers.flatMap((layer): LivlivLayer[] => {
    const { id, x, y, w, h, group, role = '', toggle, show = {}, param, pivot, frames = [], visemes, mask, talk } = layer
    // Shown with an expression only; a toggle's own marker says nothing of it.
    const withFace = Object.keys(show).some(key => key !== 'x_toggle')
    if ((toggle !== undefined && !isOn(toggle)) || withFace) return []
    const [x0, y0, x1, y1] = [Math.max(0, Math.floor(x)), Math.max(0, Math.floor(y)), Math.min(width, Math.ceil(x + w)), Math.min(height, Math.ceil(y + h))]
    if (!(x1 > x0 && y1 > y0)) return []
    return [{
      id, group, role, pivot, x: x0, y: y0, w: x1 - x0, h: y1 - y0, whole: { x, y, w, h },
      texture: fileOf(layer, layer.texture),
      frames: frames.map(path => fileOf(layer, path)),
      // Older ones have no names for them: shut, half open, open.
      visemes: visemes ?? ['closed', 'half', 'open'].slice(0, frames.length),
      ...(mask ? { mask: fileOf(layer, mask) } : {}),
      ...(talk ? { talk: fileOf(layer, talk) } : {}),
      ...(role === 'expr' || role === 'expr_brows' ? { expression: param ?? 'smile' } : {}),
    }]
  })
  const { head, neck_y, brows = [], chest, body } = model.anchors
  return {
    about,
    from: sourceOf(model, about),
    canvas: [width, height],
    layers,
    expressions: (model.expressions ?? []).map(({ id, label, labels }) => ({ id, labels: labels ?? { en: label } })),
    toggles: model.toggles?.length ?? 0,
    chains: ornamentsOf(model),
    parts: model.rig?.parts?.length ?? 0,
    anchors: {
      head,
      neckY: neck_y,
      brows,
      chest: chest ?? null,
      body: body ? Object.fromEntries(Object.entries(body).flatMap(([name, value]) => (Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number' ? [[name, [value[0], value[1]] as Point]] : []))) : null,
      groundY: body?.ground_y ?? null,
    },
  }
}
