// A canvas as a PNG's bytes.

/** Not `toBlob`: it waits until the page is idle, and with a figure moving that is a second or more. */
export function pngOf(canvas: HTMLCanvasElement): Uint8Array {
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), byte => byte.charCodeAt(0))
}
