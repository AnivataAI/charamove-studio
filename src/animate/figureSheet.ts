// What an AI is shown of a figure: a package of hers drawn in each pose asked for, side by side, the
// pose's name under each. Drawn by a figure of its own, so that the user's view stays where it is.

import type { Box as Changed } from '../differences.ts'
import type { Playback } from '../edits.ts'
import type { StudioHost } from '../host.ts'
import type { Chain } from '../chains.ts'
import type { Held } from '../looking.ts'
import type { Point } from '../skeleton.ts'
import { BONES } from '../skeleton.ts'
import { asDrawn } from '../binding.ts'
import { changedBoxes } from '../differences.ts'
import { drawFigures, drawShaken } from '../still.ts'
import { acrossOf, drawFrame, GAP, jpeg } from './agentLook.ts'
import { NotDone } from './notDone.ts'

const STRIP = 24
/** The least a piece's picture shows of her, canvas pixels: a small one is seen with what is round it. */
const LEAST = 160

interface Box { x: number, y: number, width: number, height: number }

/** A square round `box`, larger by `room` times, within a canvas of `size`. */
export function roundOf(box: Box, room: number, size: { width: number, height: number }): Box {
  const side = Math.min(size.width, size.height, Math.max(LEAST, Math.max(box.width, box.height) * room))
  const within = (middle: number, whole: number) => Math.max(0, Math.min(whole - side, middle - side / 2))
  return { x: within(box.x + box.width / 2, size.width), y: within(box.y + box.height / 2, size.height), width: side, height: side }
}

