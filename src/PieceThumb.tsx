// A small picture of one piece in the list: its layers cut from the atlas and drawn where they sit
// on the figure, fitted into a square. A changed colour is shown roughly (a CSS hue turn), as the
// list only needs to tell the pieces apart.

import type { Playback, Recolor } from './edits'
import { useEffect, useRef } from 'react'

const SIZE = 36

/** One loaded image per atlas URL, shared by every thumbnail of a package. */
const images = new Map<string, Promise<HTMLImageElement>>()

function image(url: string): Promise<HTMLImageElement> {
  let found = images.get(url)
  if (!found) {
    found = new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('atlas'))
      img.src = url
    })
    images.set(url, found)
    // Keep only the atlases of the last few packages shown.
    if (images.size > 4) images.delete(images.keys().next().value!)
  }
  return found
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
      const scale = (SIZE * ratio) / Math.max(right - left, bottom - top)
      const offsetX = (SIZE * ratio - (right - left) * scale) / 2
      const offsetY = (SIZE * ratio - (bottom - top) * scale) / 2
      context.clearRect(0, 0, target.width, target.height)
      for (const layer of placed) {
        const cut = layer.atlas!
        context.drawImage(
          img,
          Math.round(cut.x * img.naturalWidth), Math.round(cut.y * img.naturalHeight),
          Math.round(cut.w * img.naturalWidth), Math.round(cut.h * img.naturalHeight),
          offsetX + ((layer.x ?? 0) - left) * scale, offsetY + ((layer.y ?? 0) - top) * scale,
          layer.w! * scale, layer.h! * scale,
        )
      }
    }, () => {})
    return () => { gone = true }
  }, [playback, atlasUrl, layers])

  const filter = recolor
    ? `hue-rotate(${recolor.hue}deg) saturate(${100 + recolor.saturation}%) brightness(${100 + recolor.lightness / 2}%)`
    : undefined
  return <canvas ref={canvas} className={removed ? 'thumb gone' : 'thumb'} style={{ width: SIZE, height: SIZE, filter }} aria-hidden />
}
