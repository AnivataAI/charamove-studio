// A character's file (a ZIP) written, or changed with all that is not changed left in it byte for byte; and pictures as PNGs.
// Reading one to play it is LivLiv's player's own (./read.ts): that gives what is in it, and not where it lies.

import type { Picture } from './picture.ts'

const decName = new TextDecoder()
const encUtf8 = new TextEncoder()

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

/** Standard IEEE 802.3 CRC-32 (ZIP and PNG). */
function crc32(b: Uint8Array, start = 0, end = b.length): number {
  let c = 0xffffffff
  for (let i = start; i < end; i += 1) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8)
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0
const put16 = (b: Uint8Array, o: number, v: number) => { b[o] = v & 0xff; b[o + 1] = (v >>> 8) & 0xff }
const put32 = (b: Uint8Array, o: number, v: number) => {
  b[o] = v & 0xff
  b[o + 1] = (v >>> 8) & 0xff
  b[o + 2] = (v >>> 16) & 0xff
  b[o + 3] = (v >>> 24) & 0xff
}
const putBe32 = (b: Uint8Array, o: number, v: number) => {
  b[o] = (v >>> 24) & 0xff
  b[o + 1] = (v >>> 16) & 0xff
  b[o + 2] = (v >>> 8) & 0xff
  b[o + 3] = v & 0xff
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0
  for (const p of parts) total += p.length
  const out = new Uint8Array(total)
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

const SIG_LOCAL = 0x04034b50
const SIG_CD = 0x02014b50
const SIG_EOCD = 0x06054b50
const SIG_DESC = 0x08074b50
const SIG_ZIP64_LOC = 0x07064b50
const DOS_DATE_1980 = 0x21
const MAX_ENTRIES = 8192

interface ZipRecord {
  index: number
  name: string
  nameBytes: Uint8Array
  flags: number
  method: number
  crc: number
  csize: number
  usize: number
  cd: Uint8Array
  localOffset: number
  dataStart: number
  dataEnd: number
  descriptorLength: number
  descriptorProblem: boolean
  rawEnd: number
  isDirectory: boolean
}

export interface ZipArchive {
  bytes: Uint8Array
  records: ZipRecord[]
  comment: Uint8Array
  cdOffset: number
  eocdOffset: number
}

interface ZipFileView {
  root: string
  files: Map<string, ZipRecord>
}

const isZipLitter = (name: string) => {
  const base = name.slice(name.lastIndexOf('/') + 1)
  return name.endsWith('/') || name.startsWith('__MACOSX/') || base.startsWith('._') || base === '.DS_Store' || base === 'Thumbs.db'
}

const badPath = (name: string) => name.startsWith('/') || /^[A-Za-z]:/.test(name) || name.split('/').some(s => s === '..' || s === '.')

export function parseZip(b: Uint8Array): ZipArchive {
  if (b.length < 22) throw new Error('livliv-not-one')
  let e = -1
  let exact = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i -= 1) {
    if (u32(b, i) !== SIG_EOCD) continue
    if (e < 0) e = i
    if (exact < 0 && i + 22 + u16(b, i + 20) === b.length) exact = i
  }
  if (e < 0 || (exact >= 0 && exact !== e)) throw new Error('livliv-broken')
  const diskNo = u16(b, e + 4)
  const cdDisk = u16(b, e + 6)
  const onDisk = u16(b, e + 8)
  const count = u16(b, e + 10)
  const cdSize = u32(b, e + 12)
  const cdOff = u32(b, e + 16)
  const clen = u16(b, e + 20)
  if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff || (e >= 20 && u32(b, e - 20) === SIG_ZIP64_LOC)) throw new Error('livliv-large')
  if (diskNo !== 0 || cdDisk !== 0 || onDisk !== count || count > MAX_ENTRIES || cdOff + cdSize > e) throw new Error('livliv-broken')
  const comment = b.slice(e + 22, Math.min(b.length, e + 22 + clen))

  const records: ZipRecord[] = []
  for (let o = cdOff, n = 0; n < count; n += 1) {
    if (o + 46 > cdOff + cdSize || u32(b, o) !== SIG_CD) throw new Error('livliv-broken')
    const flags = u16(b, o + 8)
    const method = u16(b, o + 10)
    const crc = u32(b, o + 16)
    const csize = u32(b, o + 20)
    const usize = u32(b, o + 24)
    const nlen = u16(b, o + 28)
    const elen = u16(b, o + 30)
    const cmlen = u16(b, o + 32)
    const local = u32(b, o + 42)
    const total = 46 + nlen + elen + cmlen
    if (o + total > cdOff + cdSize) throw new Error('livliv-broken')
    const nameBytes = b.slice(o + 46, o + 46 + nlen)
    const name = decName.decode(nameBytes)
    if (local + 30 > cdOff || u32(b, local) !== SIG_LOCAL) throw new Error('livliv-broken')
    const dataStart = local + 30 + u16(b, local + 26) + u16(b, local + 28)
    const dataEnd = dataStart + csize
    if (dataEnd > cdOff) throw new Error('livliv-broken')
    let descriptorLength = 0
    let descriptorProblem = false
    if (u16(b, local + 6) & 8) {
      const at = dataEnd
      const room = (len: number) => at + len <= cdOff
      const sig = room(4) && u32(b, at) === SIG_DESC
      if (sig && room(16) && u32(b, at + 4) === crc && u32(b, at + 8) === csize && u32(b, at + 12) === usize) descriptorLength = 16
      else if (sig && room(24) && u32(b, at + 4) === crc && u32(b, at + 8) === csize && u32(b, at + 12) === 0 && u32(b, at + 16) === usize && u32(b, at + 20) === 0) descriptorLength = 24
      else if (room(12) && u32(b, at) === crc && u32(b, at + 4) === csize && u32(b, at + 8) === usize) descriptorLength = 12
      else if (room(20) && u32(b, at) === crc && u32(b, at + 4) === csize && u32(b, at + 8) === 0 && u32(b, at + 12) === usize && u32(b, at + 16) === 0) descriptorLength = 20
      else descriptorProblem = true
    }
    records.push({
      index: n, name, nameBytes, flags, method, crc, csize, usize,
      cd: b.slice(o, o + total), localOffset: local, dataStart, dataEnd,
      descriptorLength, descriptorProblem, rawEnd: dataEnd + descriptorLength,
      isDirectory: name.endsWith('/'),
    })
    o += total
  }
  const phys = [...records].sort((x, y) => x.localOffset - y.localOffset)
  for (let i = 1; i < phys.length; i += 1) if (phys[i].localOffset < phys[i - 1].rawEnd) throw new Error('livliv-broken')
  return { bytes: b, records, comment, cdOffset: cdOff, eocdOffset: e }
}

