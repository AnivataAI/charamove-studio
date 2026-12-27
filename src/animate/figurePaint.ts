// The pictures an AI draws of the figure, by code or as files: a layer drawn over, a piece that was added drawn anew, or
// a new one. The code runs where scenes do (../scenes/paint.ts); what it is given of her is put together here.

import type { Added, Playback, Redrawn } from '../edits.ts'
import type { KeptImage, LayerPut, StudioHost } from '../host.ts'
import type { Held } from '../looking.ts'
import type { Ground } from '../redraw.ts'
import type { Shape } from '../shape.ts'
import type { Rgb } from '../colour.ts'
import type { Frame } from './paintCode.ts'
import type { Lying } from './paintRules.ts'
import { armRows } from '../edits.ts'
import { AT_REST } from '../looking.ts'
import { canvasOf } from '../newPiece.ts'
import { pngOf } from '../png.ts'
import { copy } from '../copy.ts'
import { heldIn } from '../redraw.ts'
import { Brush, refusedCode } from '../scenes/paint.ts'
import { RoomClosed, SceneSlow, SceneWrong } from '../scenes/room.ts'
import { troubleOf } from '../scenes/scenes.ts'
import { drawShape, matrixOf, shapeOf } from '../shape.ts'
import { middleColour } from '../sleeveOwner.ts'
import { FAIR, sleeveOf } from '../sleeves.ts'
import { drawFigure } from '../still.ts'
import { told } from './agentScenes.ts'
import { codeOf, keepCode } from './paintCode.ts'
import { becomes, frameFor, originIn, putBack, sameShape } from './paintRules.ts'

/** The package layers are drawn over on, and the one it is made from. */
export interface Laid { ground: Ground, base: string }
/** A layer drawn over; `drawn` is undefined when it is as the package has it. */
export interface Over { layer: string, drawn: Redrawn | undefined, again?: boolean, /** It came in another size of the same shape. */ scaled?: string }
/** What came of code. */
export interface Drawn<T> { made: T, /** Those the code left as they were. */ same: string[], said: readonly string[], /** Arms whose sleeve it asked for, and in which none was found. */ bare?: string[], /** Those it went from the original of, which may be what earlier code drew: that is not known here. */ unsure?: string[] }
/** Of a piece that was added: its new picture in the shape it has, and how far the picture's middle went from where it was, in the picture's own pixels. */
export interface Anew { shape: Shape, image: KeptImage, middle: [number, number], moved: [number, number], scaled?: string }

/** What cannot be drawn, for the AI to read. */
export class Unpaintable extends Error {
  override readonly name = 'Unpaintable'
}

/** The names of all pictures code is given. */
const PICTURES = ['layer', 'original', 'whole', 'sleeve']
type Points = Readonly<Record<string, unknown>>
type Box = { x: number, y: number, width: number, height: number }
type Matrix = [number, number, number, number, number, number]
type Placed = Playback['layers'][number] & { x: number, y: number, w: number, h: number, atlas: { x: number, y: number, w: number, h: number }, armVariant?: { gesture: string, model?: { skin?: readonly number[], handOutline?: readonly (readonly (readonly number[])[])[] } } }

const asks = (code: string, name: string) => new RegExp(`\\b${name}\\b`).test(code)

function sheet(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true })!
}

/** The picture kept as `hash`. */
async function kept(host: StudioHost, hash: string): Promise<HTMLCanvasElement> {
  const { width, height, pixels } = await host.imagePixels(hash)
  const context = sheet(width, height)
  context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
  return context.canvas
}

const pixelsOf = (picture: CanvasImageSource, width: number, height: number) => {
  const context = sheet(width, height)
  context.drawImage(picture, 0, 0)
  return context.getImageData(0, 0, width, height).data
}
/** Whether two pictures are the same but for what a canvas rounds: the colour of what is nearly clear. */
function alike(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  if (a.length !== b.length) return false
  for (let at = 0; at < a.length; at += 4) {
    const clear = a[at + 3]
    if (Math.abs(clear - b[at + 3]) > 1) return false
    for (let channel = at; channel < at + 3; channel += 1) if (Math.abs(a[channel] - b[channel]) * clear > 2 * 255) return false
  }
  return true
}

