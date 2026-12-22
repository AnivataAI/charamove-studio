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
/** The least of a picture's width a bare arm is across, by its rows on average. */
const WIDE = 0.08
/** The most of a picture a patch of sleeve is that is only a scrap. */
const SCRAP = 0.01
/** Fair skin in the light, as it is drawn: a face with a blush or hair over it is pinker than the hands. */
export const FAIR: Colour = [253, 235, 231]
/** How bright (of 255) skin is that goes as pale as that. */
const BRIGHT = 230
/** How much darker (of 255) than its sides a line is. */
const DARKER = 8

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
  const near = nearSkin(skin)
  const fair = nearSkin(FAIR)
  return Math.max(...skin) >= BRIGHT ? (r, g, b) => near(r, g, b) || fair(r, g, b) : near
}

function nearSkin(skin: Colour): (r: number, g: number, b: number) => boolean {
  const [hue, strength] = hueOf(...skin)
  const light = Math.max(...skin)
  return (r, g, b) => {
    const [own, strong] = hueOf(r, g, b)
    const apart = Math.abs(own - hue)
    return Math.min(apart, 360 - apart) <= 22 && strong >= strength * 0.5 && strong <= strength + 0.3 && Math.max(r, g, b) >= light * 0.6
  }
}

interface Patch {
  pixels: number[]
  top: number
  /** Its rows' middle, each counted by how much of it is there. */
  middle: number
  /** Pixels in a row, on average. */
  wide: number
}

/** What hangs together in `mask`, side by side or one over the other. */
function patchesOf(mask: Uint8Array, width: number): Patch[] {
  const left = mask.slice()
  const patches: Patch[] = []
  const stack: number[] = []
  for (let start = 0; start < left.length; start += 1) {
    if (!left[start]) continue
    const pixels: number[] = []
    let [bottom, sum] = [0, 0]
    left[start] = 0
    stack.push(start)
    while (stack.length > 0) {
      const at = stack.pop()!
      const x = at % width
      const y = (at - x) / width
      pixels.push(at)
      sum += y
      if (y > bottom) bottom = y
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (next < 0 || next >= left.length || !left[next]) continue
        left[next] = 0
        stack.push(next)
      }
    }
    const top = Math.floor(start / width)
    patches.push({ pixels, top, middle: sum / pixels.length, wide: pixels.length / (bottom - top + 1) })
  }
  return patches
}

/** Where in `within` a drawn line runs: darker than what is on both sides of it, some way or other. */
function linesIn({ width, height, data }: Picture, within: Uint8Array): Uint8Array {
  const lines = new Uint8Array(within.length)
  const off = Math.max(2, Math.round(width / 60))
  const green = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height || data[(y * width + x) * 4 + 3] < SOLID ? 0 : data[(y * width + x) * 4 + 1])
  for (let at = 0; at < within.length; at += 1) {
    if (!within[at]) continue
    const x = at % width
    const y = (at - x) / width
    const own = data[at * 4 + 1] + DARKER
    if ([[0, 1], [1, 0], [1, 1], [1, -1]].some(([dx, dy]) => green(x + dx * off, y + dy * off) >= own && green(x - dx * off, y - dy * off) >= own)) lines[at] = 1
  }
  return lines
}

/**
 * The sleeve in an arm's `picture`: 1 where it is. `hand` is the outline of its hand, on the picture's pixels, when
 * the package has one; `skin` the colour of hers; `hangs`: the arm hangs, and is not held up for a gesture. All zero
 * when the arm is bare.
 */
export function sleeveOf({ width, height, data }: Picture, skin: Colour, hand: Rings = [], hangs = false): Uint8Array {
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
  // A cuff may be painted near the colour of skin: the line drawn between is what parts them.
  const lines = hand.length > 0 ? new Uint8Array(bare.length) : grown(linesIn({ width, height, data }, bare), width, height, LINE) // wider, to close its gaps
  for (let at = 0; at < bare.length; at += 1) {
    lines[at] &= bare[at]
    if (lines[at]) bare[at] = 0
  }
  const patches = patchesOf(bare, width)
  // With its hand known, bare arm goes on from it (a wrist's corner is small), or is a large patch (her other hand behind). Hanging, it is the
  // largest patch, as wide as an arm and not a trim, and what is below its top (fingers): a pale band is above it.
  const largest = patches.reduce<Patch | null>((most, patch) => (patch.pixels.length > (most?.pixels.length ?? 0) ? patch : most), null)
  const beside = grown(held, width, height, hand.length > 0 ? 1 : 0)
  const showsBare = hand.length === 0 && largest !== null && largest.pixels.length >= drawn * BARE && largest.wide >= width * WIDE
  for (const { pixels, middle } of patches) {
    const isBare = hand.length > 0
      ? pixels.length >= drawn * BARE || pixels.some(at => beside[at])
      : showsBare && middle > largest.top
    if (isBare) for (const at of pixels) sleeve[at] = 0
  }
  // The lines on her skin go with it.
  const near = grown(bare.map((_, at) => (sleeve[at] || data[at * 4 + 3] < SOLID ? 0 : 1)), width, height, 2 * LINE)
  for (let at = 0; at < lines.length; at += 1) if (lines[at] && near[at]) sleeve[at] = 0
  // Scraps by themselves are not hers to wear: hair and cloth left between the fingers. Nor is what lies on her bare
  // arm apart from the sleeve: a light on her skin, a bracelet, a glove. Hanging, a sleeve comes from above the bare arm.
  const skinned = new Uint8Array(bare.length)
  for (let at = 0; at < bare.length; at += 1) skinned[at] = bare[at] && !sleeve[at] ? 1 : 0
  const byBare = grown(skinned, width, height, 1)
  const worn = patchesOf(sleeve, width)
  const main = worn.reduce((most, { pixels }) => Math.max(most, pixels.length), 0)
  for (const { pixels, top, wide } of worn) {
    const apart = pixels.length < main ? pixels.some(at => byBare[at]) : hangs && showsBare && (top > largest.top || wide < width * WIDE)
    if (pixels.length < drawn * SCRAP || apart) for (const at of pixels) sleeve[at] = 0
  }
  // Its soft edge goes with it.
  const edge = grown(sleeve, width, height, LINE)
  for (let at = 0; at < sleeve.length; at += 1) if (edge[at] && data[at * 4 + 3] > 0 && data[at * 4 + 3] < SOLID) sleeve[at] = 1
  return sleeve
}
