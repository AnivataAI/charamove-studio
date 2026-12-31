// Pictures as plain pixels (straight RGBA), and what turning a LivLiv character into a figure does to them.

export interface Picture { width: number, height: number, data: Uint8ClampedArray }

/** A picture lying on the character's canvas. */
export interface Placed extends Picture { x: number, y: number }

export const blank = (width: number, height: number): Picture => ({ width, height, data: new Uint8ClampedArray(width * height * 4) })

export const copyOf = <T extends Picture>(picture: T): T => ({ ...picture, data: picture.data.slice() })

/** Where a picture has anything, on its own pixels; null when it is empty. */
export function drawnBox(picture: Picture, least = 8): [x0: number, y0: number, x1: number, y1: number] | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1]
  for (let y = 0, at = 3; y < picture.height; y += 1) {
    for (let x = 0; x < picture.width; x += 1, at += 4) {
      if (picture.data[at] < least) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      y1 = y
    }
  }
  return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1]
}

/** A placed picture cut to a box of the canvas (whole pixels). */
export function cutTo(picture: Placed, [x0, y0, x1, y1]: readonly [number, number, number, number]): Placed {
  const left = Math.max(picture.x, Math.floor(x0))
  const top = Math.max(picture.y, Math.floor(y0))
  const right = Math.min(picture.x + picture.width, Math.ceil(x1))
  const bottom = Math.min(picture.y + picture.height, Math.ceil(y1))
  const width = Math.max(1, right - left)
  const height = Math.max(1, bottom - top)
  const out = blank(width, height)
  if (right <= left || bottom <= top) return { ...out, x: left, y: top }
  for (let y = 0; y < height; y += 1) {
    const from = ((top - picture.y + y) * picture.width + left - picture.x) * 4
    out.data.set(picture.data.subarray(from, from + width * 4), y * width * 4)
  }
  return { ...out, x: left, y: top }
}

/** Cut to what is drawn; null when nothing is. */
export function trimmed(picture: Placed): Placed | null {
  const box = drawnBox(picture, 1)
  return box && cutTo(picture, [picture.x + box[0], picture.y + box[1], picture.x + box[2], picture.y + box[3]])
}

/** Its alpha times `share` at each pixel. */
export function faded(picture: Placed, share: (x: number, y: number, at: number) => number): Placed {
  const out = copyOf(picture)
  for (let y = 0, at = 0; y < picture.height; y += 1) {
    for (let x = 0; x < picture.width; x += 1, at += 1) out.data[at * 4 + 3] = Math.round(out.data[at * 4 + 3] * share(x, y, at))
  }
  return out
}

/** `over` drawn on `under`, where `under` is. */
export function drawnOver(under: Placed, over: Placed): Placed {
  const out = copyOf(under)
  for (let y = 0; y < over.height; y += 1) {
    const row = y + over.y - under.y
    if (row < 0 || row >= under.height) continue
    for (let x = 0; x < over.width; x += 1) {
      const column = x + over.x - under.x
      if (column < 0 || column >= under.width) continue
      const from = (y * over.width + x) * 4
      const to = (row * under.width + column) * 4
      const a = over.data[from + 3] / 255
      if (a === 0) continue
      const b = out.data[to + 3] / 255
      const whole = a + b * (1 - a)
      for (let channel = 0; channel < 3; channel += 1) out.data[to + channel] = (over.data[from + channel] * a + out.data[to + channel] * b * (1 - a)) / whole
      out.data[to + 3] = whole * 255
    }
  }
  return out
}

/**
 * What is drawn on a patch of skin, without the skin: a mouth's lips and inside, a shut eye's lash. The skin under it
 * is what the patch's own surroundings run into (each unknown pixel the mean of its neighbours, from coarse to fine);
 * what differs from it is the drawing, and what the drawing shuts in is the drawing's too.
 */
