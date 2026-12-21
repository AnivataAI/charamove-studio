// A small picture of one piece in the list: its layers cut from the atlas and drawn where they sit
// on the figure, fitted into a square. A changed colour is shown roughly (a CSS hue turn), as the
// list only needs to tell the pieces apart.

import type { Playback, Recolor } from './edits'
import { useEffect, useRef } from 'react'
import { drawnBounds } from './ownership'

const SIZE = 36
/** How wide the square a piece's drawn part is looked for in is. */
const SCAN = 256

/**
 * The atlas the thumbnails are cut from, loaded once for all of a package's rows. Only the one in
 * use is kept: a decoded atlas can be hundreds of megabytes, and each opening gets a new URL.
 */
let held: { url: string, image: Promise<HTMLImageElement> } | null = null

function image(url: string): Promise<HTMLImageElement> {
  if (held?.url !== url) {
    const loading = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('atlas'))
      img.src = url
    })
    loading.catch(() => { if (held?.url === url) held = null })
    held = { url, image: loading }
  }
  return held.image
}

interface Cut { x: number, y: number, w: number, h: number }
interface Placed { name: string, x?: number, y?: number, w?: number, h?: number, atlas?: Cut }

export function PieceThumb({ playback, atlasUrl, layers, recolor, removed }: {
  playback: Playback
  atlasUrl: string
  layers: string[]
  recolor?: Recolor
  removed?: boolean
}) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let gone = false
    const placed = (playback.layers as Placed[]).filter(layer => layers.includes(layer.name) && layer.atlas && layer.w && layer.h)
    if (placed.length === 0) return
    image(atlasUrl).then(img => {
      const target = canvas.current
      if (gone || !target) return
      const ratio = window.devicePixelRatio || 1
      target.width = SIZE * ratio
      target.height = SIZE * ratio
      const context = target.getContext('2d')
      if (!context) return
      const left = Math.min(...placed.map(layer => layer.x ?? 0))
      const top = Math.min(...placed.map(layer => layer.y ?? 0))
      const right = Math.max(...placed.map(layer => (layer.x ?? 0) + layer.w!))
      const bottom = Math.max(...placed.map(layer => (layer.y ?? 0) + layer.h!))
      /** Draws the layers with the canvas point (`x`, `y`) at the middle of a square `size` wide. */
      const draw = (to: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, size: number, scale: number, x: number, y: number) => {
        to.clearRect(0, 0, size, size)
        for (const layer of placed) {
          const cut = layer.atlas!
          to.drawImage(
            img,
            cut.x * img.naturalWidth, cut.y * img.naturalHeight, cut.w * img.naturalWidth, cut.h * img.naturalHeight,
            size / 2 + ((layer.x ?? 0) - x) * scale, size / 2 + ((layer.y ?? 0) - y) * scale,
            layer.w! * scale, layer.h! * scale,
          )
        }
      }
      // A piece split off a garment keeps the garment's whole rectangle: find what is drawn in it, small, first.
      const scan = new OffscreenCanvas(SCAN, SCAN).getContext('2d', { willReadFrequently: true })
      if (!scan) return
      const [midX, midY] = [(left + right) / 2, (top + bottom) / 2]
      const whole = SCAN / Math.max(right - left, bottom - top)
      draw(scan, SCAN, whole, midX, midY)
      // Too fine to show at that size: the whole rectangle, as it is.
      const drawn = drawnBounds(scan.getImageData(0, 0, SCAN, SCAN)) ?? { left: 0, top: 0, right: SCAN, bottom: SCAN }
      const size = SIZE * ratio
      const side = Math.max(drawn.right - drawn.left, drawn.bottom - drawn.top) / whole
      draw(context, size, size / side, midX + ((drawn.left + drawn.right) / 2 - SCAN / 2) / whole, midY + ((drawn.top + drawn.bottom) / 2 - SCAN / 2) / whole)
    }, () => {})
    return () => { gone = true }
  }, [playback, atlasUrl, layers])

  const filter = recolor
    ? `hue-rotate(${recolor.hue}deg) saturate(${100 + recolor.saturation}%) brightness(${100 + recolor.lightness / 2}%)`
    : undefined
  return <canvas ref={canvas} className={removed ? 'thumb gone' : 'thumb'} style={{ width: SIZE, height: SIZE, filter }} aria-hidden />
}
