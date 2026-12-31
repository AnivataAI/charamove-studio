import type { StudioHost } from '../host.ts'
import type { Picture } from './picture.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { inflateSync } from 'node:zlib'
import { modelFiles, packageModelJson } from '@livliv-dev/player'
import { readModel } from '@livliv-dev/player/runtime'
import { writeOut } from '../exporting.ts'
import { exportToLivLiv } from './exportLivLiv.ts'
import { readLivLiv } from './read.ts'
import { encodePng, findZipRoot, parseZip, patchZip, readZipEntry, writeZip, zipFileView } from './zip.ts'

/** Minimal Node PNG decoder (8-bit RGB/RGBA, non-interlaced) for testing against real Charamove fixture atlases. */
function decodePngNode(buf: Uint8Array): Picture {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  let width = 0
  let height = 0
  let colorType = 6
  const idats: Uint8Array[] = []
  let off = 8
  while (off + 8 <= buf.length) {
    const len = view.getUint32(off)
    const type = String.fromCharCode(buf[off + 4], buf[off + 5], buf[off + 6], buf[off + 7])
    const payload = buf.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') {
      width = view.getUint32(off + 8)
      height = view.getUint32(off + 12)
      colorType = buf[off + 17]
    } else if (type === 'IDAT') {
      idats.push(payload)
    } else if (type === 'IEND') break
    off += 12 + len
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 4
  const totalLen = idats.reduce((s, c) => s + c.length, 0)
  const joined = new Uint8Array(totalLen)
  let pos = 0
  for (const c of idats) { joined.set(c, pos); pos += c.length }
  const raw = inflateSync(joined)
  const stride = width * bpp
  const recon = new Uint8Array(height * stride)
  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c
    const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)]
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
  }
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]
    const rowIn = y * (stride + 1) + 1
    const rowOut = y * stride
    for (let x = 0; x < stride; x += 1) {
      const val = raw[rowIn + x]
      const a = x >= bpp ? recon[rowOut + x - bpp] : 0
      const b = y > 0 ? recon[rowOut - stride + x] : 0
      const c = y > 0 && x >= bpp ? recon[rowOut - stride + x - bpp] : 0
      recon[rowOut + x] = (
        filter === 0 ? val
          : filter === 1 ? val + a
            : filter === 2 ? val + b
              : filter === 3 ? val + ((a + b) >> 1)
                : val + paeth(a, b, c)
      ) & 0xff
    }
  }
  if (bpp === 4) return { width, height, data: new Uint8ClampedArray(recon) }
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i += 1) {
    rgba[i * 4] = recon[i * 3]
    rgba[i * 4 + 1] = recon[i * 3 + 1]
    rgba[i * 4 + 2] = recon[i * 3 + 2]
    rgba[i * 4 + 3] = 255
  }
  return { width, height, data: rgba }
}

const layerOf = (model: Record<string, unknown>, id: string) => (model.layers as { id: string, x: number, y: number, w: number, h: number }[]).find(layer => layer.id === id)
const hasEyes = (model: Record<string, unknown>) => layerOf(model, 'eye_L') !== undefined && layerOf(model, 'eye_R') !== undefined

const FIXTURE = (rel: string) => new URL(`../../player/${rel}`, import.meta.url)

