// How an action's pictures are laid on one large picture, and what an engine is told of it. Every cell of an
// action is of one size and they stand in even rows, so that an engine that knows none of these files can cut
// them by counting; what is empty all through is left out, and where it was is told.

/** The largest picture that any engine and any phone still takes, pixels a side. */
export const LARGEST = 4096
/** Empty all round each picture, pixels: what stands beside it does not shine in when it is drawn smaller. */
export const EDGE = 2
/** The Godot resource with all of an export's actions. */
export const FOR_GODOT = 'sprite-frames.tres'

export interface Box { x: number, y: number, width: number, height: number }
export interface Size { width: number, height: number }

/** Where there is anything in a picture of RGBA bytes; null when nothing is. */
export function boundsOf(data: Uint8ClampedArray, { width, height }: Size): Box | null {
  const pixels = new Uint32Array(data.buffer, data.byteOffset, width * height)
  // The highest byte on every computer there is a studio for.
  const drawn = (x: number, y: number) => pixels[y * width + x] >>> 24 !== 0
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y += 1) {
    let x = 0
    while (x < width && !drawn(x, y)) x += 1
    if (x === width) continue
    if (top === height) top = y
    bottom = y
    left = Math.min(left, x)
    let end = width - 1
    while (end > right && !drawn(end, y)) end -= 1
    right = Math.max(right, end)
  }
  return bottom < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

/** A box round both. */
export function around(a: Box | null, b: Box | null): Box | null {
  if (!a || !b) return a ?? b
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)]
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y }
}

/** How `count` cells round a picture of `size` are laid; null when they are too many for one sheet. */
export function layout(count: number, { width, height }: Size): { columns: number, rows: number, cell: Size, size: Size } | null {
  const cell = { width: width + 2 * EDGE, height: height + 2 * EDGE }
  let best: { columns: number, rows: number, size: Size } | null = null
  for (let columns = 1; columns <= Math.min(count, Math.floor(LARGEST / cell.width)); columns += 1) {
    const rows = Math.ceil(count / columns)
    const size = { width: columns * cell.width, height: rows * cell.height }
    if (size.height > LARGEST) continue
    // As near a square as goes, and of those as small as goes.
    const [long, was] = [Math.max(size.width, size.height), best ? Math.max(best.size.width, best.size.height) : Infinity]
    if (long < was || (long === was && size.width * size.height < best!.size.width * best!.size.height)) best = { columns, rows, size }
  }
  return best && { ...best, cell }
}

/** An action as it is drawn whole: how many different pictures it has, and where in the frame there is anything. */
export interface Drawing { count: number, box: Box }

/** The frame's size at `width` across. */
export const sizeAt = (frame: Size, width: number): Size => (width === frame.width ? { width, height: frame.height } : { width, height: Math.max(2, 2 * Math.round(width * frame.height / frame.width / 2)) })

/** `box`, of `frame`, when that is drawn as large as `size`; a pixel wider all round, where it is not the same. */
export function boxAt(box: Box, frame: Size, size: Size): Box {
  if (size.width === frame.width && size.height === frame.height) return box
  const [across, down] = [size.width / frame.width, size.height / frame.height]
  const [x, y] = [Math.max(0, Math.floor(box.x * across) - 1), Math.max(0, Math.floor(box.y * down) - 1)]
  return { x, y, width: Math.min(size.width, Math.ceil((box.x + box.width) * across) + 1) - x, height: Math.min(size.height, Math.ceil((box.y + box.height) * down) + 1) - y }
}

/** How large the frame can be for each of `drawings` to go on one sheet: all of them alike, or she would jump from one to the other. Never larger than it is. */
export function fitting(frame: Size, drawings: readonly Drawing[]): Size {
  for (let width = frame.width; width > 16; width -= 2) {
    const size = sizeAt(frame, width)
    if (drawings.every(({ count, box }) => layout(count, boxAt(box, frame, size)))) return size
  }
  return sizeAt(frame, 16)
}

/** Frames a second an action is offered at: in a loop these always come out whole. */
export const RATES = [10, 20, 30, 60]

