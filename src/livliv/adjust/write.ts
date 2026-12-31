// A LivLiv character's file with the changes in it (./changes.ts). What is not changed stays in it byte for byte: whose it
// is, its terms and its mark, its pictures, and what a program after this one may have put there.

import type { CharacterFrom } from '../about.ts'
import type { Picture } from '../picture.ts'
import type { LivLivFile } from '../read.ts'
import type { Rights } from '../rights.ts'
import type { Changes, Swing } from './changes.ts'
import { recoloured } from '../../colour.ts'
import { laid } from '../making.ts'
import { readLivLiv } from '../read.ts'
import { rightsOf } from '../rights.ts'
import { AS_DRAWN, feltOf, statesOf, togglesOf } from '../toggles.ts'
import { encodePng, findZipRoot, parseZip, patchZip, zipFileView } from '../zip.ts'
import { hiddenIn } from './changes.ts'

/** A character that can be changed: its file as it is kept, and what it says. */
export interface Opened {
  bytes: Uint8Array
  file: LivLivFile
  /** Its model as it is written. */
  raw: Record<string, unknown>
  from?: CharacterFrom
  rights: Rights
}

export async function openToAdjust(bytes: Uint8Array, from?: CharacterFrom): Promise<Opened> {
  const file = await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  return { bytes, file, raw: JSON.parse(await file.files.get('model.json')!.text()), ...(from && { from }), rights: rightsOf(file.about, from) }
}

interface RawLayer { id: string, texture?: string, frames?: string[], mask?: string, talk?: string, brow_tex?: string, webp?: boolean, depth?: number }
interface RawRig { chains?: ({ id: string } & Record<Swing, number>)[], parts?: { layers?: string[] }[] }

const hundredth = (value: number) => Math.round(value * 100) / 100

function shaded({ width, height, data }: Picture, shade: Changes['shades'][string]): Picture {
  const out = data.slice()
  for (let at = 0; at < out.length; at += 4) if (out[at + 3] > 0) out.set(recoloured([out[at], out[at + 1], out[at + 2]], shade), at)
  return { width, height, data: out }
}

/** The model with the changes in it, and the pictures there are besides those of the file; the layers taken out are still there. */
export async function modelWith({ file, raw }: Opened, { feel, worn, swings, order, depths, shades, pictures }: Changes, unpack: typeof laid = laid): Promise<{ raw: Record<string, unknown>, added: Map<string, Uint8Array> }> {
  const model = structuredClone(raw)
  const added = new Map<string, Uint8Array>()
  if (Object.keys(feel).length > 0) {
    // Its first format has these as the player does, the newer one with a line between the words.
    const named = (name: string) => (raw.format === 'livliv-model' ? name.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`) : name)
    const felt = Object.entries(feltOf({ ...AS_DRAWN, ...file.model.tuning }, feel)).map(([name, value]) => [named(name), hundredth(value)])
    model.tuning = { ...model.tuning as object, ...Object.fromEntries(felt) }
  }
  const states = statesOf(togglesOf(file.model), worn)
  for (const toggle of (model.toggles as { id: string, default?: boolean }[] | undefined) ?? []) if (toggle.id in states && states[toggle.id] !== (toggle.default !== false)) toggle.default = states[toggle.id]
  for (const chain of (model.rig as RawRig | undefined)?.chains ?? []) for (const [name, times] of Object.entries(swings[chain.id] ?? {}) as [Swing, number][]) chain[name] = hundredth(chain[name] * times)

  const layers = model.layers as RawLayer[]
  if (order) layers.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
  for (const layer of layers) {
    if (depths[layer.id] !== undefined) layer.depth = depths[layer.id]
    const [shade, picture] = [shades[layer.id], pictures[layer.id]]
    if (!shade && !picture) continue
    const { x, y, w, h } = file.model.layers.find(({ id }) => id === layer.id)!
    /** A path of the layer's own: another may be drawn from the same picture. */
    const renewed = async (path: string, of?: Changes['shades'][string]) => {
      const own = picture && path === layer.texture ? new Map([[path, new Blob([picture as Uint8Array<ArrayBuffer>])]]) : file.files
      const from = !own.has(path) && layer.webp ? path.replace(/\.png$/, '.webp') : path
      const drawn = await unpack(own, { whole: { x, y, w, h }, x, y, w: Math.ceil(w), h: Math.ceil(h) }, from)
      let to = `textures/${layer.id}-studio.png`
      for (let count = 2; file.files.has(to) || added.has(to); count += 1) to = `textures/${layer.id}-studio-${count}.png`
      added.set(to, await encodePng(of ? shaded(drawn, of) : drawn))
      return to
    }
    const texture = layer.texture && await renewed(layer.texture, shade)
    if (layer.frames) for (const [index, frame] of layer.frames.entries()) layer.frames[index] = frame === layer.texture ? texture! : await renewed(frame, shade)
    if (layer.talk) layer.talk = await renewed(layer.talk, shade)
    if (layer.brow_tex) layer.brow_tex = await renewed(layer.brow_tex, shade)
    // One word says for all its pictures what they are packed as.
    if (layer.webp && layer.mask) layer.mask = await renewed(layer.mask)
    if (texture) layer.texture = texture
    delete layer.webp
  }
  return { raw: model, added }
}

/** The file with the changes in it; `version`: the studio's, for the file to say what it was written with. Read again before it is given. */
export async function written(opened: Opened, changes: Changes, version: string, unpack?: typeof laid): Promise<Uint8Array> {
  if (opened.rights.keep) throw new Error(opened.rights.keep)
  const { raw, added } = await modelWith(opened, changes, unpack)
  const gone = hiddenIn(opened.file.model, changes.hidden)
  raw.layers = (raw.layers as RawLayer[]).filter(({ id }) => !gone.has(id))
  const rig = raw.rig as RawRig | undefined
  if (rig?.parts) rig.parts = rig.parts.map(part => (part.layers ? { ...part, layers: part.layers.filter(id => !gone.has(id)) } : part)).filter(({ layers }) => layers?.length !== 0)
  // Without a `meta` its mark is said elsewhere, and one put there would hide it.
  if (raw.meta) raw.meta = { ...raw.meta as object, generator: { name: 'Charamove Studio', build: version } }

  const archive = parseZip(opened.bytes)
  const { root, files } = zipFileView(archive, findZipRoot(archive)!)
  const { bytes } = await patchZip(archive, {
    replace: new Map([[files.get('model.json')!.index, new TextEncoder().encode(`${JSON.stringify(raw, null, 2)}\n`)]]),
    add: [...added].map(([path, data]) => ({ name: root + path, data })),
  })
  await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  return bytes
}