test('zip writer, PNG encoder, and byte-preserving patchZip round-trip identically', async () => {
  const img: Picture = { width: 4, height: 3, data: new Uint8ClampedArray(4 * 3 * 4).fill(180) }
  const png = await encodePng(img)
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const decoded = decodePngNode(png)
  assert.equal(decoded.width, 4)
  assert.equal(decoded.height, 3)
  assert.deepEqual([...decoded.data], [...img.data])

  const untouched = new Uint8Array([9, 8, 7, 6, 5, 4, 3, 2, 1])
  const baseZip = writeZip([
    { name: 'textures/a.png', data: png },
    { name: 'LICENSE.txt', data: untouched },
    { name: 'model.json', data: new TextEncoder().encode('{"a":1}') },
  ], 'model.json')
  const archive = parseZip(baseZip)
  assert.equal(archive.records[0].name, 'model.json')
  const root = findZipRoot(archive, 'model.json')
  assert.equal(root, '')
  const view = zipFileView(archive, root!)
  const patched = await patchZip(archive, {
    replace: new Map([[view.files.get('model.json')!.index, new TextEncoder().encode('{"a":2}')]]),
  })
  const after = parseZip(patched.bytes)
  const afterView = zipFileView(after, '')
  assert.deepEqual(await readZipEntry(after, afterView.files.get('textures/a.png')!, 1e6), png)
  assert.deepEqual(await readZipEntry(after, afterView.files.get('LICENSE.txt')!, 1e6), untouched)
  assert.equal(new TextDecoder().decode(await readZipEntry(after, afterView.files.get('model.json')!, 1e6)), '{"a":2}')
})

test('real Charamove test-figure exports to a valid LivLiv v4 package readable by @livliv-dev/player', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const { bytes, model, report } = await exportToLivLiv(manifest.anime25dPlayback, atlas, 'TestFigure')

  assert.ok(bytes.length > 1000)
  assert.equal(hasEyes(model), true)
  assert.equal(layerOf(model, 'brows') !== undefined, true)
  assert.ok(report.kept.mouths.includes('closed') && report.kept.mouths.includes('open'))
  assert.equal(report.lost.gestureArms, 0)

  // Verify the exported ZIP passes `@livliv-dev/player`'s unzip, `readModel`, AND Studio's own `readLivLiv`!
  const files = await modelFiles(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  const at = packageModelJson(files.keys())
  assert.equal(at, 'model.json')
  const parsed = readModel(JSON.parse(await files.get(at!)!.text()))
  assert.equal(parsed.format, 'livliv-model')
  assert.equal(parsed.version, 4)
  assert.ok(parsed.layers.some(l => l.role === 'eye_L' && l.mask))
  assert.ok(parsed.layers.some(l => l.role === 'iris_L' && l.clip === 'eye_L'))
  assert.ok(parsed.layers.some(l => l.role === 'lid_L'))
  assert.ok(parsed.layers.some(l => l.role === 'mouth' && (l.frames?.length ?? 0) >= 2))
  assert.ok(parsed.layers.some(l => l.id === 'brows'))

  const liv = await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  assert.equal(liv.about.name, 'TestFigure')
  assert.equal(liv.about.watermark.kind, 'none')
  // A picture of her at rest is the format's cover; its preview is a moving one.
  assert.ok(files.has('cover.png'))
  assert.equal((JSON.parse(await files.get(at!)!.text()) as { files: Record<string, string> }).files.cover, 'cover.png')
  // Where the head meets the neck, not where the neck ends.
  const { face, mouth, neckBottom } = manifest.anime25dPlayback.anchors
  const neck = (model.anchors as { neck_y: number }).neck_y
  const height = face.y1 - face.y0
  assert.ok(neck > mouth.y1 && neck < neckBottom)
  assert.ok(Math.abs(neck - Math.max(face.y1 - 0.15 * height, neckBottom - 0.24 * height)) < 0.01)
})

test('real Charamove bake-figure with gesture arms and partProfile exports cleanly with honest loss accounting', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('rust/fixtures/bake-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('rust/fixtures/bake-figure/atlas.png')))
  const { bytes, model, report } = await exportToLivLiv(manifest.anime25dPlayback, atlas, 'BakeFigure')

  assert.ok(report.lost.gestureArms > 0, 'bake-figure arm-variant layers must be accounted as dropped')
  assert.equal(hasEyes(model), true)
  const liv = await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  assert.equal(liv.model.layers.some(l => l.role?.includes('arm')), false)
})