/** `fps`, or the most frames a second of `rates` below it, at which `seconds` go on one sheet with `box` of each as large as it is; the fewest when none do. */
export const rateFor = (box: Size, seconds: number, rates: readonly number[], fps: number) => [...rates.filter(rate => rate < fps), fps].filter(rate => layout(Math.round(seconds * rate), box)).at(-1) ?? rates[0]

/** One action on its sheet. */
export interface Sheet {
  clip: string
  loop: boolean
  fps: number
  /** The frame she is seen in, whole. */
  frame: Size
  /** What of it is in a cell. */
  box: Box
  columns: number
  rows: number
  cell: Size
  size: Size
  /** For each frame in turn, which cell has its picture: what is held is there once. */
  cells: readonly number[]
}

/** Where on the sheet the picture in `cell` is, without the empty edge. */
export const placeIn = ({ columns, cell, box }: Pick<Sheet, 'columns' | 'cell' | 'box'>, index: number): Box => ({
  x: (index % columns) * cell.width + EDGE,
  y: Math.floor(index / columns) * cell.height + EDGE,
  width: box.width,
  height: box.height,
})

const short = ({ width, height }: Size) => ({ w: width, h: height })
const long = ({ x, y, ...size }: Box) => ({ x, y, ...short(size) })

/**
 * What is beside the sheet: the fields that Aseprite writes, which Phaser reads, and `animations`, by which PixiJS
 * does. Phaser wants the frames called 0, 1, 2...
 */
export function describe(sheet: Sheet): object {
  const { clip, loop, fps, frame, box, columns, rows, cell, size, cells } = sheet
  // Whole milliseconds, which add up to the action's length.
  const at = (index: number) => Math.round(index * 1000 / fps)
  return {
    frames: Object.fromEntries(cells.map((index, each) => [String(each), {
      frame: long(placeIn(sheet, index)),
      rotated: false,
      trimmed: box.width !== frame.width || box.height !== frame.height,
      spriteSourceSize: long(box),
      sourceSize: short(frame),
      duration: at(each + 1) - at(each),
    }])),
    animations: { [clip]: cells.map((_, each) => String(each)) },
    meta: {
      app: 'Charamove Studio',
      version: '1',
      image: `${clip}.png`,
      format: 'RGBA8888',
      size: short(size),
      scale: '1',
      frameTags: [{ name: clip, from: 0, to: cells.length - 1, direction: 'forward' }],
      fps,
      loop,
      grid: { columns, rows, cell: short(cell) },
    },
  }
}

/** All of `sheets` as one SpriteFrames of Godot 4, which an AnimatedSprite2D takes as it is. */
export function forGodot(sheets: readonly Sheet[]): string {
  const cells = sheets.flatMap((sheet, at) => [...new Set(sheet.cells)].map(index => {
    const { x, y, width, height } = placeIn(sheet, index)
    const { box, frame } = sheet
    return `[sub_resource type="AtlasTexture" id="of_${at}_${index}"]\natlas = ExtResource("${at}")\nregion = Rect2(${x}, ${y}, ${width}, ${height})\nmargin = Rect2(${box.x}, ${box.y}, ${frame.width - width}, ${frame.height - height})\nfilter_clip = true\n`
  }))
  const animations = sheets.map(({ clip, loop, fps, cells }, at) => `{\n"frames": [${cells.map(index => `{\n"duration": 1.0,\n"texture": SubResource("of_${at}_${index}")\n}`).join(', ')}],\n"loop": ${loop},\n"name": &"${clip}",\n"speed": ${fps.toFixed(1)}\n}`)
  return [
    '[gd_resource type="SpriteFrames" format=3]\n',
    ...sheets.map(({ clip }, at) => `[ext_resource type="Texture2D" path="${clip}.png" id="${at}"]`),
    '',
    ...cells,
    `[resource]\nanimations = [${animations.join(', ')}]\n`,
  ].join('\n')
}

/** `clips` with none twice: a later one of the same name has a number. */
export function apart(clips: readonly string[]): string[] {
  const taken = new Set<string>()
  return clips.map(clip => {
    let name = clip
    for (let n = 2; taken.has(name); n += 1) name = `${clip.slice(0, 60)}-${n}`
    taken.add(name)
    return name
  })
}
