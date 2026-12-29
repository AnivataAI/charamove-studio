import type { ModelDef } from '@livliv-dev/player/runtime'
import assert from 'node:assert/strict'
import { mouthOf } from '../animate/mouthShapes.ts'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { done } from '../animate/commands.ts'
import { LIVLIV_SINCE, newFilm, readFilm } from '../animate/document.ts'
import { facesAt, momentOf } from '../animate/sample.ts'
import { aboutOf, characterKey, isCharacter } from './about.ts'
import { drawnFaces, poseOf, wholeOf } from './pose.ts'
import { MOST_BYTES, picturesOf, readLivLiv } from './read.ts'
import { roomOf, standFor } from './run.ts'
import { sizeOf } from './size.ts'

const add = (part: string, kind: string, start: number, duration: number, amount = 1) => ({ do: 'add' as const, segment: { row: 'her' as const, part: part as never, kind, start, duration, amount, fadeIn: 0.1, fadeOut: 0.1 } })
const HASH = 'a'.repeat(64)
const still = { faces: new Map<string, number>(), open: 1, breath: 0, grounded: false }

test('what a file says of itself is shown as plain words, and only links that are safe', () => {
  const about = aboutOf({ name: `A\u202eB\n\u0000C${'x'.repeat(200)}`, meta: { author: { name: ' 作者 ', url: 'javascript:alert(1)' }, license: { id: 'CC-BY-4.0', url: 'https://a:b@example.com', text: 'CC-BY-4.0' }, watermark: { kind: 'text', text: '' } } } as unknown as ModelDef)
  assert.ok(about.name.startsWith('A B C') && [...about.name].length === 80)
  assert.deepEqual([about.author, about.license, about.watermark], [{ name: '作者' }, { id: 'CC-BY-4.0' }, { kind: 'none', center: true }])
  assert.deepEqual(aboutOf({ name: 3 } as unknown as ModelDef), { name: 'LivLiv', author: null, license: null, watermark: { kind: 'none', center: true } })
  // Those made before there was `meta` ask for the mark too.
  assert.deepEqual(aboutOf({ name: 'a', watermark: 'LivLiv' } as unknown as ModelDef).watermark, { kind: 'livliv', center: true })
  assert.deepEqual(aboutOf({ name: 'a', meta: { watermark: { kind: 'livliv', center: false } } } as unknown as ModelDef).watermark, { kind: 'livliv', center: false })
})

test('what was kept of a character is shown only when it is whole', () => {
  const whole = { hash: HASH, about: aboutOf({ name: 'a', meta: { author: { name: 'b' }, license: { id: 'c', text: 'd' } } } as unknown as ModelDef), portrait: 'data:image/png;base64,AA' }
  assert.ok(isCharacter(whole) && isCharacter({ hash: HASH, about: aboutOf({} as ModelDef) }))
  for (const damaged of [null, {}, [], 'x', { hash: HASH }, { ...whole, about: null }, { ...whole, about: { name: 'a' } }, { ...whole, about: { ...whole.about, author: {} } }, { ...whole, about: { ...whole.about, license: { id: 'c', text: {} } } }, { ...whole, about: { ...whole.about, license: { id: 'c', url: {} } } }, { ...whole, portrait: 'https://example.com/' }]) assert.ok(!isCharacter(damaged), JSON.stringify(damaged))
})

test('what is no character is refused, with why', async () => {
  const why = (bytes: BlobPart) => readLivLiv(new Blob([bytes])).then(() => 'taken', (error: Error) => error.message)
  assert.equal(await why('<html>'), 'livliv-not-one')
  assert.match(await why(new Uint8Array([0x50, 0x4B, 3, 4, 9, 9, 9])), /^livliv-(not-one|broken)$/)
  await assert.rejects(readLivLiv({ size: MOST_BYTES + 1 } as Blob), { message: 'livliv-large' })
  assert.match(readFileSync(new URL('../../src-tauri/src/characters.rs', import.meta.url), 'utf8'), new RegExp(`MOST_BYTES: u64 = ${MOST_BYTES / 1024 / 1024} \\* 1024 \\* 1024;`))
  assert.deepEqual(picturesOf({ texture: 'a.png', frames: ['b.png'], mask: 'm.png', webp: true } as never), ['a.webp', 'b.webp', 'm.webp'])
})