test('v9 removable pieces become LivLiv 4.3 toggles, partProfile chains become rig.chains, and turnKeyforms become keyforms.json', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const base = manifest.anime25dPlayback
  // Upgrade in memory to v9 with a removable headwear piece, a chain, and a turnKeyform lattice.
  const firstLayer = base.layers[0]
  const upgraded = {
    ...base,
    kind: 'myriad-figure',
    version: 9,
    credits: [{ name: 'Anime2.5DRig' }],
    layers: [
      ...base.layers,
      { ...firstLayer, name: 'headwear:hat', role: 'headwear', group: 'head', depth: 1.1, piece: 'headwear:hat' },
      { ...firstLayer, name: 'headwear:ribbon', role: 'headwear', group: 'head', depth: 1.2, piece: 'headwear:ribbon' },
    ],
    pieces: {
      version: 1,
      // The hat is drawn whole under the ribbon: the ribbon comes off. Nobody says what is under the hat.
      pieces: [
        { id: 'headwear:hat', label: 'Hat', kind: 'accessory', hiddenComplete: true, source: 'human' },
        { id: 'headwear:ribbon', label: 'Silk Ribbon', kind: 'accessory', over: ['headwear:hat'], source: 'human' },
      ],
    },
    partProfile: {
      version: 1,
      source: 'human',
      parts: [{
        name: 'ribbon', layer: 'headwear:ribbon', separate: true,
        box: [0, 0, 100, 100], anchor: [50, 10], bone: 'head', motion: 'dangle', material: 'ribbon', stiffness: 0.4, weight: 0.5,
        chains: [{ joints: [[50, 10], [50, 50], [55, 90]] }],
      }],
    },
    turnKeyforms: {
      face: {
        plus: { box: [0, 0, base.pixelCanvas.width, base.pixelCanvas.height], grid: 3, back: new Array(18).fill(0).map((_, i) => (i % 2 === 0 ? -12 : 0)) },
        minus: { box: [0, 0, base.pixelCanvas.width, base.pixelCanvas.height], grid: 3, back: new Array(18).fill(0).map((_, i) => (i % 2 === 0 ? 12 : 0)) },
      },
      ...Object.fromEntries([['front-hair', 20], ['back-hair', -8]].map(([part, by]) => [part, Object.fromEntries([['plus', -by], ['minus', by]].map(([way, x]) => [way, { box: [0, 0, base.pixelCanvas.width, base.pixelCanvas.height], grid: 3, back: new Array(18).fill(0).map((_, i) => (i % 2 === 0 ? x : 0)) }]))])),
    },
  }
  const { bytes, report } = await exportToLivLiv(upgraded, atlas, 'V9Char')
  assert.equal(report.kept.toggles, 1)
  assert.equal(report.kept.chains, 1)

  const liv = await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  assert.equal(liv.model.toggles?.length, 1)
  assert.equal(liv.model.toggles?.[0].label?.en, 'Silk Ribbon')
  assert.equal(liv.model.rig?.chains?.length, 1)
  assert.ok(liv.keyforms && liv.keyforms.version === 1 && liv.keyforms.keys.length === 2)
  // Her back hair goes its own way, which is not that of the hair in front.
  for (const { fields } of liv.keyforms.keys) {
    assert.deepEqual(Object.keys(fields).sort(), ['back_hair', 'hair', 'head'])
    assert.notEqual(fields.back_hair, fields.hair)
  }
})

