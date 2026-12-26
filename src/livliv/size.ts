// How large a picture is, as its first bytes say, without unpacking it: a few kilobytes can unpack to gigabytes.

/** The bytes of a file it takes to tell. */
const HEAD = 30

/** Its width and height; undefined for what is neither a PNG nor a WebP, the two a character's pictures come in. */
export async function sizeOf(picture: Blob): Promise<[number, number] | undefined> {
  const bytes = new DataView(await picture.slice(0, HEAD).arrayBuffer())
  const word = (at: number) => String.fromCharCode(...[0, 1, 2, 3].map(by => bytes.getUint8(at + by)))
  if (bytes.byteLength < HEAD) return undefined
  if (bytes.getUint32(0) === 0x89504e47 && word(12) === 'IHDR') return [bytes.getUint32(16), bytes.getUint32(20)]
  if (word(0) !== 'RIFF' || word(8) !== 'WEBP') return undefined
  const three = (at: number) => bytes.getUint16(at, true) + bytes.getUint8(at + 2) * 65536
  switch (word(12)) {
    case 'VP8X': return [three(24) + 1, three(27) + 1]
    case 'VP8L': { const both = bytes.getUint32(21, true); return [(both & 0x3fff) + 1, ((both >>> 14) & 0x3fff) + 1] }
    case 'VP8 ': return [bytes.getUint16(26, true) & 0x3fff, bytes.getUint16(28, true) & 0x3fff]
  }
  return undefined
}