export function offSkin(patch: Placed, { from = 14, full = 60 } = {}): { drawing: Placed, skin: Placed } {
  const { width, height, data } = patch
  const count = width * height
  // The skin's colour, first guess: the most common one, coarsely.
  const tally = new Map<number, [count: number, r: number, g: number, b: number]>()
  for (let at = 0; at < count; at += 1) {
    if (data[at * 4 + 3] < 200) continue
    const key = (data[at * 4] >> 3) << 10 | (data[at * 4 + 1] >> 3) << 5 | data[at * 4 + 2] >> 3
    const one = tally.get(key) ?? [0, 0, 0, 0]
    one[0] += 1
    for (let channel = 0; channel < 3; channel += 1) one[channel + 1] += data[at * 4 + channel]
    tally.set(key, one)
  }
  const most = [...tally.values()].reduce((best, one) => (one[0] > best[0] ? one : best), [1, 255, 224, 210])
  const tone = [most[1] / most[0], most[2] / most[0], most[3] / most[0]]
  const off = (at: number, base: ArrayLike<number>, index: number) => Math.hypot(data[at * 4] - base[index], data[at * 4 + 1] - base[index + 1], data[at * 4 + 2] - base[index + 2])
  // Known skin: near the tone, and not beside anything that is not.
  let known = new Uint8Array(count)
  for (let at = 0; at < count; at += 1) known[at] = data[at * 4 + 3] >= 24 && off(at, tone, 0) < 42 ? 1 : 0
  const drawn = new Uint8Array(count)
  for (let at = 0; at < count; at += 1) drawn[at] = data[at * 4 + 3] >= 24 && !known[at] ? 1 : 0
  known = known.map((one, at) => {
    if (!one) return 0
    const [x, y] = [at % width, Math.floor(at / width)]
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const [nx, ny] = [x + dx, y + dy]
        if (nx >= 0 && ny >= 0 && nx < width && ny < height && drawn[ny * width + nx]) return 0
      }
    }
    return 1
  })
  const field = new Float32Array(count * 3)
  for (let at = 0; at < count; at += 1) for (let channel = 0; channel < 3; channel += 1) field[at * 3 + channel] = known[at] ? data[at * 4 + channel] : tone[channel]
  for (let pass = 0; pass < 240; pass += 1) {
    for (let y = 0; y < height; y += 1) {
      for (let x = (y + pass) & 1; x < width; x += 2) {
        const at = y * width + x
        if (known[at]) continue
        const [left, right, up, down] = [x > 0 ? at - 1 : at, x < width - 1 ? at + 1 : at, y > 0 ? at - width : at, y < height - 1 ? at + width : at]
        for (let channel = 0; channel < 3; channel += 1) field[at * 3 + channel] = (field[left * 3 + channel] + field[right * 3 + channel] + field[up * 3 + channel] + field[down * 3 + channel]) / 4
      }
    }
  }
  const share = new Float32Array(count)
  for (let at = 0; at < count; at += 1) if (data[at * 4 + 3] >= 24) share[at] = Math.min(1, Math.max(0, (off(at, field, at * 3) - from) / (full - from)))
  // What is reached from the patch's edge without crossing the drawing is skin; the rest is shut in by it.
  const outside = new Uint8Array(count)
  const queue: number[] = []
  const reach = (at: number) => {
    if (!outside[at] && share[at] < 0.5) {
      outside[at] = 1
      queue.push(at)
    }
  }
  for (let x = 0; x < width; x += 1) reach(x), reach((height - 1) * width + x)
  for (let y = 0; y < height; y += 1) reach(y * width), reach(y * width + width - 1)
  while (queue.length) {
    const at = queue.pop()!
    const x = at % width
    if (x > 0) reach(at - 1)
    if (x < width - 1) reach(at + 1)
    if (at >= width) reach(at - width)
    if (at < count - width) reach(at + width)
  }
  const drawing = copyOf(patch)
  const skin = copyOf(patch)
  for (let at = 0; at < count; at += 1) {
    const a = outside[at] ? share[at] : 1
    for (let channel = 0; channel < 3; channel += 1) {
      skin.data[at * 4 + channel] = field[at * 3 + channel]
      // The drawing's own colour, with the skin that showed through taken out.
      if (a > 0.02) drawing.data[at * 4 + channel] = field[at * 3 + channel] + (data[at * 4 + channel] - field[at * 3 + channel]) / a
    }
    drawing.data[at * 4 + 3] = a > 0.02 ? data[at * 4 + 3] * a : 0
  }
  return { drawing, skin }
}

/**
 * `under` carried on beneath what lies over it: LivLiv cuts its layers to fit one another like a jigsaw, and moved
 * apart by a pixel the cut shows. Up to `reach` pixels past its edge it takes what is drawn over it there; and so where
 * it has only a stand-in (a colour pulled straight down, as LivLiv fills what it never saw).
 */