test('how large a picture is is told before it is unpacked, and what is no picture is not one', async () => {
  const head = (put: (view: DataView, word: (at: number, text: string) => void) => void) => {
    const view = new DataView(new ArrayBuffer(30))
    put(view, (at, text) => [...text].forEach((letter, by) => view.setUint8(at + by, letter.charCodeAt(0))))
    return sizeOf(new Blob([view]))
  }
  const webp = (kind: string, put: (view: DataView) => void) => head((view, word) => { word(0, 'RIFF'); word(8, 'WEBP'); word(12, kind); put(view) })
  assert.deepEqual(await head((view, word) => { view.setUint32(0, 0x89504e47); word(12, 'IHDR'); view.setUint32(16, 60000); view.setUint32(20, 7) }), [60000, 7])
  assert.deepEqual(await webp('VP8X', view => { view.setUint16(24, 0xffff, true); view.setUint8(26, 1); view.setUint16(27, 99, true) }), [131072, 100])
  assert.deepEqual(await webp('VP8L', view => view.setUint32(21, 1186 | (299 << 14), true)), [1187, 300])
  assert.deepEqual(await webp('VP8 ', view => { view.setUint16(26, 640, true); view.setUint16(28, 480, true) }), [640, 480])
  assert.equal(await webp('ANIM', () => {}), undefined)
  assert.equal(await sizeOf(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="9"/>'])), undefined)
  assert.equal(await sizeOf(new Blob(['x'])), undefined)
})

test('the player is held to the version whose insides are known', () => {
  assert.equal(JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).dependencies['@livliv-dev/player'], '0.7.5')
})

test('she looks, leans and speaks as the film has it, in the player’s own ranges', () => {
  const film = done({ ...newFilm('a', ''), seconds: 10 }, [add('head', 'turn-left', 1, 2), add('gaze', 'up', 1, 2), { do: 'add', segment: { row: 'mouth', kind: 'i', start: 1.5, duration: 1, amount: 1 } }], 'hand')
  const moment = momentOf(film, 2)
  const { params, move } = poseOf(moment, still)
  assert.equal(params.angleX, (moment.driver.headYaw as number) * 30)
  assert.ok(params.angleX !== 0 && params.eyeBallY! > 0 && params.vowel === 0.9 && params.mouthOpen! > 0.3 && params.mouthOpen! <= 0.42)
  assert.deepEqual([move.x, move.s], [0, 1])
  assert.equal(poseOf({ driver: { jaw: 0 }, mouth: 'closed' }, still).params.mouthOpen, 0)
  assert.equal(poseOf({ driver: {}, mouth: null }, { ...still, open: 0 }).params.eyeLOpen, 0)
  // Her feet stay where they are.
  const low = poseOf({ driver: { bodyLift: -1 }, mouth: null }, { ...still, grounded: true })
  assert.ok(low.crouch < 0 && low.move.y === 0)
})

test('a mouth of another size opens farther in hers too, past a full vowel', () => {
  const opened = (mouthScale: number) => (['i', 'o'] as const).map(mouth => poseOf({ driver: { ...mouthOf(mouth, 1), mouthScale }, mouth }, { faces: new Map(), open: 1, breath: 0, grounded: false }).params.mouthOpen)
  const [usual, wide] = [opened(1), opened(1.5)]
  assert.ok(wide.every((open, index) => open > usual[index] * 1.4 || open === 1))
})

test('a face that is drawn is there whole, and goes as another comes', () => {
  assert.deepEqual([...drawnFaces(new Set(['smile', 'shy', 'cry']))], ['smile', 'beam', 'laugh', 'blush', 'content', 'shy', 'blushing'])
  const film = done({ ...newFilm('a', ''), seconds: 10 }, [add('face', 'smile', 1, 2, 0.4), add('face', 'angry', 3, 2), add('face', 'sad', 7, 1, 0)], 'hand')
  assert.equal(facesAt(film, 0.5, wholeOf).size, 0)
  assert.ok(facesAt(film, 2, wholeOf).get('smile')! < 0.48, 'her eyes stay open')
  assert.equal(wholeOf({ kind: 'smile', amount: 0.8 }), 1)
  assert.ok((facesAt(film, 4, wholeOf).get('smile') ?? 0) === 0 && facesAt(film, 4, wholeOf).get('angry') === 1)
  assert.ok((facesAt(film, 7.4, wholeOf).get('sad') ?? 0) === 0)
  const { params, faces } = poseOf({ driver: {}, mouth: null }, { ...still, faces: new Map([['smile', 0.5], ['blush', 1]]) })
  assert.deepEqual([params.smile, faces], [0.5, { shy: 1 }])
})

test('one cut off at the waist stands with its edge below the frame, one drawn whole on its foot', () => {
  const model = (body?: { ground_y: number }) => ({ canvas: [1000, 1500], anchors: { top_y: 100, body } }) as unknown as ModelDef
  assert.deepEqual(roomOf({ model: model() }), { width: 1300, height: 1650 })
  assert.ok(standFor({ model: model() }).y > 1)
  const { y, size } = standFor({ model: model({ ground_y: 1400 }) })
  // Its feet and its head, down the frame: its canvas's foot is at `y`.
  const [feet, head] = [1400, 100].map(at => y - size * (1500 - at) / 1650)
  assert.ok(Math.abs(feet - 0.985) < 0.002 && Math.abs(head - 0.045) < 0.002, `${feet} ${head}`)
})

test('a film with a character is of the version that knows of them; an action has none', () => {
  const figure = { key: characterKey({ hash: HASH }), package: HASH, name: 'A', kind: 'livliv' as const }
  const film = done(newFilm('a', ''), [{ do: 'film', set: { figure } }], 'hand')
  assert.equal(film.version, LIVLIV_SINCE)
  const read = (change: object) => readFilm(JSON.parse(JSON.stringify({ ...film, ...change })))!.film
  assert.deepEqual([read({}).figure, read({}).version], [figure, LIVLIV_SINCE])
  for (const change of [{ figure: { ...figure, package: '../a' } }, { figure: { ...figure, kind: 'other' } }, { action: { clip: 'idle', loop: true } }]) assert.equal(read(change).figure, null)
})
