// A picture of another size put in a layer's place: where it lies over the layer's own box, and what of it is then
// cut out and scaled to it. All in the layer's pixels but where it says so.

export interface Size { width: number, height: number }
export interface Box { x: number, y: number, w: number, h: number }
/** The part of a picture that is there to be drawn: the rest round it is clear. In the picture's pixels. */
export interface Part extends Size { left: number, top: number }
/** Where the picture's top left corner is, and how large one of its pixels is. */
export interface Placed { x: number, y: number, scale: number }

const middled = ({ width, height }: Size, needs: Size, scale: number): Placed => ({ x: (needs.width - width * scale) / 2, y: (needs.height - height * scale) / 2, scale })

/** In the middle, as small as leaves nothing of the layer's box empty. */
export const covering = (size: Size, needs: Size): Placed => middled(size, needs, Math.max(needs.width / size.width, needs.height / size.height))

/** In the middle, as large as all of it goes in. */
export const containing = (size: Size, needs: Size): Placed => middled(size, needs, Math.min(needs.width / size.width, needs.height / size.height))

/** How small and how large it can be made. */
export const scalesOf = (size: Size, needs: Size): [number, number] => [containing(size, needs).scale / 4, covering(size, needs).scale * 8]

/** How much of the box, or of the picture where that is smaller, it always lies over. */
const LEAST = 1 / 8

/** `placed` moved by (`dx`, `dy`), never off the box. */
export function movedBy({ x, y, scale }: Placed, dx: number, dy: number, size: Size, needs: Size): Placed {
  const along = (at: number, long: number, room: number) => {
    const least = Math.min(long, room) * LEAST
    return Math.min(room - least, Math.max(least - long, at))
  }
  return { x: along(x + dx, size.width * scale, needs.width), y: along(y + dy, size.height * scale, needs.height), scale }
}

/** `placed` at another scale, what is at (`x`, `y`) staying there. */
export function scaledTo(placed: Placed, scale: number, { x, y }: { x: number, y: number }, size: Size, needs: Size): Placed {
  const [least, most] = scalesOf(size, needs)
  const next = Math.min(most, Math.max(least, scale))
  const times = next / placed.scale
  return movedBy({ x: x - (x - placed.x) * times, y: y - (y - placed.y) * times, scale: next }, 0, 0, size, needs)
}

/** What of `part` lies in the box (`from`, the part's pixels) and where (`to`); null when nothing does. */
export function cutOf({ x, y, scale }: Placed, part: Part, needs: Size): { from: Box, to: Box } | null {
  const along = (at: number, long: number, room: number) => {
    const [begin, end] = [Math.max(0, at), Math.min(room, at + long * scale)]
    // Not a sliver the arithmetic leaves.
    return end - begin < 1e-6 ? null : { from: (begin - at) / scale, of: (end - begin) / scale, begin, to: end - begin }
  }
  const [across, down] = [along(x + part.left * scale, part.width, needs.width), along(y + part.top * scale, part.height, needs.height)]
  return across && down && { from: { x: across.from, y: down.from, w: across.of, h: down.of }, to: { x: across.begin, y: down.begin, w: across.to, h: down.to } }
}

/** The sizes it is drawn at on the way from `from` to `to`, each at least half of the one before: scaled down at once by more, pixels are left out. */
export function stepsDown(from: Box, to: Box): [number, number][] {
  const steps: [number, number][] = []
  for (let k = Math.ceil(Math.log2(Math.min(from.w / to.w, from.h / to.h)) - 1e-6) - 1; k > 0; k -= 1) {
    steps.push([Math.max(1, Math.round(to.w * 2 ** k)), Math.max(1, Math.round(to.h * 2 ** k))])
  }
  return steps
}

/** The layer's new picture, exactly as large as `needs`: `part` as it is `placed`, clear where that does not reach. */
export function drawFitted(part: CanvasImageSource, of: Part, placed: Placed, needs: Size): HTMLCanvasElement {
  const sized = (width: number, height: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    return { canvas, context }
  }
  const { canvas, context } = sized(needs.width, needs.height)
  const cut = cutOf(placed, of, needs)
  if (!cut) return canvas
  let [source, { x, y, w, h }] = [part, cut.from]
  for (const [width, height] of stepsDown(cut.from, cut.to)) {
    const step = sized(width, height)
    step.context.drawImage(source, x, y, w, h, 0, 0, width, height)
    ;[source, x, y, w, h] = [step.canvas, 0, 0, width, height]
  }
  context.drawImage(source, x, y, w, h, cut.to.x, cut.to.y, cut.to.w, cut.to.h)
  return canvas
}