/** How light `picture` is on the whole, 0 to 1; where `within` is, when that is given. What is dyed goes by it, light hair and black alike. */
function lightnessOf(picture: HTMLCanvasElement, within: HTMLCanvasElement | null = null): number {
  const { width, height } = picture
  const [data, mask] = [pixelsOf(picture, width, height), within && pixelsOf(within, width, height)]
  let [sum, weight] = [0, 0]
  for (let at = 0; at < data.length; at += 4) {
    const own = data[at + 3] * (mask ? mask[at + 3] : 1)
    sum += (0.3 * data[at] + 0.59 * data[at + 1] + 0.11 * data[at + 2]) * own
    weight += own
  }
  return weight > 0 ? sum / weight / 255 : 0
}

/** Has `code` ready, does `work` with it, and tells what goes wrong in it by its lines. */
async function brushed<T>(code: string, work: (brush: Brush) => Promise<T>): Promise<T> {
  const other = refusedCode(code)
  if (other) throw new Unpaintable(other)
  let brush: Brush | null = null
  try {
    brush = await Brush.of(code, PICTURES)
    return await work(brush)
  } catch (error) {
    // What the shell or the page could not do is told as it is anywhere.
    if (!(error instanceof SceneWrong || error instanceof SceneSlow || error instanceof RoomClosed)) throw error
    const { error: what, line, source } = told(troubleOf(error), code) as { error: string, line?: number, source?: string }
    const said = brush?.said ?? []
    throw new Unpaintable(`the code went wrong${line === undefined ? '' : ` in line ${line}`}:${source ? `\n${source}\n` : ' '}${what.replace(/\.$/, '')}${said.length > 0 ? `. It wrote to its console: ${said.slice(-5).join(' | ')}` : ''}`)
  } finally {
    brush?.close()
  }
}

/** All of her as she stands, or with the arm up that `layer` is a picture of: before anything is drawn over or coloured. */
async function wholeOf({ ground }: Laid, layer?: Placed): Promise<HTMLCanvasElement> {
  const up = layer?.armVariant
  const held: Held = up ? { ...AT_REST, gesture: up.gesture as Held['gesture'], hand: layer.side as Held['hand'] } : AT_REST
  return drawFigure(ground.manifest, ground.atlasUrl, held)
}

const isArm = (layer: Placed | undefined): layer is Placed => /^(handwear$|arm-variant)/.test(layer?.role ?? '')

/** The picture `layer` has in `atlas`, as it is. */
function cutOf(atlas: HTMLImageElement, { atlas: at }: Placed, [width, height] = [Math.round(at.w * atlas.naturalWidth), Math.round(at.h * atlas.naturalHeight)]): CanvasRenderingContext2D {
  const context = sheet(Math.max(1, width), Math.max(1, height))
  context.imageSmoothingEnabled = false
  context.drawImage(atlas, Math.round(at.x * atlas.naturalWidth), Math.round(at.y * atlas.naturalHeight), width, height, 0, 0, width, height)
  return context
}

/** Marks the sleeves in the pictures of her arms, white, whatever garment they are of; by the pictures the package has, so that what is drawn over keeps its place. */
function sleevesIn({ playback }: Ground, atlas: HTMLImageElement) {
  const layers = playback.layers as unknown as Placed[]
  const named = (name: string) => layers.find(layer => layer.name === name)
  const colourOf = (layer: Placed | undefined) => layer?.atlas && middleColour(cutOf(atlas, layer).getImageData(0, 0, Math.max(1, Math.round(layer.atlas.w * atlas.naturalWidth)), Math.max(1, Math.round(layer.atlas.h * atlas.naturalHeight))).data)
  /** Her skin, for the pictures that do not say it. */
  let skin: readonly number[] | undefined
  const masks = new Map<string, HTMLCanvasElement | null>()
  /** Of an arm's picture, as large as that is; null when it is bare. */
  const maskOf = (layer: Placed): HTMLCanvasElement | null => {
    const had = masks.get(layer.name)
    if (had !== undefined) return had
    const cut = cutOf(atlas, layer)
    const { width, height } = cut.canvas
    const own = layer.armVariant?.model?.skin ?? (skin ??= (layers.find(each => each.armVariant?.model?.skin)?.armVariant!.model!.skin) ?? colourOf(layers.find(({ role }) => role === 'face')) ?? FAIR)
    const hand = (layer.armVariant?.model?.handOutline ?? []).map(ring => ring.map(([x, y]) => [x * width / layer.w, y * height / layer.h]))
    const sleeve = sleeveOf({ width, height, data: cut.getImageData(0, 0, width, height).data }, own as Rgb, hand, layer.role === 'handwear')
    const mask = cut.createImageData(width, height)
    for (let at = 0; at < sleeve.length; at += 1) if (sleeve[at]) mask.data.fill(255, at * 4, at * 4 + 4)
    cut.putImageData(mask, 0, 0)
    const made = sleeve.some(Boolean) ? cut.canvas : null
    masks.set(layer.name, made)
    return made
  }
  /** The sleeve in `layer`, a picture of an arm or of its hand, as large as `width` by `height`. */
  return (layer: Placed, width: number, height: number): HTMLCanvasElement | null => {
    const row = armRows(playback).find(({ layers }) => layers.includes(layer.name))
    const about = row?.arms?.[row.layers.indexOf(layer.name)]
    // A hand's own picture has what its arm's has, at the same place.
    const arm = (about?.hand && named(row!.layers.find((_, other) => row!.arms![other].gesture === about.gesture && !row!.arms![other].hand) ?? '')) || layer
    const mask = maskOf(arm)
    if (!mask) return null
    const context = sheet(width, height)
    const [across, down] = [width / layer.w, height / layer.h]
    context.drawImage(mask, (arm.x - layer.x) * across, (arm.y - layer.y) * down, arm.w * across, arm.h * down)
    return context.getImageData(0, 0, width, height).data.some((value, index) => index % 4 === 3 && value > 0) ? context.canvas : null
  }
}

