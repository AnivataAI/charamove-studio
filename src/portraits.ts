// Small portraits of the figures in the library, taken from the stage when each is first shown and
// kept on this computer by package. They are only for telling the figures apart: one that is not
// there, or cannot be kept, leaves its place empty.

import { drawnBounds } from './ownership.ts'

const PREFIX = 'studio-portrait:'
/** The ids kept, oldest first. */
const KEPT = 'studio-portraits'
/** How many portraits are kept: a few dozen small pictures, so as not to crowd out drafts. */
const PORTRAITS_KEPT = 48
/** A portrait's size, twice what it is shown at. */
const SIZE = { width: 96, height: 128 }
/** How large the figure is drawn to look for where it is. */
const SCAN = 200

export function portraitOf(id: string): string | null {
  try {
    return localStorage.getItem(PREFIX + id)
  } catch {
    return null
  }
}

/** Keeps what `canvas` shows as package `id`'s portrait; false when there is nothing on it yet. */
export function keepPortrait(id: string, canvas: HTMLCanvasElement): boolean {
  const scale = SCAN / Math.max(canvas.width, canvas.height, 1)
  const scan = new OffscreenCanvas(Math.max(1, Math.round(canvas.width * scale)), Math.max(1, Math.round(canvas.height * scale))).getContext('2d', { willReadFrequently: true })
  if (!scan) return false
  scan.drawImage(canvas, 0, 0, scan.canvas.width, scan.canvas.height)
  const drawn = drawnBounds(scan.getImageData(0, 0, scan.canvas.width, scan.canvas.height))
  if (!drawn) return false
  const [x, y, w, h] = [drawn.left / scale, drawn.top / scale, (drawn.right - drawn.left) / scale, (drawn.bottom - drawn.top) / scale]
  const portrait = document.createElement('canvas')
  portrait.width = SIZE.width
  portrait.height = SIZE.height
  const context = portrait.getContext('2d')
  if (!context) return false
  const fit = Math.min(SIZE.width / w, SIZE.height / h)
  context.imageSmoothingQuality = 'high'
  context.drawImage(canvas, x, y, w, h, (SIZE.width - w * fit) / 2, SIZE.height - h * fit, w * fit, h * fit)
  try {
    const kept = keptIds().filter(each => each !== id)
    kept.push(id)
    for (const old of kept.splice(0, Math.max(0, kept.length - PORTRAITS_KEPT))) localStorage.removeItem(PREFIX + old)
    localStorage.setItem(KEPT, JSON.stringify(kept))
    localStorage.setItem(PREFIX + id, portrait.toDataURL('image/webp'))
  } catch {
    // Storage full or off: it is taken again next time.
  }
  return true
}

function keptIds(): string[] {
  const kept: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '[]')
  return Array.isArray(kept) ? kept.filter(each => typeof each === 'string') : []
}

/** Forgets the portraits of packages that are gone. */
export function forgetPortraitsOf(ids: readonly string[]) {
  try {
    const kept = keptIds().filter(id => !ids.includes(id))
    for (const id of ids) localStorage.removeItem(PREFIX + id)
    localStorage.setItem(KEPT, JSON.stringify(kept))
  } catch {
    // They go when others need the room.
  }
}

/** Forgets every portrait, to make room for what matters more. */
export function forgetPortraits() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX) || key === KEPT) localStorage.removeItem(key)
  } catch {
    // Nothing kept to forget.
  }
}
