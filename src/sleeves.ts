// Which pixels of an arm's picture are its sleeve: all that is drawn but the hand and any bare arm. An arm is
// one picture, sleeve and skin together, so a garment changed takes its sleeves along only by a mask of them.

/** Straight 8-bit RGBA, rows top to bottom. */
export interface Picture {
  width: number
  height: number
  data: Uint8ClampedArray
}

/** Rings of points, filled by the even-odd rule. */
export type Rings = readonly (readonly (readonly number[])[])[]

type Colour = readonly [number, number, number]

/** How opaque (of 255) a pixel counts from: what the edit program takes in a mask. */
const SOLID = 128
/** How far (pixels) past its outline a hand still goes: its line is drawn on the edge. */
const LINE = 2
/** The least of a picture a patch of skin colour is to be bare arm, and not a flower on the sleeve. */
const BARE = 0.015

/** Marks what `rings` hold, scan line by scan line, in a mask of `width` × `height`. */
export function fillRings(rings: Rings, width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height)
  for (let y = 0; y < height; y += 1) {
    const crossings: number[] = []
    for (const ring of rings) {
      for (let at = 0; at < ring.length; at += 1) {
        const [ax, ay] = ring[at]
        const [bx, by] = ring[(at + 1) % ring.length]
        if ((ay <= y + 0.5) !== (by <= y + 0.5)) crossings.push(ax + (y + 0.5 - ay) / (by - ay) * (bx - ax))
      }
    }
    crossings.sort((a, b) => a - b)
    for (let at = 0; at + 1 < crossings.length; at += 2) {
      const from = Math.max(0, Math.ceil(crossings[at] - 0.5))
      const to = Math.min(width, Math.ceil(crossings[at + 1] - 0.5))
      if (from < to) mask.fill(1, y * width + from, y * width + to)
    }
  }
  return mask
}

/** `mask` grown by `by` pixels each way. */
function grown(mask: Uint8Array, width: number, height: number, by: number): Uint8Array {
  let from = mask
  for (const [step, inRow] of [[1, true], [width, false]] as const) {
    const to = from.slice()
    for (let at = 0; at < from.length; at += 1) {
      if (!from[at]) continue
      const x = at % width
      const y = (at - x) / width
      const before = Math.min(by, inRow ? x : y)
      const after = Math.min(by, inRow ? width - 1 - x : height - 1 - y)
      for (let off = -before; off <= after; off += 1) to[at + off * step] = 1
    }
    from = to
  }
  return from
}

/** Hue in degrees, and how strong it is beside the brightest channel. */
function hueOf(r: number, g: number, b: number): [number, number] {
  const top = Math.max(r, g, b)
  const range = top - Math.min(r, g, b)
  if (range === 0) return [0, 0]
  const hue = top === r ? (g - b) / range : top === g ? 2 + (b - r) / range : 4 + (r - g) / range
  return [(hue * 60 + 360) % 360, range / top]
}

/** Whether a colour is `skin` in light or shade: a white cuff has no hue to speak of, a coloured one another. */
function skinLike(skin: Colour): (r: number, g: number, b: number) => boolean {
  const [hue, strength] = hueOf(...skin)
  const light = Math.max(...skin)
  return (r, g, b) => {
    const [own, strong] = hueOf(r, g, b)
    const apart = Math.abs(own - hue)
    return Math.min(apart, 360 - apart) <= 22 && strong >= strength * 0.5 && strong <= strength + 0.3 && Math.max(r, g, b) >= light * 0.6
  }
}

/**
 * The sleeve in an arm's `picture`: 1 where it is. `hand` is the outline of its hand, on the picture's pixels, when
 * the package has one; `skin` the colour of hers. All zero when the arm is bare.
 */
export function sleeveOf({ width, height, data }: Picture, skin: Colour, hand: Rings = []): Uint8Array {
  const held = grown(fillRings(hand, width, height), width, height, hand.length > 0 ? LINE : 0)
  const isSkin = skinLike(skin)
  const sleeve = new Uint8Array(width * height)
  const bare = new Uint8Array(width * height)
  let drawn = 0
  for (let at = 0; at < sleeve.length; at += 1) {
    if (data[at * 4 + 3] < SOLID) continue
    drawn += 1
    if (held[at]) continue
    sleeve[at] = 1
    if (isSkin(data[at * 4], data[at * 4 + 1], data[at * 4 + 2])) bare[at] = 1
  }
  // Bare arm: skin colour in one patch, large enough or going on from the hand.
  const stack: number[] = []
  for (let start = 0; start < bare.length; start += 1) {
    if (bare[start] !== 1) continue
    const patch: number[] = []
    let touches = 0
    bare[start] = 2
    stack.push(start)
    while (stack.length > 0) {
      const at = stack.pop()!
      patch.push(at)
      const x = at % width
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (next < 0 || next >= bare.length) continue
        if (held[next]) touches += 1
        if (bare[next] !== 1) continue
        bare[next] = 2
        stack.push(next)
      }
    }
    if (patch.length >= drawn * BARE || (touches > 0 && patch.length >= drawn * BARE / 5)) for (const at of patch) sleeve[at] = 0
  }
  return sleeve
}