const hex = (colour: readonly number[] | undefined) => (colour ? `#${colour.slice(0, 3).map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}` : null)

/** So many pictures are taken in at a time. */
const TAKEN = 3

const by = ([width, height]: readonly number[]) => `${width} by ${height}`

/** The file at `path`, whole, drawn as large as `needs`. */
async function resized(host: StudioHost, path: string, [width, height]: readonly number[]): Promise<HTMLCanvasElement> {
  const { png, part, size } = await host.readPicture(path)
  const picture = await createImageBitmap(new Blob([png], { type: 'image/png' }))
  const context = sheet(width, height)
  const [across, down] = [width / size.width, height / size.height]
  context.imageSmoothingQuality = 'high'
  context.drawImage(picture, part.left * across, part.top * down, part.width * across, part.height * down)
  picture.close()
  return context.canvas
}

const layerIn = ({ playback }: Ground, name: string) => playback.layers.find(layer => layer.name === name) as Placed | undefined

/** Refuses a layer that holds part of another piece. */
function free(ground: Ground, layer: string) {
  const held = heldIn(ground.playback, layer)
  if (held.length > 0) throw new Unpaintable(`${layer} holds part of ${held.join(', ')}: take that off, or split it off, first`)
}

/** Whether `code` alone drew the picture, and can again. */
const byCode = (painted: ReturnType<typeof codeOf>) => typeof painted?.code === 'string' && !painted.from
const LOST = (layer: string) => new Unpaintable(`${layer} was drawn over before, maybe by the user, and something was split off, taken off or put back since. That picture is kept until this is undone, and would be lost. Ask the user; to give it up, reset with what picture and layer ${layer}, then redraw`)

/** Which of `layers` are drawn over with a picture that was made from what the ground has there. */
async function showing(host: StudioHost, { ground, base }: Laid, layers: readonly string[], redrawn: Readonly<Record<string, Redrawn>> | undefined): Promise<Set<string>> {
  const over = layers.filter(layer => redrawn?.[layer])
  const had = over.length > 0 ? await host.layersAsMade(base, ground.id, ground.id, over) : []
  return new Set(over.filter((layer, index) => had[index]?.of === redrawn![layer].of))
}

/** The picture at `path` as `layer` drawn over; `redrawn`: as its piece's layers are drawn over now. */
export async function layerFrom(host: StudioHost, laid: Laid, layer: string, redrawn: Readonly<Record<string, Redrawn>> | undefined, path: string): Promise<Over> {
  const { ground, base } = laid
  free(ground, layer)
  const was = redrawn?.[layer]
  const fresh = (await showing(host, laid, [layer], redrawn)).has(layer)
  const unread = (error: unknown) => { throw new Unpaintable(`the picture could not be taken in (${String(error).slice(0, 160)}); it must be a png`) }
  let put: LayerPut = await host.putLayer(base, ground.id, layer, path).catch(unread)
  const { size, needs } = put
  const other = String(size) !== String(needs)
  if (other) {
    if (!sameShape(size, needs)) throw new Unpaintable(`the picture is ${by(size)}, and the layer ${by(needs)}: of another shape it cannot be made to fit. Draw on the file export_figure writes, without cropping it or changing its proportions`)
    put = await host.putLayerPicture(base, ground.id, layer, pngOf(await resized(host, path, needs).catch(unread)))
  }
  const drawn = putBack(was, fresh, byCode(codeOf(was?.image)), { of: put.of, image: put.image?.hash ?? null })
  if (drawn === 'lost') throw LOST(layer)
  return { layer, drawn, again: put.again, ...(other ? { scaled: `The picture for ${layer} was ${by(size)}: it was made ${by(needs)}, the layer’s size.` } : {}) }
}