test('what is seen for a moment only is not laid into her', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const base = manifest.anime25dPlayback
  const plain = await exportToLivLiv(base, atlas, 'Fig')
  const hair = base.layers.find(({ role }: { role: string }) => role === 'front-hair') ?? base.layers[0]
  for (const [role, fade] of [['eyelash', 'eyeClose'], ['facedetail', 'eyeClose'], ['facedetail', 'accentBlush'], ['eyewhite', 'mouthOpen'], ['facedetail', 'eyeOpen'], ['facedetail', 'mouthClose']]) {
    const side = role.startsWith('eye') ? { side: 'L' } : {}
    const { model, bytes, report } = await exportToLivLiv({ ...base, layers: [...base.layers, { ...hair, name: `odd:${role}`, role, group: 'head', depth: 1.2, fade, ...side }] }, atlas, 'Fig')
    assert.deepEqual(model.layers, plain.model.layers, `${role} ${fade}`)
    assert.equal(bytes.length, plain.bytes.length, `${role} ${fade}`)
    assert.equal(report.lost.faces, plain.report.lost.faces + 1, 'and is told to be left out')
  }
  // Nor is what a character of LivLiv's has for a face of its own, where it is not seen for that one.
  const ofLivLiv = { ...base, madeFrom: { format: 'livliv', name: 'M', watermark: { kind: 'none' } } }
  const own = await exportToLivLiv(ofLivLiv, atlas, 'Fig')
  const odd = [['eye-squeeze', 'mouthClose', 'L'], ['eye-squeeze', 'mouthClose', 'R'], ['mouth-maniac', 'eyeOpen'], ['eyelash', 'angerMark', 'L'], ['eye-squeeze', 'angerMark', 'L'], ['eye-squeeze', null, 'L'], ['eye-squeeze', undefined, 'R'], ['mouth-maniac', null], ['mouth-maniac', undefined]]
  const { model, report } = await exportToLivLiv({ ...ofLivLiv, layers: [...base.layers, ...odd.map(([role, fade, side], index) => ({ ...hair, name: `odd:${index}`, role, group: 'head', depth: 1.2, fade, side }))] }, atlas, 'Fig')
  assert.deepEqual([model.layers, report.kept.faces, report.lost.faces], [own.model.layers, own.report.kept.faces, own.report.lost.faces + odd.length])
})

test('the shell is told what a figure was made of, and what it refuses is not written', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const { fetch } = globalThis
  Object.assign(globalThis, {
    fetch: async () => ({ blob: async () => null }),
    createImageBitmap: async () => ({ ...atlas, close: () => {} }),
    OffscreenCanvas: class { getContext = () => ({ drawImage: () => {}, getImageData: () => atlas }) },
  })
  const [had, asked]: [string, (string | null)[]] = ['a'.repeat(64), []]
  const host = {
    exportLivLiv: async (_dir: string, name: string, _zip: Uint8Array, of: string | null) => {
      asked.push(of)
      if (of === had) throw new Error('livliv-market-locked')
      return name
    },
  } as unknown as StudioHost
  const wrote = (sourceMasterAssetId: string) => writeOut(host, { id: 'v', manifest: { ...manifest, sourceMasterAssetId }, playback: manifest.anime25dPlayback, atlasUrl: '' }, 'Fig', '/', { what: 'livliv' }, { gone: () => false })
  try {
    await assert.rejects(wrote(`livliv:${had}`), /livliv-market-locked/)
    await assert.rejects(wrote(`livliv:${had}:hat=0`), /livliv-market-locked/, 'as it was dressed')
    assert.deepEqual([await wrote('portrait'), await wrote(`livliv:${'b'.repeat(64)}`), asked], ['Fig', 'Fig', [had, had, null, 'b'.repeat(64)]])
  } finally {
    Object.assign(globalThis, { fetch })
    for (const name of ['createImageBitmap', 'OffscreenCanvas']) Reflect.deleteProperty(globalThis, name)
  }
})

test('no more can be taken off than the format has room for; the rest stays on', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const base = manifest.anime25dPlayback
  const names = Array.from({ length: 70 }, (_, index) => `headwear:pin${index}`)
  const { bytes, report } = await exportToLivLiv({
    ...base,
    kind: 'myriad-figure',
    version: 9,
    credits: [{ name: 'Anime2.5DRig' }],
    layers: [...base.layers, ...['headwear:hat', ...names].map((name, index) => ({ ...base.layers[0], name, role: 'headwear', group: 'head', depth: 1.1 + index / 100, piece: name }))],
    pieces: {
      version: 1,
      pieces: [
        { id: 'headwear:hat', label: 'Hat', kind: 'accessory', hiddenComplete: true, source: 'human' },
        ...names.map(id => ({ id, label: id, kind: 'accessory', over: ['headwear:hat'], source: 'human' })),
      ],
    },
  }, atlas, 'Pins')
  assert.equal(report.kept.toggles, 64)
  const { model } = await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  assert.equal(model.toggles?.length, 64)
  assert.equal(model.layers.filter(({ id }) => id.includes('pin')).length, 70)
})

