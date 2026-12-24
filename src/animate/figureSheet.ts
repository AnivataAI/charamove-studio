// What an AI is shown of a figure: a package of hers drawn in each pose asked for, side by side, the
// pose's name under each. Drawn by a figure of its own, so that the user's view stays where it is.

import type { Playback } from '../edits.ts'
import type { StudioHost } from '../host.ts'
import type { Held } from '../looking.ts'
import { drawFigures } from '../still.ts'
import { acrossOf, GAP, jpeg } from './agentLook.ts'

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

function regionOf(playback: Playback & { pixelCanvas: { width: number, height: number }, anchors?: { face?: { x0: number, x1: number, y0: number, y1: number } } }, view: 'whole' | 'face' | 'piece', layers: readonly string[] | undefined): Box {
  const { pixelCanvas: size, anchors } = playback
  const all = { x: 0, y: 0, ...size }
  if (view === 'face') {
    const { x0, x1, y0, y1 } = anchors?.face ?? {}
    return x0 !== undefined && x1 !== undefined && y0 !== undefined && y1 !== undefined && x1 > x0 && y1 > y0 ? roundOf({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }, 1.7, size) : all
  }
  const drawn = view === 'piece' ? playback.layers.filter(({ name }) => layers?.includes(name)) : []
  if (drawn.length === 0) return all
  const [left, top] = [Math.min(...drawn.map(({ x = 0 }) => x)), Math.min(...drawn.map(({ y = 0 }) => y))]
  const [right, bottom] = [Math.max(...drawn.map(({ x = 0, w = 0 }) => x + w)), Math.max(...drawn.map(({ y = 0, h = 0 }) => y + h))]
  return roundOf({ x: left, y: top, width: right - left, height: bottom - top }, 1.4, size)
}

let last: Promise<unknown> = Promise.resolve()

/** Package `id` in each of `helds`. `playback`: the package she is changed on, where her pieces are. One sheet at a time. */
export function drawSheet(host: StudioHost, id: string, helds: readonly Held[], names: readonly string[], how: { view: 'whole' | 'face' | 'piece', layers?: readonly string[], playback: Playback, size: number }): Promise<{ type: string, data: string }> {
  const sheet = last.then(() => draw(host, id, helds, names, how))
  last = sheet.catch(() => {})
  return sheet
}

async function draw(host: StudioHost, id: string, helds: readonly Held[], names: readonly string[], { view, layers, playback, size }: Parameters<typeof drawSheet>[4]) {
  const [manifest, atlasUrl] = await Promise.all([host.manifest(id), host.atlasUrl(id)])
  let drawn: HTMLCanvasElement[]
  try {
    drawn = await drawFigures(manifest, atlasUrl, helds)
  } finally {
    URL.revokeObjectURL(atlasUrl)
  }
  const region = regionOf(playback as Parameters<typeof regionOf>[0], view, layers)
  const aspect = region.width / region.height
  const across = acrossOf(helds.length, aspect)
  const down = Math.ceil(helds.length / across)
  const strip = helds.length > 1 ? STRIP : 0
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
    if (strip === 0) continue
    context.fillStyle = '#ffffff'
    context.fillText(names[index], x + 4, y + height + strip / 2)
  }
  return jpeg(sheet)
}
