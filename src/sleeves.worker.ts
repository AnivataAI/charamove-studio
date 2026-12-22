// Finds the sleeves in a package's arm pictures and whose they are, off the page's own thread: a tenth of a second for each picture.

import type { Rgb } from './colour'
import type { Sleeve, SleevesAsked } from './sleeveMarks'
import { middleColour, ownerOf } from './sleeveOwner'
import { FAIR, sleeveOf } from './sleeves'

addEventListener('message', async ({ data }: MessageEvent<SleevesAsked>) => {
  try {
    const atlas = await createImageBitmap(data.atlas)
    const cut = ({ x, y, w, h }: SleevesAsked['arms'][number]['atlas']): ImageData | null => {
      // As the player and the edit program take a cut: its corner and its size each to the nearest pixel.
      const [left, top, width, height] = [x * atlas.width, y * atlas.height, w * atlas.width, h * atlas.height].map(Math.round)
      if (width < 1 || height < 1) return null
      const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
      context.drawImage(atlas, left, top, width, height, 0, 0, width, height)
      return context.getImageData(0, 0, width, height)
    }
    const colourOf = (cuts: SleevesAsked['garments'][number]['atlas']) => {
      const colours = cuts.flatMap(each => middleColour(cut(each)?.data ?? new Uint8ClampedArray()) ?? [])
      return colours.length > 0 ? colours.slice(0, 3) as Rgb : undefined
    }
    const garments = data.garments.map(({ target, side, atlas: cuts }) => ({ target, side, colour: colourOf(cuts) }))
    /** Her skin, for the pictures that do not say it. */
    const skin = data.arms.find(arm => arm.skin)?.skin ?? (data.face && colourOf([data.face])) ?? FAIR
    /** Whose the sleeve of each side is, by the first picture of that arm. */
    const owners = new Map<string, string | undefined>()
    const found: Sleeve[] = []
    for (const { layer, side, hangs, atlas: at, redrawn, x, y, w, h, hand, skin: own } of data.arms) {
      const picture = redrawn ? new ImageData(redrawn.pixels as Uint8ClampedArray<ArrayBuffer>, redrawn.width, redrawn.height) : cut(at)
      if (!picture) continue
      const { width, height } = picture
      const sleeve = sleeveOf(picture, own ?? skin, hand.map(ring => ring.map(([px, py]) => [px * width / w, py * height / h])), hangs)
      const colour = middleColour(picture.data, sleeve)
      // Hanging comes first: an arm bare there wears no sleeve held up, only what is on her wrist.
      if (!owners.has(side)) owners.set(side, colour && ownerOf(side, colour, garments))
      const target = owners.get(side)
      if (target === undefined) continue
      // On the canvas's pixels, as a step places it.
      const mask = { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)), pixels: new Uint8ClampedArray(Math.max(1, Math.round(w)) * Math.max(1, Math.round(h)) * 4) }
      for (let to = 0; to < mask.width * mask.height; to += 1) {
        const across = Math.min(width - 1, Math.floor((to % mask.width + 0.5) / mask.width * width))
        const down = Math.min(height - 1, Math.floor((Math.floor(to / mask.width) + 0.5) / mask.height * height))
        if (sleeve[down * width + across]) mask.pixels.fill(255, to * 4, to * 4 + 4)
      }
      found.push({ target, layer, mask, x, y })
    }
    postMessage(found, { transfer: found.map(({ mask }) => mask.pixels.buffer) })
  } catch {
    postMessage(null)
  }
})