/** What of her canvas is shown: all, her face, or `piece`: its layers, or where it is. `on`: the package she is changed on, where her pieces are. */
export function regionOf(on: Playback, view: 'whole' | 'face' | 'piece', piece: readonly string[] | Box | undefined): Box {
  const playback = on as Playback & { pixelCanvas: { width: number, height: number }, anchors?: { face?: { x0: number, x1: number, y0: number, y1: number } } }
  const { pixelCanvas: size, anchors } = playback
  const all = { x: 0, y: 0, ...size }
  if (view === 'face') {
    const { x0, x1, y0, y1 } = anchors?.face ?? {}
    return x0 !== undefined && x1 !== undefined && y0 !== undefined && y1 !== undefined && x1 > x0 && y1 > y0 ? roundOf({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, 1.7, size) : all
  }
  if (view === 'piece' && piece && 'width' in piece) return roundOf(piece, 1.4, size)
  const layers = piece as readonly string[] | undefined
  const drawn = view === 'piece' ? playback.layers.filter(({ name }) => layers?.includes(name)) : []
  if (drawn.length === 0) return all
  const [left, top] = [Math.min(...drawn.map(({ x = 0 }) => x)), Math.min(...drawn.map(({ y = 0 }) => y))]
  const [right, bottom] = [Math.max(...drawn.map(({ x = 0, w = 0 }) => x + w)), Math.max(...drawn.map(({ y = 0, h = 0 }) => y + h))]
  return roundOf({ x: left, y: top, width: right - left, height: bottom - top }, 1.4, size)
}

/** Her bones, to be drawn over her at rest: `points` by their names; `arms`: each only where its gesture is made. */
export interface Marks {
  points: Readonly<Record<string, Point>>
  chains: readonly Chain[]
  strands: readonly Chain[]
  arms: readonly { gesture: string, side: 'L' | 'R', joints: readonly Point[] }[]
}

/** How far apart the lines of a grid are, canvas pixels: about ten go across. */
export function gridStep(across: number): number {
  const steps = [5, 10, 20, 25, 50, 100, 200, 250, 500]
  return steps.find(step => across / step <= 12) ?? 1000
}

type Placing = (point: Point) => Point

function drawGrid(context: CanvasRenderingContext2D, { x, y, width, height }: Box, put: Placing) {
  const step = gridStep(Math.max(width, height))
  context.save()
  context.font = '600 11px system-ui, sans-serif'
  context.lineWidth = 1
  const line = (from: Point, to: Point, name: number) => {
    const [[ax, ay], [bx, by]] = [put(from), put(to)]
    context.strokeStyle = 'rgba(20, 90, 220, 0.45)'
    context.beginPath()
    context.moveTo(ax, ay)
    context.lineTo(bx, by)
    context.stroke()
    written(context, String(name), ax + 3, ay + 8, '#1450c8')
  }
  for (let at = Math.ceil(x / step) * step; at <= x + width; at += step) line([at, y], [at, y + height], at)
  for (let at = Math.ceil(y / step) * step; at <= y + height; at += step) line([x, at], [x + width, at], at)
  context.restore()
}

function written(context: CanvasRenderingContext2D, text: string, x: number, y: number, colour: string) {
  context.lineWidth = 3
  context.strokeStyle = 'rgba(255, 255, 255, 0.85)'
  context.strokeText(text, x, y)
  context.fillStyle = colour
  context.fillText(text, x, y)
}

function drawBones(context: CanvasRenderingContext2D, { points, chains, strands, arms }: Marks, held: Held, put: Placing) {
  context.save()
  context.font = '600 11px system-ui, sans-serif'
  context.lineCap = 'round'
  const bones = (joints: readonly Point[], colour: string) => {
    for (const [width, style] of [[5, 'rgba(255, 255, 255, 0.8)'], [2, colour]] as const) {
      context.lineWidth = width
      context.strokeStyle = style
      context.beginPath()
      for (const joint of joints) context.lineTo(...put(joint))
      context.stroke()
    }
    for (const [index, joint] of joints.entries()) dot(joint, colour, index === 0 ? 5 : 3.5)
  }
  const dot = (point: Point, colour: string, size: number) => {
    context.beginPath()
    context.arc(...put(point), size, 0, Math.PI * 2)
    context.fillStyle = colour
    context.fill()
    context.lineWidth = 1.5
    context.strokeStyle = '#ffffff'
    context.stroke()
  }
  for (const strand of strands) bones(strand, '#0a8f5b')
  for (const chain of chains) bones(chain, '#d2461e')
  const up = arms.filter(({ gesture, side }) => gesture === held.gesture && (held.hand === 'both' || held.hand === side))
  for (const { joints } of up) bones(joints, '#7a35c9')
  // Of an arm held up, where it hangs is not where it is.
  const hidden = (name: string) => up.some(({ side }) => /^(?:elbow|wrist)/.test(name) && name.endsWith(side))
  for (const [from, to] of BONES) if (points[from] && points[to] && !hidden(from) && !hidden(to)) bones([points[from], points[to]], '#1450c8')
  for (const [name, point] of Object.entries(points)) {
    if (hidden(name)) continue
    dot(point, '#1450c8', 4)
    const [x, y] = put(point)
    written(context, name, x + 7, y, '#1450c8')
  }
  context.restore()
}

/** How large two pictures are at most when they are held against each other, pixels. */
const HELD_AGAINST = 640

/** Where on her canvas two pictures of her are not alike. */
function unlikeAt(a: HTMLCanvasElement, b: HTMLCanvasElement): Changed[] {
  const scale = Math.min(1, HELD_AGAINST / Math.max(a.width, a.height))
  const [width, height] = [Math.max(1, Math.round(a.width * scale)), Math.max(1, Math.round(a.height * scale))]
  const read = (picture: HTMLCanvasElement) => {
    const small = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    small.imageSmoothingQuality = 'high'
    small.drawImage(picture, 0, 0, width, height)
    return small.getImageData(0, 0, width, height).data
  }
  return changedBoxes(read(a), read(b), width, height).map(({ x, y, w, h }) => ({ x: x / scale, y: y / scale, w: w / scale, h: h / scale }))
}

/**
 * `region` of package `id` in each of `helds`; `shaken`: in the first of them, at those moments of a shake. With `bones`
 * a raised arm is where it was drawn, whatever holds it off there: that is where its joints are put. `against`: another
 * package of hers; `otherwise` is then where each picture is not alike with hers, and that is framed. Nothing of it is
 * for keeping: the mark a LivLiv character asks for is on what is exported.
 */
export async function drawSheet(host: StudioHost, id: string, helds: readonly Held[], names: readonly string[], { region, size, grid = false, bones, shaken, against, framed = [] }: { /** Drawn over her, so that they are seen. */ framed?: readonly Box[],  region: Box, size: number, grid?: boolean, bones?: Marks, shaken?: readonly number[], against?: string }): Promise<{ type: string, data: string, otherwise?: Changed[][] }> {
  const read = await host.manifest(id)
  const manifest = bones ? { ...read, anime25dPlayback: asDrawn(read.anime25dPlayback as Playback) } : read
  const atlasUrl = await host.atlasUrl(id)
  let drawn: HTMLCanvasElement[]
  try {
    drawn = await (shaken ? drawShaken(manifest, atlasUrl, helds[0], shaken) : drawFigures(manifest, atlasUrl, helds, bones !== undefined))
  } finally {
    URL.revokeObjectURL(atlasUrl)
  }
  let otherwise: Changed[][] | undefined
  if (against !== undefined) {
    const [other, url] = [await host.manifest(against), await host.atlasUrl(against)]
    const was = await drawFigures(other, url, helds).finally(() => URL.revokeObjectURL(url))
    if (was[0].width !== drawn[0].width || was[0].height !== drawn[0].height) throw new NotDone('cannot_do', 'The two are drawn on canvases of different sizes: they cannot be laid over each other. Look at each by itself.')
    otherwise = drawn.map((picture, index) => unlikeAt(picture, was[index]))
  }
  const aspect = region.width / region.height
  const across = acrossOf(names.length, aspect)
  const down = Math.ceil(names.length / across)
  const strip = names.length > 1 ? STRIP : 0
  const width = Math.floor(Math.min((size - GAP * (across - 1)) / across, ((size - GAP * (down - 1)) / down - strip) * aspect))
  const height = Math.round(width / aspect)
  const sheet = document.createElement('canvas')
  sheet.width = across * width + (across - 1) * GAP
  sheet.height = down * (height + strip) + (down - 1) * GAP
  const context = sheet.getContext('2d', { alpha: false })!
  context.fillStyle = '#17181b'
  context.fillRect(0, 0, sheet.width, sheet.height)
  context.imageSmoothingQuality = 'high'
  context.font = '600 13px system-ui, sans-serif'
  context.textBaseline = 'middle'
  for (const [index, picture] of drawn.entries()) {
    const [x, y] = [index % across * (width + GAP), Math.floor(index / across) * (height + strip + GAP)]
    // On a middling ground: a white piece and a black one are both seen on it.
    context.fillStyle = '#b9bbc1'
    context.fillRect(x, y, width, height)
    context.drawImage(picture, region.x, region.y, region.width, region.height, x, y, width, height)
    if (grid || bones || otherwise || framed.length > 0) {
      context.save()
      context.beginPath()
      context.rect(x, y, width, height)
      context.clip()
      const put = ([px, py]: Point): Point => [x + (px - region.x) * width / region.width, y + (py - region.y) * height / region.height]
      if (grid) drawGrid(context, region, put)
      if (bones) drawBones(context, bones, helds[index], put)
      for (const { x, y, w, h } of otherwise?.[index] ?? []) drawFrame(context, put([x, y]), put([x + w, y + h]))
      for (const { x, y, width, height } of framed) drawFrame(context, put([x, y]), put([x + width, y + height]))
      context.restore()
    }
    if (strip === 0) continue
    context.fillStyle = '#ffffff'
    context.fillText(names[index], x + 4, y + height + strip / 2)
  }
  return { ...await jpeg(sheet), ...(otherwise ? { otherwise } : {}) }
}