export function carriedUnder(under: Placed, over: Placed, reach: number): Placed {
  const left = Math.max(over.x, under.x - reach)
  const top = Math.max(over.y, under.y - reach)
  const right = Math.min(over.x + over.width, under.x + under.width + reach)
  const bottom = Math.min(over.y + over.height, under.y + under.height + reach)
  if (right <= left || bottom <= top) return under
  const x = Math.min(under.x, left)
  const y = Math.min(under.y, top)
  const out: Placed = { ...blank(Math.max(under.x + under.width, right) - x, Math.max(under.y + under.height, bottom) - y), x, y }
  for (let row = 0; row < under.height; row += 1) out.data.set(under.data.subarray(row * under.width * 4, (row + 1) * under.width * 4), ((row + under.y - y) * out.width + under.x - x) * 4)
  const { width, height, data } = out
  const above = (at: number) => {
    const px = at % width + x - over.x
    const py = Math.floor(at / width) + y - over.y
    return px < 0 || py < 0 || px >= over.width || py >= over.height ? -1 : (py * over.width + px) * 4
  }
  const covered = (at: number) => {
    const from = above(at)
    return from >= 0 && over.data[from + 3] > 250
  }
  // Pulled straight down: the same colour for this far, up and down together.
  const pulled = new Uint8Array(width * height)
  for (let column = 0; column < width; column += 1) {
    let start = 0
    for (let row = 1; row <= height; row += 1) {
      const [at, before] = [(row * width + column) * 4, ((row - 1) * width + column) * 4]
      if (row < height && data[at + 3] > 250 && Math.abs(data[at] - data[before]) + Math.abs(data[at + 1] - data[before + 1]) + Math.abs(data[at + 2] - data[before + 2]) <= 6) continue
      if (row - start >= 24) for (let one = start; one < row; one += 1) pulled[one * width + column] = 1
      start = row
    }
  }
  const near = new Int16Array(width * height).fill(-1)
  let edge: number[] = []
  for (let at = 0; at < near.length; at += 1) {
    if (data[at * 4 + 3] < 250) continue
    near[at] = 0
    edge.push(at)
  }
  const taken: number[] = []
  for (let step = 1; step <= reach; step += 1) {
    const next: number[] = []
    for (const at of edge) {
      const column = at % width
      for (const beside of [column > 0 ? at - 1 : -1, column < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (beside < 0 || beside >= near.length || near[beside] >= 0 || !covered(beside)) continue
        near[beside] = step
        next.push(beside)
        taken.push(beside)
      }
    }
    edge = next
  }
  for (let at = 0; at < pulled.length; at += 1) if (pulled[at] && data[at * 4 + 3] > 0 && covered(at)) taken.push(at)
  for (const at of taken) data.set(over.data.subarray(above(at), above(at) + 4), at * 4)
  return out
}

/** `picture` within `box` of the canvas, coming in softly over `edge` pixels at its sides. */
export function softly(picture: Placed, box: readonly [number, number, number, number], edge: number): Placed {
  const cut = cutTo(picture, box)
  return faded(cut, (x, y) => Math.min(1, (x + cut.x - box[0]) / edge, (box[2] - x - cut.x) / edge, (y + cut.y - box[1]) / edge, (box[3] - y - cut.y) / edge))
}

/** Drawn `width` by `height`. Mixed as it is seen, so that what is not drawn leaves no colour at an edge. */
export function resized(picture: Picture, width: number, height: number): Picture {
  if (picture.width === width && picture.height === height) return picture
  const { data } = picture
  const out = blank(width, height)
  /** The two pixels nearest to `at`, and how far it is on the way to the second. */
  const near = (at: number, from: number, to: number): [number, number, number] => {
    const place = Math.min(from - 1, Math.max(0, (at + 0.5) * from / to - 0.5))
    const first = Math.floor(place)
    return [first, Math.min(from - 1, first + 1), place - first]
  }
  for (let y = 0; y < height; y += 1) {
    const [top, bottom, down] = near(y, picture.height, height)
    for (let x = 0; x < width; x += 1) {
      const [left, right, along] = near(x, picture.width, width)
      const to = (y * width + x) * 4
      const sum = [0, 0, 0, 0]
      for (const [row, column, share] of [[top, left, (1 - along) * (1 - down)], [top, right, along * (1 - down)], [bottom, left, (1 - along) * down], [bottom, right, along * down]] as const) {
        const from = (row * picture.width + column) * 4
        const seen = share * data[from + 3]
        for (let channel = 0; channel < 3; channel += 1) sum[channel] += seen * data[from + channel]
        sum[3] += seen
      }
      if (sum[3] > 0) for (let channel = 0; channel < 3; channel += 1) out.data[to + channel] = sum[channel] / sum[3]
      out.data[to + 3] = sum[3]
    }
  }
  return out
}

/** Two pictures on one, `over` on `under`, as large as both. */
export function joined(under: Placed, over: Placed): Placed {
  const x = Math.min(under.x, over.x)
  const y = Math.min(under.y, over.y)
  const whole = { ...blank(Math.max(under.x + under.width, over.x + over.width) - x, Math.max(under.y + under.height, over.y + over.height) - y), x, y }
  return drawnOver(drawnOver(whole, under), over)
}

/**
 * How much of an open eye's patch is the white of the eye, by pixel: what its mask says, and on from there as far as it
 * is paler and bluer than the skin it lies on. LivLiv's masks often hold only what is by the iris.
 */
export function whiteOf(patch: Placed, skin: Placed, mask: Placed | null): Float32Array {
  const { width, height, data } = patch
  const share = new Float32Array(width * height)
  const queue: number[] = []
  for (let at = 0; at < share.length; at += 1) {
    if (mask) share[at] = mask.data[at * 4 + 3] / 255 * mask.data[at * 4] / 255
    if (share[at] > 0.5) queue.push(at)
  }
  const pale = (at: number) => {
    const [r, g, b] = [data[at * 4], data[at * 4 + 1], data[at * 4 + 2]]
    if (data[at * 4 + 3] < 200 || Math.min(r, g, b) < 170) return 0
    return Math.min(1, Math.max(0, (b - r - (skin.data[at * 4 + 2] - skin.data[at * 4]) - 6) / 10))
  }
  while (queue.length) {
    const at = queue.pop()!
    const x = at % width
    for (const beside of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
      if (beside < 0 || beside >= share.length || share[beside] > 0.5) continue
      const found = pale(beside)
      if (found <= share[beside]) continue
      share[beside] = found
      if (found > 0.5) queue.push(beside)
    }
  }
  return share
}

/** A shape (1 inside, 0 out) grown by `by` pixels each way. */
export function grown(shape: ArrayLike<number>, width: number, by: number): Uint8Array {
  const out = new Uint8Array(shape.length)
  const height = shape.length / width
  for (let at = 0; at < shape.length; at += 1) {
    if (!shape[at]) continue
    const [x, y] = [at % width, Math.floor(at / width)]
    for (let row = Math.max(0, y - by); row <= Math.min(height - 1, y + by); row += 1) {
      for (let column = Math.max(0, x - by); column <= Math.min(width - 1, x + by); column += 1) out[row * width + column] = 1
    }
  }
  return out
}

/** A shape grown (or, `inward`, shrunk) as `grown` does it, by any distance as fast. */
export function spread(shape: Uint8Array, width: number, by: number, inward = false): Uint8Array {
  const height = shape.length / width
  const sought = inward ? 0 : 1
  const along = (from: Uint8Array, lines: number, length: number, start: number, step: number) => {
    const out = new Uint8Array(from.length).fill(1 - sought)
    for (let line = 0; line < lines; line += 1) {
      let last = -Infinity
      for (let one = 0; one < length + by; one += 1) {
        if (one < length && from[line * start + one * step] === sought) last = one
        if (one >= by && one - by < length && one - last <= by * 2) out[line * start + (one - by) * step] = sought
      }
    }
    return out
  }
  return along(along(shape, height, width, width, 1), width, height, 1, width)
}

/**
 * What of a drawing is only scraps about it, higher than `below` on the canvas: thin ends running far from it and loose
 * bits, `thin` pixels being thin. LivLiv cuts its layers from one picture, and what is left along the cuts goes with
 * whichever it fell to: ends of hair with the body.
 */
export function scrapsOf(picture: Placed, thin: number, below: number): { kept: Placed, scraps: Placed } | null {
  const { width, height, data } = picture
  const shape = new Uint8Array(width * height)
  for (let at = 0; at < shape.length; at += 1) shape[at] = data[at * 4 + 3] > 12 ? 1 : 0
  /** The connected pieces of a shape. */
  const piecesOf = (whole: Uint8Array) => {
    const seen = new Uint8Array(whole.length)
    const pieces: number[][] = []
    for (let first = 0; first < whole.length; first += 1) {
      if (!whole[first] || seen[first]) continue
      const piece = [first]
      seen[first] = 1
      for (let index = 0; index < piece.length; index += 1) {
        const at = piece[index]
        const x = at % width
        for (const beside of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
          if (beside < 0 || beside >= whole.length || !whole[beside] || seen[beside]) continue
          seen[beside] = 1
          piece.push(beside)
        }
      }
      pieces.push(piece)
    }
    return pieces
  }
  const main = piecesOf(spread(shape, width, thin, true)).reduce((best, one) => (one.length > best.length ? one : best), [] as number[])
  if (!main.length) return null
  const solid = new Uint8Array(shape.length)
  for (const at of main) solid[at] = 1
  const firm = spread(solid, width, thin + 1)
  const about = spread(firm, width, thin * 4)
  const loose = new Uint8Array(shape.length)
  let any = false
  for (const piece of piecesOf(shape.map((one, at) => (one && !firm[at] ? 1 : 0)))) {
    if (!piece.some(at => !about[at]) || piece.some(at => Math.floor(at / width) + picture.y >= below)) continue
    for (const at of piece) loose[at] = 1
    any = true
  }
  return any ? { kept: faded(picture, (_x, _y, at) => 1 - loose[at]), scraps: faded(picture, (_x, _y, at) => loose[at]) } : null
}

/**
 * Of a drawing, what belongs to the thing in the middle of `core`: its largest piece there, and what lies loose about
 * it there. What runs off the picture's edge (a lock of hair, a brow) is something else's. Or `only` what lies loose, where it is
 * drawn firmly: not the faint strokes of a blush.
 */
export function pieceIn(drawing: Placed, core: readonly [number, number, number, number], only: 'all' | 'loose' = 'all'): Placed | null {
  const { width, height, data } = drawing
  const of = new Int32Array(width * height).fill(-1)
  const pieces: { weight: number, edge: boolean, count: number, x: number, y: number, most: number }[] = []
  for (let first = 0; first < of.length; first += 1) {
    if (of[first] >= 0 || data[first * 4 + 3] < 40) continue
    const piece = { weight: 0, edge: false, count: 0, x: 0, y: 0, most: 0 }
    const queue = [first]
    of[first] = pieces.length
    while (queue.length) {
      const at = queue.pop()!
      const [x, y] = [at % width, Math.floor(at / width)]
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) piece.edge = true
      const [cx, cy] = [x + drawing.x, y + drawing.y]
      piece.count += 1
      piece.most = Math.max(piece.most, data[at * 4 + 3])
      piece.x += cx
      piece.y += cy
      if (cx >= core[0] && cx < core[2] && cy >= core[1] && cy < core[3]) piece.weight += data[at * 4 + 3]
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
        const [nx, ny] = [x + dx, y + dy]
        const beside = ny * width + nx
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || of[beside] >= 0 || data[beside * 4 + 3] < 40) continue
        of[beside] = pieces.length
        queue.push(beside)
      }
    }
    pieces.push(piece)
  }
  const main = pieces.reduce((best, one, index) => (one.weight > (pieces[best]?.weight ?? 0) ? index : best), -1)
  if (only === 'all' && main < 0) return null
  const own = pieces.map(({ edge, count, x, y, most }, index) => (only === 'all' && index === main) || (!edge && (only === 'all' || most > 150) && x / count >= core[0] && x / count < core[2] && y / count >= core[1] && y / count < core[3]))
  const kept = new Uint8Array(of.length)
  for (let at = 0; at < of.length; at += 1) if (of[at] >= 0 && own[of[at]]) kept[at] = 1
  // Their soft edges go with them.
  const about = grown(kept, width, 1)
  return faded(drawing, (_x, _y, at) => about[at])
}

