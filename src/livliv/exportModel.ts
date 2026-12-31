// What a LivLiv character's model says beside its layers, for a figure of ours: where its head, eyes and joints are,
// what swings on it, and whose it is. ./exportLivLiv.ts writes the layers.

import type { ChainDef, ModelMeta } from '@livliv-dev/player/runtime'
import type { Anime25DPlayback } from '@charamove/player'
import type { About } from './about.ts'
import { CUT } from './made.ts'

export type Box = [x0: number, y0: number, x1: number, y1: number]

export const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value))
export const round2 = (value: number) => Math.round(value * 100) / 100
const roundBox = ({ x0, y0, x1, y1 }: { x0: number, y0: number, x1: number, y1: number }): Box => [round2(x0), round2(y0), round2(x1), round2(y1)]

/** `raw` as an id LivLiv takes (a letter, then letters, digits and `_`, 64 at most) that is not among `used`. */
export function idOf(raw: string, used: Set<string>, kind: string): string {
  const plain = raw.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  const whole = (/^[A-Za-z]/.test(plain) ? plain : `${kind}_${plain || 'item'}`).slice(0, 56)
  let id = whole
  for (let count = 2; used.has(id); count += 1) id = `${whole}_${count}`
  used.add(id)
  return id
}

/** The most chains LivLiv's player takes. */
const MOST_CHAINS = 64

/** What hangs and swings, each chain with the layer it bends: the parts that have joints of their own, and hair tied in tails. */
export function chainsOf({ partProfile, layers }: Pick<Anime25DPlayback, 'partProfile' | 'layers'>): { of: string, chain: ChainDef }[] {
  const used = new Set<string>()
  const point = ([x, y]: readonly number[]): [number, number] => [round2(x), round2(y)]
  const parts = (partProfile?.parts ?? []).flatMap(({ name, layer, bone, motion, stiffness, weight, chains = [] }) => (layer === null ? [] : chains.filter(({ joints }) => joints.length >= 2).map(({ joints }) => ({
    of: layer,
    chain: {
      id: idOf(`${name}_ch`, used, 'chain'), attach: bone === 'head' ? 'head' as const : 'body' as const, points: joints.map(point),
      k: [Math.round(30 + clamp(stiffness, 0, 1) * 110), Math.round(15 + clamp(stiffness, 0, 1) * 60)] as [number, number], damp: round2(1.5 + clamp(weight, 0, 1) * 3),
      drive: 1.2, hang: motion === 'dangle' ? 0.85 : 0.45, wind: 0.5,
    },
  }))))
  const tails = layers.flatMap(({ name, tails = [] }) => tails.map(({ tie, tip }) => ({
    of: name,
    chain: {
      id: idOf(`${name}_tail`, used, 'tail'), attach: 'head' as const, points: [point(tie), point([(tie[0] + tip[0]) / 2, (tie[1] + tip[1]) / 2]), point(tip)],
      k: [45, 22] as [number, number], damp: 2.2, drive: 1.4, hang: 0.85, wind: 0.7,
    },
  })))
  return [...parts, ...tails].slice(0, MOST_CHAINS)
}

/**
 * A standing figure's joints, and her head and chest: what is shown of her at first. LivLiv takes the joints only whole:
 * hips and ankles, the hips below the neck and above the ankles. Null for a bust, and for one whose joints were not found.
 */
function bodyOf({ anchors, pixelCanvas: { width, height } }: Pick<Anime25DPlayback, 'anchors' | 'pixelCanvas'>): { body: Record<string, unknown>, frame: Box } | null {
  const { groundY, skeleton, neckPivot, neckBottom, face } = anchors
  if (groundY === undefined || !(face.x1 > face.x0)) return null
  const joints = skeleton?.joints as Record<string, { x: number, y: number, score?: number } | undefined> | undefined
  // Its left is the picture's right.
  const found = Object.fromEntries(['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle'].flatMap(name => (['l', 'r'] as const).flatMap((side) => {
    const joint = joints?.[`${name}${side === 'l' ? 'R' : 'L'}`]
    return joint && Number.isFinite(joint.x) && Number.isFinite(joint.y) ? [[`${name}_${side}`, [round2(joint.x), round2(joint.y), clamp(joint.score ?? 1, 0, 1)]]] : []
  }))) as Record<string, [number, number, number] | undefined>
  const { hip_l, hip_r, ankle_l, ankle_r } = found
  if (!hip_l || !hip_r || !ankle_l || !ankle_r) return null
  if (Math.max(hip_l[1], hip_r[1]) >= Math.min(ankle_l[1], ankle_r[1]) || Math.min(hip_l[1], hip_r[1]) <= neckBottom + 1) return null
  // As much round her face as LivLiv's own have.
  const across = Math.max(16, (face.x1 - face.x0) * 3.4)
  const [x0, y0] = [clamp(face.cx - across / 2, -width, width), clamp(face.y0 - (face.y1 - face.y0), -height, height)]
  return {
    body: { ground_y: round2(groundY), neck: [round2(neckPivot.x), round2(neckPivot.y), 1], ...found },
    frame: roundBox({ x0, y0, x1: Math.min(2 * width, x0 + across), y1: Math.min(2 * height, y0 + across * 1.5) }),
  }
}