export function findZipRoot(a: ZipArchive, manifest = 'model.json'): string | null {
  const hits = a.records
    .map(r => r.name.replace(/\\/g, '/'))
    .filter(n => !isZipLitter(n) && (n === manifest || n.endsWith(`/${manifest}`)))
    .sort((x, y) => x.length - y.length)
  return hits.length ? hits[0].slice(0, hits[0].length - manifest.length) : null
}

export function zipFileView(a: ZipArchive, root: string): ZipFileView {
  const files = new Map<string, ZipRecord>()
  const seen = new Set<string>()
  for (const r of a.records) {
    const name = r.name.replace(/\\/g, '/')
    if (isZipLitter(name)) continue
    if (badPath(name) || (r.flags & 1) || seen.has(name)) throw new Error('livliv-broken')
    seen.add(name)
    if (!name.startsWith(root)) continue
    files.set(name.slice(root.length), r)
  }
  return { root, files }
}

async function transformStream(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, cap?: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter()
  const writePromise = writer.write(bytes as Uint8Array<ArrayBuffer>).then(() => writer.close())
  const reader = stream.readable.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (cap !== undefined && total > cap) throw new Error('livliv-large')
      chunks.push(value)
    }
    await writePromise
    return concatBytes(chunks)
  } finally {
    reader.releaseLock()
  }
}

export async function readZipEntry(a: ZipArchive, r: ZipRecord, cap: number): Promise<Uint8Array> {
  if (r.usize > cap) throw new Error('livliv-large')
  const body = a.bytes.subarray(r.dataStart, r.dataEnd)
  if (r.method === 0) {
    if (r.csize !== r.usize) throw new Error('livliv-broken')
    const out = body.slice()
    if (crc32(out) !== r.crc) throw new Error('livliv-broken')
    return out
  }
  if (r.method === 8) {
    const out = await transformStream(body, new DecompressionStream('deflate-raw'), Math.max(1, r.usize))
    if (out.length !== r.usize || crc32(out) !== r.crc) throw new Error('livliv-broken')
    return out
  }
  throw new Error('livliv-broken')
}

function ownRecord(
  name: Uint8Array,
  data: Uint8Array,
  offset: number,
  opts: { flags?: number, time?: number, date?: number, versionMade?: number, intAttr?: number, extAttr?: number, comment?: Uint8Array } = {},
) {
  const crc = crc32(data)
  const usize = data.length
  const flags = opts.flags ?? 0x800
  const time = opts.time ?? 0
  const date = opts.date ?? DOS_DATE_1980
  const h = new Uint8Array(30)
  put32(h, 0, SIG_LOCAL)
  put16(h, 4, 20)
  put16(h, 6, flags)
  put16(h, 8, 0)
  put16(h, 10, time)
  put16(h, 12, date)
  put32(h, 14, crc)
  put32(h, 18, usize)
  put32(h, 22, usize)
  put16(h, 26, name.length)
  const comment = opts.comment ?? new Uint8Array(0)
  const c = new Uint8Array(46)
  put32(c, 0, SIG_CD)
  put16(c, 4, opts.versionMade ?? 20)
  put16(c, 6, 20)
  put16(c, 8, flags)
  put16(c, 10, 0)
  put16(c, 12, time)
  put16(c, 14, date)
  put32(c, 16, crc)
  put32(c, 20, usize)
  put32(c, 24, usize)
  put16(c, 28, name.length)
  put16(c, 32, comment.length)
  put16(c, 36, opts.intAttr ?? 0)
  put32(c, 38, opts.extAttr ?? 0)
  put32(c, 42, offset)
  return { local: concatBytes([h, name, data]), cd: concatBytes([c, name, comment]) }
}