/** What `patch` reddens of the skin `under` it, as a colour of its own to lay over it: a blush. */
export function blushOf(patch: Placed, under: Placed, kept: (x: number, y: number) => number): Placed | null {
  const out = copyOf(patch)
  const beneath = (x: number, y: number) => {
    const [px, py] = [x + patch.x - under.x, y + patch.y - under.y]
    return px < 0 || py < 0 || px >= under.width || py >= under.height ? -1 : (py * under.width + px) * 4
  }
  const each = (visit: (at: number, from: number, x: number, y: number) => void) => {
    for (let y = 0; y < patch.height; y += 1) for (let x = 0; x < patch.width; x += 1) {
      const from = beneath(x, y)
      if (from >= 0 && under.data[from + 3] > 250 && patch.data[(y * patch.width + x) * 4 + 3] > 0) visit((y * patch.width + x) * 4, from, x, y)
    }
  }
  // Redder, and hardly darker: a line or a lock of hair is darker in all three.
  const redder = (at: number, from: number) => {
    const [r, g, b] = [0, 1, 2].map(channel => under.data[from + channel] - patch.data[at + channel])
    return r > 45 ? 0 : Math.max(0, (g + b) / 2 - Math.max(0, r)) * Math.min(1, (45 - r) / 20)
  }
  const found: { much: number, at: number }[] = []
  each((at, from, x, y) => {
    const much = redder(at, from)
    if (much > 6 && patch.data[at + 3] > 200 && kept(patch.x + x, patch.y + y) > 0.9) found.push({ much, at })
  })
  if (found.length < 64) return null
  found.sort((a, b) => b.much - a.much)
  const strongest = found.slice(0, Math.max(16, Math.round(found.length * 0.03)))
  const most = strongest.at(-1)!.much
  // Laid on at most so thick, and so much stronger a colour, that the skin's own shading shows through.
  const thick = 0.7
  const tone = [0, 1, 2].map(channel => strongest.reduce((sum, { at }) => sum + patch.data[at + channel], 0) / strongest.length)
  const skin = [0, 1, 2].map(channel => { let [sum, count] = [0, 0]; each((at, from) => { if (redder(at, from) > 6) { sum += under.data[from + channel]; count += 1 } }); return sum / Math.max(1, count) })
  const color = tone.map((value, channel) => Math.min(255, Math.max(0, skin[channel] + (value - skin[channel]) / thick)))
  out.data.fill(0)
  each((at, from, x, y) => {
    out.data.set(color, at)
    out.data[at + 3] = Math.min(1, Math.max(0, redder(at, from) - 2) / most) * thick * patch.data[at + 3] * kept(patch.x + x, patch.y + y)
  })
  return trimmed(out)
}