/** `layers` of one piece drawn over by `code`, one after another; `redrawn`: as they are drawn over now. Of several, those that hold part of another piece are left out. `still` throws once the work is not wanted any more. */
export async function layersBy(host: StudioHost, laid: Laid, layers: readonly string[], redrawn: Readonly<Record<string, Redrawn>> | undefined, code: string, points: Points, still: () => void): Promise<Drawn<Over[]>> {
  const { ground, base } = laid
  const { playback, atlasUrl } = ground
  const open = layers.length === 1 ? layers : layers.filter(layer => heldIn(playback, layer).length === 0)
  for (const layer of open.length > 0 ? open : layers.slice(0, 1)) free(ground, layer)
  // What is drawn over now, as far as it was made from what the ground has there.
  const now = await showing(host, laid, open, redrawn)
  const atlas = await loaded(atlasUrl)
  const sleeveFor = sleevesIn(ground, atlas)
  /** By how she is held. */
  const wholes = new Map<string, Promise<HTMLCanvasElement>>()
  return brushed(code, async brush => {
    const [made, same, bare, unsure]: [Promise<Over>[], string[], string[], string[]] = [[], [], [], []]
    for (const [index, name] of open.entries()) {
      still()
      const layer = layerIn(ground, name)
      if (!layer?.atlas || !layer.w || !layer.h) throw new Unpaintable(`${name} has no picture to draw over`)
      const own = cutOf(atlas, layer).canvas
      const { width, height } = own
      const [was, fresh] = [redrawn?.[name], now.has(name)]
      const before = fresh ? await kept(host, was!.image) : own
      const painted = codeOf(was?.image)
      if (fresh && !painted && asks(code, 'original')) unsure.push(name)
      // What was drawn over it by hand is what code goes from, and none of what code drew.
      const from = !fresh ? undefined : painted ? painted.from?.image : was!.image
      const original = from === undefined ? own : from === was!.image ? before : await kept(host, from).catch(() => before)
      const on: Matrix = [width / layer.w, 0, 0, height / layer.h, -layer.x * width / layer.w, -layer.y * height / layer.h]
      const held = layer.armVariant ? `${layer.armVariant.gesture} ${layer.side}` : 'rest'
      if (asks(code, 'whole') && !wholes.has(held)) wholes.set(held, wholeOf(laid, layer))
      const [whole, sleeve] = [await wholes.get(held), asks(code, 'sleeve') && isArm(layer) ? sleeveFor(layer, width, height) : null]
      if (!sleeve && isArm(layer) && asks(code, 'sleeve')) bare.push(name)
      const picture = await brush.paint({
        width, height,
        pictures: { layer: await createImageBitmap(before), original: await createImageBitmap(original), whole: whole ? await createImageBitmap(whole) : null, sleeve: sleeve || isArm(layer) ? await createImageBitmap(sleeve ?? sheet(width, height).canvas) : null },
        told: {
          name, index, box: { x: layer.x, y: layer.y, width: layer.w, height: layer.h }, onFigure: on, canvas: canvasOf(playback), points,
          gesture: layer.armVariant?.gesture ?? 'rest', side: layer.side ?? null, skin: hex(layer.armVariant?.model?.skin), lightness: asks(code, 'lightness') ? lightnessOf(original, sleeve) : 0,
        },
      })
      const drawn = sheet(width, height)
      drawn.drawImage(picture, 0, 0)
      picture.close()
      const next = becomes(was, fresh, byCode(painted), alike(drawn.getImageData(0, 0, width, height).data, pixelsOf(before, width, height)))
      if (next === 'lost') throw LOST(name)
      if (next === 'as it was') {
        same.push(name)
        made.push(Promise.resolve({ layer: name, drawn: was }))
        continue
      }
      // The next is drawn while these are taken in; each has the whole package's picture read, so not more at a time.
      await made.at(-TAKEN)
      const taken = host.putLayerPicture(base, ground.id, name, pngOf(drawn.canvas)).then(({ of, image, again, size, needs }): Over => {
        if (String(size) !== String(needs)) throw new Error(`the picture is ${by(size)}, and the layer ${by(needs)}`)
        if (image) keepCode(image.hash, code, from === undefined ? {} : { from: { image: from, left: 0, top: 0 } })
        return { layer: name, drawn: image ? { of, image: image.hash } : undefined, again }
      })
      // What goes wrong is told once all are waited for.
      taken.catch(() => {})
      made.push(taken)
    }
    const all = await Promise.all(made)
    still()
    return { made: all, same, said: brush.said, bare, unsure }
  })
}