function endRecord(count: number, cdSize: number, cdOffset: number, comment: Uint8Array): Uint8Array {
  const end = new Uint8Array(22)
  put32(end, 0, SIG_EOCD)
  put16(end, 8, count)
  put16(end, 10, count)
  put32(end, 12, cdSize)
  put32(end, 16, cdOffset)
  put16(end, 20, comment.length)
  return concatBytes([end, comment])
}

export interface ZipNewEntry { name: string, data: Uint8Array }

/** Deterministic stored ZIP with `first` entry placed first (FORMAT.md §1 puts `model.json` first). */
export function writeZip(entries: readonly ZipNewEntry[], first = 'model.json'): Uint8Array {
  const byName = new Map(entries.map(e => [e.name, e]))
  if (byName.size !== entries.length) throw new Error('writeZip: duplicate entry name')
  const names = [...byName.keys()].sort()
  if (byName.has(first)) {
    names.splice(names.indexOf(first), 1)
    names.unshift(first)
  }
  const local: Uint8Array[] = []
  const central: Uint8Array[] = []
  let at = 0
  for (const name of names) {
    const rec = ownRecord(encUtf8.encode(name), byName.get(name)!.data, at)
    local.push(rec.local)
    central.push(rec.cd)
    at += rec.local.length
  }
  const cd = concatBytes(central)
  return concatBytes([...local, cd, endRecord(names.length, cd.length, at, new Uint8Array(0))])
}

interface ZipPatch {
  replace?: Map<number, Uint8Array>
  add?: ZipNewEntry[]
}

/**
 * Byte-preserving ZIP patcher: every untouched entry is copied byte-for-byte from local header through data
 * descriptor, with only its central-directory local offset updated.
 */
export async function patchZip(a: ZipArchive, patch: ZipPatch, cap = 256 * 1024 * 1024): Promise<{ bytes: Uint8Array, copied: number[] }> {
  const replace = new Map(patch.replace ?? [])
  const phys = [...a.records].sort((x, y) => x.localOffset - y.localOffset)
  const out: Uint8Array[] = []
  const newCd = new Map<number, Uint8Array>()
  const copied: number[] = []
  let at = 0
  for (const r of phys) {
    if (r.descriptorProblem && !replace.has(r.index)) replace.set(r.index, await readZipEntry(a, r, cap))
    if (replace.has(r.index)) {
      const t = u16(a.bytes, r.localOffset + 10)
      const d = u16(a.bytes, r.localOffset + 12)
      const cmlen = u16(r.cd, 32)
      const nlen = u16(r.cd, 28)
      const elen = u16(r.cd, 30)
      const own = ownRecord(r.nameBytes, replace.get(r.index)!, at, {
        flags: r.flags & 0x800,
        time: t,
        date: d,
        versionMade: u16(r.cd, 4),
        intAttr: u16(r.cd, 36),
        extAttr: u32(r.cd, 38),
        comment: r.cd.subarray(46 + nlen + elen, 46 + nlen + elen + cmlen),
      })
      out.push(own.local)
      newCd.set(r.index, own.cd)
      at += own.local.length
      continue
    }
    const raw = a.bytes.subarray(r.localOffset, r.rawEnd)
    out.push(raw)
    const cd = r.cd.slice()
    put32(cd, 42, at)
    newCd.set(r.index, cd)
    copied.push(r.index)
    at += raw.length
  }
  const added: Uint8Array[] = []
  for (const entry of patch.add ?? []) {
    const own = ownRecord(encUtf8.encode(entry.name), entry.data, at)
    out.push(own.local)
    added.push(own.cd)
    at += own.local.length
  }
  const cdParts = [...a.records.filter(r => newCd.has(r.index)).map(r => newCd.get(r.index)!), ...added]
  const cd = concatBytes(cdParts)
  out.push(cd, endRecord(cdParts.length, cd.length, at, a.comment))
  return { bytes: concatBytes(out), copied }
}

// ---- Pure-TS PNG encoder (8-bit straight RGBA, zlib via Web CompressionStream) ----

const PNG_SIG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  putBe32(out, 0, data.length)
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  putBe32(out, 8 + data.length, crc32(out, 4, 8 + data.length))
  return out
}

/** Encodes straight 8-bit RGBA `Picture` as a standard PNG in Node or browser with zero canvas dependency. */
export async function encodePng({ width, height, data }: Picture): Promise<Uint8Array> {
  const ihdr = new Uint8Array(13)
  putBe32(ihdr, 0, width)
  putBe32(ihdr, 4, height)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const stride = width * 4
  const raw = new Uint8Array((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const row = y * (stride + 1)
    raw[row] = 0 // filter: None
    raw.set(data.subarray(y * stride, (y + 1) * stride), row + 1)
  }
  const idat = await transformStream(raw, new CompressionStream('deflate'))
  return concatBytes([PNG_SIG, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', new Uint8Array(0))])
}