test('policy gates refuse exporting Market, CC-ND, or unknown-watermark figures to .livliv and preserve permissive provenance', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const base = manifest.anime25dPlayback

  await assert.rejects(
    exportToLivLiv({ ...base, madeFrom: { format: 'livliv', license: { id: 'LicenseRef-LivLiv-Market-Commercial' }, watermark: { kind: 'none' } } }, atlas, 'M'),
    { message: 'livliv-market-locked' },
  )
  await assert.rejects(
    exportToLivLiv({ ...base, madeFrom: { format: 'livliv', license: { id: 'CC-BY-NC-ND-4.0' }, watermark: { kind: 'none' } } }, atlas, 'N'),
    { message: 'livliv-nd-no-export' },
  )
  await assert.rejects(
    exportToLivLiv({ ...base, madeFrom: { format: 'livliv', watermark: { kind: 'seal' } } }, atlas, 'S'),
    { message: 'livliv-mark-unknown' },
  )

  // Permissive CC-BY-NC-SA + livliv watermark carries provenance + full multiline license text intact into exported `.livliv`.
  const longTerms = `Line 1\n${'Attribution clause. '.repeat(60)}\nFinal line`
  const { bytes } = await exportToLivLiv({
    ...base,
    madeFrom: { format: 'livliv', name: 'Origin', author: { name: 'Alice' }, license: { id: 'CC-BY-NC-SA-4.0', text: longTerms }, watermark: { kind: 'livliv', center: false } },
  }, atlas, 'Carried\nTitle')
  const liv = await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  assert.equal(liv.about.name, 'Carried Title')
  assert.equal(liv.about.author?.name, 'Alice')
  assert.equal(liv.about.license?.id, 'CC-BY-NC-SA-4.0')
  assert.equal(liv.model.meta?.license?.text, longTerms)
  assert.deepEqual(liv.about.watermark, { kind: 'livliv', center: false })
})

test('an eye keeps all of its lashes, which reach past its white', async () => {
  const { anime25dPlayback: { layers, ...playback } } = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  // As wide lashes are drawn: well past the eye to either side.
  const wide = layers.map((layer: { role: string, x: number, w: number }) => (layer.role === 'eyelash' ? { ...layer, x: layer.x - 6, w: layer.w + 12 } : layer))
  const { model } = await exportToLivLiv({ ...playback, layers: wide }, atlas, 'Lashes')
  for (const [id, side] of [['eye_L', 'L'], ['eye_R', 'R']]) {
    const lash = wide.find((layer: { role: string, side: string }) => layer.role === 'eyelash' && layer.side === side)
    const eye = layerOf(model, id)!
    // Its cut is trimmed to what is drawn, a pixel or two within its box.
    assert.ok(eye.x <= lash.x + 3 && eye.x + eye.w >= lash.x + lash.w - 3, `${id} is ${eye.x} to ${eye.x + eye.w}, its lashes ${lash.x} to ${lash.x + lash.w}`)
  }
})

