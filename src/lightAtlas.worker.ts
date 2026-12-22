// Makes a package's light atlas (./lightAtlas.ts) off the page's own thread: it takes a second or so on a large atlas.

import type { FigureLightAtlasLayer } from '@myriad-you/figure-player'
import { makeFigureLightAtlas } from '@myriad-you/figure-player'

addEventListener('message', async ({ data }: MessageEvent<{ picture: Blob, layers: FigureLightAtlasLayer[] }>) => {
  try {
    const picture = await createImageBitmap(data.picture)
    const { width, height } = picture
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    context.drawImage(picture, 0, 0)
    picture.close()
    // Only how opaque each pixel is counts, which a canvas keeps as it is.
    const { data: pixels } = context.getImageData(0, 0, width, height)
    const made = makeFigureLightAtlas(pixels, width, height, data.layers) as Uint8ClampedArray<ArrayBuffer>
    // Premultiplied, as the player takes an ImageBitmap.
    const atlas = await createImageBitmap(new ImageData(made, width, height), { premultiplyAlpha: 'premultiply' })
    postMessage(atlas, { transfer: [atlas] })
  } catch {
    postMessage(null)
  }
})