/** `drawn`: all there is of her on the canvas; `hair`: where her hair starts and ends, if she has any; `brows`: the picture's left one and its right one. */
export function anchorsOf(playback: Pick<Anime25DPlayback, 'anchors' | 'pixelCanvas'>, { drawn, hair, brows }: { drawn: Box, hair: [top: number, bottom: number] | null, brows: (Box | null)[] }): { anchors: Record<string, unknown>, stands: boolean } {
  const { face, mouth, neckBottom, groundY, eyeL, eyeR } = playback.anchors
  const [width, height] = [Math.max(16, face.x1 - face.x0), Math.max(16, face.y1 - face.y0)]
  const eyes = [eyeL, eyeR].flatMap(eye => (eye ? [roundBox(eye)] : []))
  const standing = bodyOf(playback)
  return {
    stands: standing !== null,
    anchors: {
      head: { cx: round2(face.cx), cy: round2(face.cy - height * 0.05), rx: round2(width * 0.55), ry: round2(height * 0.65) },
      face: roundBox(face),
      // LivLiv's is where the head meets the neck, a figure's where the neck ends: as ./convert.ts has it, the other way.
      // Never up in her face, however short the neck: theirs begin within a tenth of it from the chin.
      neck_y: round2(Math.max(face.y1 - 0.15 * height, neckBottom - 0.24 * height)),
      top_y: round2(Math.min(drawn[1], face.y0)),
      bottom_y: round2(Math.max(drawn[3], groundY ?? playback.pixelCanvas.height)),
      hair_root_y: round2(hair?.[0] ?? Math.max(0, face.y0 - height * 0.35)),
      ...(eyes.length > 0 ? { eyes } : {}),
      ...(brows.some(Boolean) ? { brows } : {}),
      jaw: { top: round2(mouth.y0), chin: round2(face.y1), half: 0, open: 0, round: 0, wide: 0 },
      ...standing,
      // Long hair swings with its full weight there, not at her feet.
      ...(standing && hair && { hair_bottom_y: round2(hair[1]) }),
    },
  }
}

/** One line of at most `most` letters. */
export const lineOf = (text: string, most: number) => [...text.replace(/\s+/g, ' ').trim()].slice(0, most).join('')
/** Terms, or as much of them as LivLiv's format has room for, and then that they were cut. */
const MOST_TERMS = 4000
const termsWithin = (text: string) => ([...text].length <= MOST_TERMS ? text : `${[...text].slice(0, MOST_TERMS - CUT.length).join('')}${CUT}`)

/** Whose she is: what the character she was made of said of itself; for any other figure, what she was written with. */
export function metaOf(source: About | null, terms: string | null): ModelMeta {
  const address = (url?: string) => (url && url.length <= 200 ? { url } : {})
  const { author, license, watermark } = source ?? {}
  const text = terms ?? license?.text
  return {
    generator: { name: 'Charamove Studio' },
    created: new Date().toISOString(),
    ...(author ? { author: { name: lineOf(author.name, 48) || 'Author', ...address(author.url) } } : {}),
    ...(license ? { license: { id: lineOf(license.id || 'LicenseRef-Custom', 80), ...address(license.url), ...(text ? { text: termsWithin(text.trim()) } : {}) } } : {}),
    // One it cannot name was refused before this (./rights.ts).
    watermark: !watermark || watermark.kind === 'other'
      ? { kind: 'none' }
      : { kind: watermark.kind, ...(watermark.text ? { text: lineOf(watermark.text, 24) } : {}), ...(watermark.kind === 'livliv' ? { center: watermark.center } : {}) },
  }
}