test('her eyes follow what she looks at, and close where they do', async () => {
  const { anime25dPlayback } = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const { model } = await exportToLivLiv(anime25dPlayback, decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png'))), 'Eyes')
  const { eyeL } = anime25dPlayback.anchors
  const iris = layerOf(model, 'iris_L') as unknown as { range: number[], pivot: number[] }
  assert.deepEqual(iris.range, [7.6, 4.76], 'of an eye 40 by 28')
  assert.deepEqual(iris.pivot, [eyeL.icx, eyeL.closeY])
})

test('of two drawings of a shut eye the one it ends in is taken, of a mouth the three there have to be are there', async () => {
  const { anime25dPlayback: { layers, ...playback } } = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  type Layer = { name: string, role: string, side: string, y: number }
  const shut = layers.find(({ name }: Layer) => name === 'eye-close-L')
  const few = [...layers.filter(({ role }: Layer) => !['mouth-narrow', 'mouth-round', 'mouth-wide'].includes(role)), { ...shut, name: 'eye-close2-L', role: 'eye-close2', y: shut.y + 9 }]
  const { model, report } = await exportToLivLiv({ ...playback, layers: few }, atlas, 'Few')
  const lid = layerOf(model, 'eye_L_closed')!
  assert.ok(lid.y >= shut.y + 9 && lid.h <= shut.h, 'the other one is not in it')
  assert.deepEqual(report.kept.mouths, ['closed', 'open'])
  const { visemes, frames } = layerOf(model, 'mouth') as unknown as { visemes: string[], frames: string[] }
  assert.deepEqual(visemes, ['closed', 'half', 'open'])
  assert.deepEqual(frames.map(path => frames.indexOf(path)), [0, 1, 1])
})

test('what reaches past the canvas is cut there, not moved or made narrower', async () => {
  const { anime25dPlayback: { layers, ...playback } } = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const at = layerOf((await exportToLivLiv({ ...playback, layers }, atlas, 'In')).model, 'topwear')!
  const over = layers.map((layer: { name: string, x: number }) => (layer.name === 'topwear' ? { ...layer, x: layer.x + 150 } : layer))
  const out = layerOf((await exportToLivLiv({ ...playback, layers: over }, atlas, 'Out')).model, 'topwear')!
  assert.deepEqual([out.x, out.x + out.w, out.h], [at.x + 150, playback.pixelCanvas.width, at.h])
})

test('hair tied in tails swings from where it is tied', async () => {
  const { anime25dPlayback: playback } = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const layers = playback.layers.map((layer: { role: string }) => (layer.role === 'back-hair' ? { ...layer, tails: [{ tie: [20, 40], tip: [16, 90], width: 12 }] } : layer))
  const { bytes, report } = await exportToLivLiv({ ...playback, layers }, atlas, 'Tails')
  assert.ok(report.kept.chains > 0)
  const { model } = await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  assert.deepEqual(model.rig?.chains?.[0].points, [[20, 40], [18, 65], [16, 90]])
  assert.ok(model.layers.some(({ group, bones }) => group === 'hair_back' && bones?.includes(model.rig!.chains![0].id)))
})

test('v7 figures with null eye layer side still separate L/R eyes cleanly', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const base = structuredClone(manifest.anime25dPlayback)
  for (const l of base.layers) {
    if (['eyewhite', 'eyelash', 'irides', 'eye-close'].includes(l.role)) l.side = null
  }
  const { bytes, model } = await exportToLivLiv(base, atlas, 'NullSideEyes')
  assert.equal(hasEyes(model), true)
  const liv = await readLivLiv(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  assert.ok(liv.model.layers.some(l => l.role === 'eye_L'))
  assert.ok(liv.model.layers.some(l => l.role === 'eye_R'))
})

test('full-body Charamove figures emit schema-valid 3-tuple body anchors + frame when skeleton is present, and degrade cleanly when absent', async () => {
  const manifest = JSON.parse(readFileSync(FIXTURE('src/fixtures/test-figure/manifest.json'), 'utf8'))
  const atlas = decodePngNode(readFileSync(FIXTURE('src/fixtures/test-figure/atlas.png')))
  const base = manifest.anime25dPlayback
  const neckY = base.anchors.neckBottom
  const H = base.pixelCanvas.height
  const W = base.pixelCanvas.width

  // 1. Standing figure WITH full skeleton (`score` field per player/src/package/types.ts) -> valid 3-element [x, y, score] + anchors.frame + requires: ['full_body'].
  const standingWithSkeleton = structuredClone(base)
  standingWithSkeleton.anchors.groundY = H - 5
  standingWithSkeleton.anchors.skeleton = {
    joints: {
      shoulderL: { x: W * 0.4, y: neckY + 10, score: 0.9 },
      shoulderR: { x: W * 0.6, y: neckY + 10, score: 0.9 },
      hipL: { x: W * 0.43, y: neckY + 28, score: 0.31 },
      hipR: { x: W * 0.57, y: neckY + 28, score: 0.777 },
      kneeL: { x: W * 0.44, y: neckY + 52, score: 0.85 },
      kneeR: { x: W * 0.56, y: neckY + 52, score: 0.85 },
      ankleL: { x: W * 0.44, y: H - 15, score: 0.64 },
      ankleR: { x: W * 0.56, y: H - 15, score: 0.52 },
    },
  }
  const full = await exportToLivLiv(standingWithSkeleton, atlas, 'StandingFull')
  assert.equal(full.report.kept.stands, true)
  assert.deepEqual(full.model.requires, ['full_body'])
  const fullLiv = await readLivLiv(new Blob([full.bytes as Uint8Array<ArrayBuffer>]))
  // Her head and chest are shown at first, not all of her; her hair ends where it does, not at her feet.
  const [x0, y0, x1, y1] = fullLiv.model.anchors.frame!
  const { face } = base.anchors
  assert.ok(x0 < face.x0 && x1 > face.x1 && y0 < face.y0 && y1 > face.y1 && Math.abs((y1 - y0) / (x1 - x0) - 1.5) < 0.01)
  const hair = ['back_hair', 'front_hair'].map(id => layerOf(full.model, id)!)
  assert.equal(fullLiv.model.anchors.hair_bottom_y, Math.max(...hair.map(({ y, h }) => y + h)))
  assert.equal(fullLiv.model.anchors.body?.hip_r[2], 0.31, 'joint score must be preserved faithfully')
  assert.equal(fullLiv.model.anchors.body?.hip_l[2], 0.777)
  assert.equal(fullLiv.model.anchors.body?.ankle_r[2], 0.64)

  // 2. Standing figure WITHOUT skeleton -> gracefully omits anchors.body, still passes readLivLiv, records standingExtras loss, and enforces schema string limits.
  const standingNoSkeleton = structuredClone(base)
  standingNoSkeleton.anchors.groundY = H - 20
  delete standingNoSkeleton.anchors.skeleton
  standingNoSkeleton.madeFrom = {
    format: 'livliv',
    author: { name: 'A'.repeat(60) },
    license: { id: 'CC-BY-NC-SA-4.0', text: 'L'.repeat(4500) },
    watermark: { kind: 'text', text: 'W'.repeat(40) },
  }
  const fallback = await exportToLivLiv(standingNoSkeleton, atlas, 'X'.repeat(90))
  assert.equal(fallback.report.kept.stands, false)
  assert.equal(fallback.report.lost.standing, true)
  assert.equal(fallback.model.requires, undefined)
  const fbLiv = await readLivLiv(new Blob([fallback.bytes as Uint8Array<ArrayBuffer>]))
  assert.equal(fbLiv.model.anchors.body, undefined)
  assert.ok(fbLiv.model.name.length <= 64)
  assert.ok((fbLiv.model.meta?.author?.name.length ?? 0) <= 48)
  assert.ok((fbLiv.model.meta?.watermark?.text?.length ?? 0) <= 24)
  assert.ok((fbLiv.model.meta?.license?.text?.length ?? 0) <= 4000)
})

test('readZipEntry verifies CRC-32 and rejects corrupted entry bytes', async () => {
  const zip = writeZip([{ name: 'model.json', data: new TextEncoder().encode('{"hello":"world"}') }], 'model.json')
  const tampered = zip.slice()
  const arc = parseZip(tampered)
  const rec = arc.records[0]
  tampered[rec.dataStart] ^= 0xff
  const brokenArc = parseZip(tampered)
  await assert.rejects(readZipEntry(brokenArc, brokenArc.records[0], 1024), { message: 'livliv-broken' })
})
