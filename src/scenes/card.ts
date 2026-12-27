// A picture for a scene that works on one to be tried on: always the same, with something at every place.

import type { Pictures } from './room.ts'
import type { Use } from './uses.ts'

type Page = OffscreenCanvasRenderingContext2D

const ground = (page: Page, width: number, height: number, from: number, soft: boolean) => {
  const slope = page.createLinearGradient(0, 0, width, height)
  slope.addColorStop(0, `hsl(${from} 60% 25%)`)
  slope.addColorStop(1, `hsl(${from + 80} 70% 70%)`)
  page.fillStyle = slope
  page.fillRect(0, 0, width, height)
  if (soft) {
    // Lights at night: to be seen, not to be compared by.
    for (let index = 0; index < 22; index += 1) {
      page.fillStyle = `hsl(${from + index * 23} 80% 78% / ${0.2 + index % 4 * 0.12})`
      page.beginPath()
      page.arc(index * 0.618 % 1 * width, (0.1 + index * 0.382 % 1 * 0.8) * height, height * (0.02 + index % 5 * 0.012), 0, 7)
      page.fill()
    }
    return
  }
  for (let index = 0; index < 12; index += 1) {
    page.fillStyle = `hsl(${from + index * 30} 70% ${index % 2 ? 30 : 75}%)`
    page.fillRect((index % 4 + 0.2) * width / 4, (Math.floor(index / 4) + 0.2) * height / 3, width / 9, height / 7)
  }
}
/** As one stands there: a head and shoulders. */
const person = (page: Page, width: number, height: number) => {
  page.fillStyle = '#f2cdb8'
  page.beginPath()
  page.ellipse(width / 2, height * 0.42, height * 0.13, height * 0.17, 0, 0, 7)
  page.fill()
  page.fillStyle = '#39476e'
  page.beginPath()
  page.ellipse(width / 2, height * 1.02, height * 0.33, height * 0.42, 0, 0, 7)
  page.fill()
}

/** The same one by parts: the first is the hair, the second the face, the third what is worn. */
const inParts = (page: Page, width: number, height: number) => {
  for (const [colour, y, across, down] of [['#00f', 1.02, 0.33, 0.42], ['#f00', 0.4, 0.15, 0.19], ['#0f0', 0.45, 0.11, 0.13]] as const) {
    page.fillStyle = colour
    page.beginPath()
    page.ellipse(width / 2, height * y, height * across, height * down, 0, 0, 7)
    page.fill()
  }
}

/** One for all of them: WebKit has only so many canvases. */
let sheet: Page | null = null

/** `soft`: one that is good to look at. */
export function cardFor(uses: readonly Use[], width: number, height: number, soft = false): Pictures {
  const drawn = (...parts: ((page: Page, width: number, height: number) => void)[]) => {
    sheet ??= new OffscreenCanvas(width, height).getContext('2d')!
    const page = sheet
    const { canvas } = page
    // Made that size again, it is empty.
    ;[canvas.width, canvas.height] = [width, height]
    for (const part of parts) part(page, width, height)
    return canvas.transferToImageBitmap()
  }
  const [here, there] = [220, 20].map(from => (page: Page, width: number, height: number) => ground(page, width, height, from, soft))
  return {
    picture: drawn(here, person),
    ...(uses.includes('before') ? { before: drawn(here, person) } : {}),
    ...(uses.includes('after') ? { after: drawn(there, person) } : {}),
    ...(uses.includes('behind') ? { behind: drawn(here) } : {}),
    ...(uses.includes('people') ? { people: drawn(person) } : {}),
    ...(uses.includes('each') ? { each: drawn(person) } : {}),
    ...(uses.includes('parts') ? { parts: drawn(inParts) } : {}),
  }
}