/** The layers of `layers` that cannot be drawn over, and for which pieces. */
export const heldOf = ({ ground }: Laid, layers: readonly string[]) => layers.flatMap(layer => { const pieces = heldIn(ground.playback, layer); return pieces.length > 0 ? [{ layer, pieces }] : [] })

async function loaded(url: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

/** Where `frame` is on her canvas: the box round it, and what takes a point of her canvas to one of its pixels. `middle`: where the middle of what was kept of it is. */
function placedOn(shape: Pick<Shape, 'scale' | 'turn' | 'flip' | 'width' | 'height'>, middle: readonly [number, number], frame: Frame): { box: Box, onFigure: Matrix } {
  const [a, b, c, d] = matrixOf(shape)
  const whole = a * d - b * c
  const back = [d / whole, -b / whole, -c / whole, a / whole]
  const own = [frame.left + shape.width / 2, frame.top + shape.height / 2]
  const onFigure: Matrix = [back[0], back[1], back[2], back[3], own[0] - back[0] * middle[0] - back[2] * middle[1], own[1] - back[1] * middle[0] - back[3] * middle[1]]
  const corners = [[0, 0], [frame.width, 0], [0, frame.height], [frame.width, frame.height]].map(([x, y]) => [middle[0] + a * (x - own[0]) + c * (y - own[1]), middle[1] + b * (x - own[0]) + d * (y - own[1])])
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { box: { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }, onFigure }
}

const BLANK = 'nothing is drawn in the picture'

/** Has `picture` kept, cut to what is drawn. */
async function keep(host: StudioHost, picture: HTMLCanvasElement): Promise<{ image: KeptImage, frame: Frame }> {
  const { width, height } = picture
  if (picture.getContext('2d')!.getImageData(0, 0, width, height).data.every((value, index) => index % 4 !== 3 || value === 0)) throw new Unpaintable(BLANK)
  const { image, left, top } = await host.keepPicture(pngOf(picture))
  return { image, frame: { width, height, left, top } }
}

/** What is given of her to code that draws a piece; `laid` is asked for when it is needed. */
interface About { playback: Playback, points: Points, laid: () => Promise<Laid>, name: string }

async function pieceBy(code: string, { playback, points, laid, name }: About, frame: Frame, now: { layer: HTMLCanvasElement, original: HTMLCanvasElement } | null, place: ReturnType<typeof placedOn>): Promise<{ drawn: HTMLCanvasElement, said: readonly string[] }> {
  const whole = asks(code, 'whole') ? await wholeOf(await laid()) : null
  return brushed(code, async brush => {
    const picture = await brush.paint({
      width: frame.width, height: frame.height,
      pictures: { layer: now && await createImageBitmap(now.layer), original: now && await createImageBitmap(now.original), whole: whole && await createImageBitmap(whole), sleeve: null },
      told: { name, index: 0, ...place, canvas: canvasOf(playback), points, gesture: 'rest', side: null, skin: null, lightness: now && asks(code, 'lightness') ? lightnessOf(now.original) : 0 },
    })
    const drawn = sheet(frame.width, frame.height)
    drawn.drawImage(picture, 0, 0)
    picture.close()
    return { drawn: drawn.canvas, said: brush.said }
  })
}

/** A new picture drawn by `code`, `width` by `height`, for a piece whose middle is at (`x`, `y`) of her canvas; `frame`: where what was kept of it lies in it. */
export async function newBy(host: StudioHost, about: About, code: string, { width, height, x, y, turn = 0, flip = false }: { width: number, height: number, x: number, y: number, turn?: number, flip?: boolean }): Promise<{ image: KeptImage, frame: Frame, said: readonly string[] }> {
  const { drawn, said } = await pieceBy(code, about, { width, height, left: 0, top: 0 }, null, placedOn({ width, height, scale: 100, turn, flip }, [x, y], { width, height, left: 0, top: 0 }))
  const { image, frame } = await keep(host, drawn)
  keepCode(image.hash, code, { frame })
  return { image, frame, said }
}

/** Writes the picture `piece`, which was added, came as into `dir`, and beside it one of the same size of all of her there, to draw by. */
export async function takeOut(host: StudioHost, { laid }: About, piece: Added, dir: string, name: string): Promise<{ path: string, guide: string }> {
  const { middle, ...drawnAs } = shapeOf(piece)
  const shape = piece.asks?.shape ?? { ...drawnAs, middle }
  const source = await kept(host, shape.image)
  const { width, height } = source
  const { onFigure } = placedOn({ ...shape, width, height }, [piece.x + middle[0], piece.y + middle[1]], { width, height, left: 0, top: 0 })
  const { ground } = await laid()
  const [figure, canvas] = [await wholeOf({ ground, base: '' }), canvasOf(ground.playback)]
  const guide = sheet(width, height)
  guide.setTransform(...onFigure)
  guide.drawImage(figure, 0, 0, canvas.width, canvas.height)
  guide.setTransform(1, 0, 0, 1, 0, 0)
  guide.drawImage(source, 0, 0)
  return { path: await host.exportPicture(dir, name, pngOf(source)), guide: await host.exportPicture(dir, copy.redrawGuide(name), pngOf(guide.canvas)) }
}

/** `piece`, which was added, with another picture: drawn by `code` over the one it came as, or the file at `path`. `size`: a canvas of another size about the same middle. */
export async function anew(host: StudioHost, about: About, piece: Added, by: { code: string, size?: readonly [number, number] } | { path: string }): Promise<Drawn<Anew | null>> {
  const { middle, ...drawnAs } = shapeOf(piece)
  const shape = piece.asks?.shape ?? { ...drawnAs, middle }
  const source = await kept(host, shape.image)
  const [wide, high] = [source.width, source.height]
  let from: Lying | undefined
  let unsure: string[] = []
  let [frame, next, said, scaled]: [Frame, HTMLCanvasElement | null, readonly string[], string | undefined] = [{ width: wide, height: high, left: 0, top: 0 }, null, [], undefined]
  if ('path' in by) {
    const unread = (error: unknown) => { throw new Unpaintable(`the picture could not be taken in (${String(error).slice(0, 160)}); it must be a png`) }
    const { size } = await host.readPicture(by.path).catch(unread)
    if (!sameShape([size.width, size.height], [wide, high])) throw new Unpaintable(`the picture is ${size.width} by ${size.height}, and that of ${piece.target} ${wide} by ${high}: of another shape it cannot take its place. Give one of the same proportions, or drop the piece and add it anew`)
    if (size.width !== wide || size.height !== high) scaled = `The picture for ${piece.target} was ${size.width} by ${size.height}: it was made ${wide} by ${high}, the size of the one it had.`
    next = await resized(host, by.path, [wide, high]).catch(unread)
  } else {
    // What was drawn by code before is given the canvas it was drawn on, so that the same code draws in the same places.
    const painted = codeOf(shape.image)
    if (!painted && asks(by.code, 'original')) unsure = [piece.target]
    frame = frameFor([wide, high], painted?.frame, by.size)
    const now = sheet(frame.width, frame.height)
    now.drawImage(source, frame.left, frame.top)
    from = originIn(shape.image, frame, painted)
    let original = now
    if (from.image !== shape.image) {
      const first = await kept(host, from.image).catch(() => null)
      if (first) (original = sheet(frame.width, frame.height)).drawImage(first, from.left, from.top)
    }
    const done = await pieceBy(by.code, about, frame, { layer: now.canvas, original: original.canvas }, placedOn({ ...shape, width: wide, height: high }, [piece.x + middle[0], piece.y + middle[1]], frame))
    said = done.said
    if (alike(done.drawn.getContext('2d')!.getImageData(0, 0, frame.width, frame.height).data, now.getImageData(0, 0, frame.width, frame.height).data)) return { made: null, same: [piece.target], said, unsure }
    next = done.drawn
  }
  const { image, frame: cut } = await keep(host, next)
  if ('code' in by) keepCode(image.hash, by.code, { frame: cut, from })
  const drawn = await drawShape(host, { ...shape, image: image.hash, width: image.width, height: image.height })
  return {
    made: { ...drawn, moved: [cut.left + image.width / 2 - frame.left - wide / 2, cut.top + image.height / 2 - frame.top - high / 2], ...(scaled ? { scaled } : {}) },
    same: [], said, unsure,
  }
}