/**
 * A brow without what it was cut out with (ends of the locks that cross it): what lies along the one smooth arc most of
 * it is drawn on, as thick as it mostly is. Turned with the brow, the rest would show.
 */
export function browOf(picture: Placed): Placed {
  const { width, height, data } = picture
  const columns: { x: number, y: number, thick: number }[] = []
  for (let x = 0; x < width; x += 1) {
    // The thickest run in the column.
    let [best, sum, from] = [{ y: 0, thick: 0 }, 0, 0]
    for (let y = 0; y <= height; y += 1) {
      const a = y < height ? data[(y * width + x) * 4 + 3] / 255 : 0
      if (a > 0.2) {
        if (sum === 0) from = y
        sum += a
      } else {
        if (sum > best.thick) best = { y: (from + y - 1) / 2, thick: sum }
        sum = 0
      }
    }
    if (best.thick > 0.5) columns.push({ x, ...best })
  }
  if (columns.length < 12) return picture
  const thicknesses = columns.map(one => one.thick).sort((a, b) => a - b)
  const usual = thicknesses[thicknesses.length >> 1]
  const middle = width / 2
  let arc: [number, number, number] = [0, 0, 0]
  let weights = columns.map(() => 1)
  for (let pass = 0; pass < 12; pass += 1) {
    // Least squares of y = a + b u + c u^2, each column counting less the further it lay off the arc before.
    const m = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
    columns.forEach(({ x, y }, index) => {
      const u = (x - middle) / middle
      const terms = [1, u, u * u]
      for (let row = 0; row < 3; row += 1) {
        for (let column = 0; column < 3; column += 1) m[row][column] += weights[index] * terms[row] * terms[column]
        m[row][3] += weights[index] * terms[row] * y
      }
    })
    for (let row = 0; row < 3; row += 1) m[row][row] += 1e-6
    for (let row = 0; row < 3; row += 1) for (let other = 0; other < 3; other += 1) {
      if (other === row) continue
      const share = m[other][row] / m[row][row]
      for (let column = row; column < 4; column += 1) m[other][column] -= share * m[row][column]
    }
    arc = [m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2]]
    weights = columns.map(({ x, y }) => {
      const u = (x - middle) / middle
      const off = (y - arc[0] - arc[1] * u - arc[2] * u * u) / Math.max(1.5, usual)
      return 1 / (1 + off * off * off * off)
    })
  }
  const reach = usual * 0.5 + 1.5
  const kept = faded(picture, (x, y) => {
    const u = (x - middle) / middle
    return Math.min(1, Math.max(0, reach + 1 - Math.abs(y - arc[0] - arc[1] * u - arc[2] * u * u)))
  })
  // An arc most of it is not on is none.
  let [before, after] = [0, 0]
  for (let at = 3; at < data.length; at += 4) {
    before += data[at]
    after += kept.data[at]
  }
  return after > before * 0.5 ? kept : picture
}
