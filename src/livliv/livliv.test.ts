import type { ModelDef } from '@livliv-dev/player/runtime'
import type { StudioHost } from '../host.ts'
import assert from 'node:assert/strict'
import { mouthOf } from '../animate/mouthShapes.ts'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Bench } from '../animate/bench.ts'
import { done, Refused } from '../animate/commands.ts'
import { LIVLIV_OWN_SINCE, LIVLIV_SINCE, mayVary, newFilm, readFilm } from '../animate/document.ts'
import { facesAt, momentOf } from '../animate/sample.ts'
import { aboutOf, characterKey, readCharacter } from './about.ts'
import { drawnFaces, poseOf, wholeOf } from './pose.ts'
import { MOST_BYTES, picturesOf, readLivLiv } from './read.ts'
import { roomOf, standFor } from './run.ts'
import { sizeOf } from './size.ts'
import { carriedOver, ownId, ownKind, statesOf } from './toggles.ts'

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

test('what was kept of a character is shown only when it is whole, and malformed from is dropped alone', () => {
  const whole = { hash: HASH, about: aboutOf({ name: 'a', meta: { author: { name: 'b' }, license: { id: 'c', text: 'd' } } } as unknown as ModelDef), portrait: 'data:image/png;base64,AA', from: { id: 'c1a2', shelf: 'mine' as const } }
  assert.deepEqual(readCharacter(whole)?.from, { id: 'c1a2', shelf: 'mine' })
  assert.deepEqual(readCharacter({ ...whole, from: { id: 'c1_a.2-x', shelf: 'market', rev: 'v1.0-a' } })?.from, { id: 'c1_a.2-x', shelf: 'market', rev: 'v1.0-a' })
  assert.ok(readCharacter({ hash: HASH, about: aboutOf({} as ModelDef) }) !== null)
  for (const badFrom of [null, 'x', { id: '', shelf: 'mine' }, { id: '.', shelf: 'mine' }, { id: '..', shelf: 'mine' }, { id: 'a/b', shelf: 'mine' }, { id: 'a'.repeat(129), shelf: 'mine' }, { id: 'a', shelf: 'other' }, { id: 'a', shelf: 'mine', rev: 1 }, { id: 'a', shelf: 'mine', rev: '..' }]) {
    const cleaned = readCharacter({ ...whole, from: badFrom })
    assert.ok(cleaned !== null && cleaned.hash === HASH && cleaned.from === undefined, JSON.stringify(badFrom))
  }
  for (const damaged of [null, {}, [], 'x', { hash: HASH }, { ...whole, about: null }, { ...whole, about: { name: 'a' } }, { ...whole, about: { ...whole.about, author: {} } }, { ...whole, about: { ...whole.about, license: { id: 'c', text: {} } } }, { ...whole, about: { ...whole.about, license: { id: 'c', url: {} } } }, { ...whole, portrait: 'https://example.com/' }]) assert.ok(readCharacter(damaged) === null, JSON.stringify(damaged))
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

test('own LivLiv faces, toggles, and feel validate cleanly, bump version only when used, and drop only bad entries on read', () => {
  const HASH2 = 'b'.repeat(64)
  const livlivFig = { key: characterKey({ hash: HASH }), package: HASH, name: 'Nana', kind: 'livliv' as const }
  const livlivFig2 = { key: characterKey({ hash: HASH2 }), package: HASH2, name: 'Juno', kind: 'livliv' as const }
  const oursFig = { key: 'f1', package: 'p1', name: 'Ours' }

  // Own face segment allowed and bumps version to LIVLIV_OWN_SINCE (37).
  assert.deepEqual(['smile', 'x_cat'].map(ownKind), ['livliv:smile', 'livliv:x_cat'])
  const withOwn = done(newFilm('a', ''), [{ do: 'film', set: { figure: livlivFig } }, add('face', 'livliv:x_cat', 1, 2)], 'hand')
  assert.equal(withOwn.version, LIVLIV_OWN_SINCE)
  assert.equal(readFilm(JSON.parse(JSON.stringify(withOwn)))!.lost, 0)
  // Bad own face id is refused.
  assert.throws(() => done(withOwn, [add('face', 'livliv:bad id!', 4, 1)], 'hand'), Refused)
  assert.throws(() => done(withOwn, [add('face', 'livliv:', 4, 1)], 'hand'), Refused)

  // poseOf routes livliv:<id> directly to expr id (and livliv:smile to params.smile); unknown/missing face does nothing on Charamove momentOf.
  const ownPose = poseOf({ driver: {}, mouth: null }, { ...still, faces: new Map([['livliv:smile', 0.8], ['livliv:x_cat', 0.9]]) })
  assert.deepEqual([ownPose.params.smile, ownPose.faces], [0.8, { x_cat: 0.9 }])
  assert.doesNotThrow(() => momentOf(withOwn, 2))

  // livliv toggles/feel validated on film, join, and cast.
  const withOwnSet = done(newFilm('a', ''), [{ do: 'film', set: { figure: { ...livlivFig, livliv: { toggles: { hat: false }, feel: { hair: 1.4, turn: 0.8 } } } } }], 'hand')
  assert.equal(withOwnSet.version, LIVLIV_OWN_SINCE)
  assert.deepEqual(withOwnSet.figure?.livliv, { toggles: { hat: false }, feel: { hair: 1.4, turn: 0.8 } })

  // Empty livliv is tidied away and does NOT bump version beyond LIVLIV_SINCE.
  const plain = done(newFilm('a', ''), [{ do: 'film', set: { figure: { ...livlivFig, livliv: { toggles: {}, feel: {} } } } }], 'hand')
  assert.equal(plain.figure?.livliv, undefined)
  assert.equal(plain.version, LIVLIV_SINCE)

  // Validation rejects invalid livliv on film, join, and cast.
  const wrong = [
    { toggles: { 'bad id': true } },
    { toggles: { ok: 'yes' as unknown as boolean } },
    { toggles: Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`t${i}`, true])) },
    { feel: { unknown: 1 } as never },
    { feel: { turn: -0.1 } },
    { feel: { hair: 2.1 } },
    { feel: { gaze: Number.NaN } },
    { extra: 1 } as never,
  ]
  for (const livliv of wrong) {
    assert.throws(() => done(plain, [{ do: 'film', set: { figure: { ...livlivFig, livliv } } }], 'hand'), Refused, JSON.stringify(livliv))
    assert.throws(() => done(plain, [{ do: 'join', figure: { ...livlivFig2, livliv }, stand: { x: 0.5, y: 1, size: 1 } }], 'hand'), Refused, JSON.stringify(livliv))
  }
  assert.throws(() => done(plain, [{ do: 'film', set: { figure: { ...oursFig, livliv: { toggles: { hat: true } } } as never } }], 'hand'), Refused)

  const two = done(plain, [{ do: 'join', figure: { ...livlivFig2, livliv: { feel: { breath: 0.5 } } }, stand: { x: 0.7, y: 1, size: 1 } }], 'hand')
  assert.equal(two.version, LIVLIV_OWN_SINCE)
  assert.throws(() => done(two, [{ do: 'cast', who: 'c2', set: { figure: { ...livlivFig2, livliv: { feel: { breath: 3 } } } } }], 'hand'), Refused)
  const castUpdated = done(two, [{ do: 'cast', who: 'c2', set: { figure: { ...livlivFig2, livliv: { toggles: { bow_b: true } } } } }], 'hand')
  assert.deepEqual(castUpdated.others![0].figure.livliv, { toggles: { bow_b: true } })

  // figureIn drops ONLY invalid entries inside livliv without refusing the film.
  const messy = JSON.parse(JSON.stringify(withOwnSet))
  messy.figure.livliv = {
    toggles: { hat: false, 'bad/id': true, badVal: 'nope' },
    feel: { hair: 1.4, badFeel: 1, turn: 99, gaze: 0.5 },
  }
  const cleaned = readFilm(messy)!.film
  assert.deepEqual(cleaned.figure?.livliv, { toggles: { hat: false }, feel: { hair: 1.4, gaze: 0.5 } })
})

test('how much of it there is can be set of a face that comes by it, not of one of a character’s own', () => {
  const much = (kind: string, amount: number) => wholeOf({ kind, amount })
  assert.deepEqual([mayVary({ part: 'face', kind: 'smile' }), much('smile', 0.2) === much('smile', 1)], [true, false])
  assert.deepEqual([mayVary({ part: 'face', kind: ownKind('smile') }), much(ownKind('smile'), 0.2) === much(ownKind('smile'), 1)], [false, true])
  assert.deepEqual([mayVary({ part: 'head', kind: 'nod' }), mayVary({ part: 'light', kind: 'sunset' }), mayVary({ part: 'face', kind: 'blink' })], [true, false, false])
})

test('updating a LivLiv character to a newer version preserves stand, toggles, and feel, and is made anew when they change', async () => {
  const HASH_V1 = '1'.repeat(64)
  const HASH_V2 = '2'.repeat(64)
  const events: string[] = []
  const bench = new Bench({ writeFilm: async () => {}, films: async () => [] } as unknown as StudioHost, error => { throw error })
  Object.assign(bench, {
    character: async (key: string, chosen?: { toggles?: Record<string, boolean>, feel?: Record<string, number> }) => {
      const hash = key.split(':')[1]
      const tag = `${hash.slice(0, 4)}:${JSON.stringify(chosen ?? {})}`
      events.push(`make:${tag}`)
      const run = { size: { width: 100, height: 100 }, leans: {}, cut: true, without: ['gesture', 'light'], time: null, driver: {}, fit() {}, shade: async () => {}, setFilm() {}, show: () => null, go: () => true, dispose() { events.push(`dispose:${tag}`) } }
      return { package: hash, livliv: chosen, made: null, gestures: { L: [], R: [] }, looks: [], waves: [], lifts: [], controls: [], without: ['gesture', 'light'], run, make: async () => run, leave() {} }
    },
  })
  const v1 = { figure: { key: `livliv:${HASH_V1}`, package: HASH_V1, name: 'Nana', kind: 'livliv' as const, from: { shelf: 'mine' as const, id: 'nana', rev: 'r1' } }, stand: { x: 0.5, y: 1.14, size: 1.21 }, canvas: { width: 100, height: 100 } }
  await bench.create('f', v1)
  await bench.loaded()
  // User moves stand and sets toggles + feel.
  bench.perform([{ do: 'film', set: { stand: { x: 0.35, y: 1.05, size: 1.1 }, figure: { ...bench.film!.figure!, livliv: { toggles: { hat: false }, feel: { hair: 1.5 } } } } }], 'figure', { said: true })
  await bench.loaded()
  // Old context was disposed BEFORE the new one was created for the same package.
  const firstDispose = events.indexOf('dispose:1111:{}')
  const secondMake = events.findIndex(entry => entry.startsWith('make:1111:{"toggles"'))
  assert.ok(firstDispose >= 0 && secondMake > firstDispose, JSON.stringify(events))

  // Updating to rev r2 preserves both stand AND livliv toggles/feel.
  const v2 = { figure: { key: `livliv:${HASH_V2}`, package: HASH_V2, name: 'Nana', kind: 'livliv' as const, from: { shelf: 'mine' as const, id: 'nana', rev: 'r2' } }, stand: { x: 0.5, y: 1.14, size: 1.21 }, canvas: { width: 100, height: 100 } }
  await bench.putFigure(v2)
  assert.deepEqual(bench.film!.stand, { x: 0.35, y: 1.05, size: 1.1 })
  assert.deepEqual(bench.film!.figure?.livliv, { toggles: { hat: false }, feel: { hair: 1.5 } })
  assert.equal(bench.film!.figure?.package, HASH_V2)
  // Undo restores v1 cleanly.
  bench.state.store!.undo()
  await bench.loaded()
  assert.equal(bench.film!.figure?.package, HASH_V1)
  await bench.write()
})

test('one who cannot be drawn with what was put on her is there again once that is undone, whoever of the film she is', async () => {
  const bench = new Bench({ writeFilm: async () => {}, films: async () => [] } as unknown as StudioHost, () => {})
  Object.assign(bench, {
    character: async (key: string, livliv?: { toggles?: Record<string, boolean> }) => {
      if (livliv?.toggles?.hat) throw new Error('figure-lost')
      const run = { size: { width: 100, height: 100 }, leans: {}, cut: true, without: [], setFilm() {}, fit() {}, shade: async () => {}, dispose() {} }
      return { package: key.split(':')[1], livliv, made: null, gestures: { L: [], R: [] }, looks: [], waves: [], lifts: [], controls: [], without: [], run, make: async () => run, leave() {} }
    },
  })
  const figureOf = (hash: string) => ({ key: `livliv:${hash}`, package: hash, name: 'Nana', kind: 'livliv' as const })
  const [first, second] = [figureOf('1'.repeat(64)), figureOf('2'.repeat(64))]
  const hat = { toggles: { hat: true } }
  await bench.create('f', { figure: first, stand: { x: 0.3, y: 1, size: 1 }, canvas: { width: 100, height: 100 } })
  bench.perform([{ do: 'join', id: 'c2', figure: second, stand: { x: 0.7, y: 1, size: 1 } }], 'join')
  await bench.loaded()
  const there = () => [bench.member(undefined) !== null, bench.member('c2') !== null]
  assert.deepEqual(there(), [true, true])
  for (const [steps, left] of [
    [[{ do: 'film', set: { figure: { ...first, livliv: hat } } }], [false, true]],
    [[{ do: 'cast', who: 'c2', set: { figure: { ...second, livliv: hat } } }], [true, false]],
  ] as const) {
    bench.perform(steps, 'figure')
    await bench.loaded()
    assert.deepEqual(there(), left)
    bench.state.store!.undo()
    await bench.loaded()
    assert.deepEqual(there(), [true, true])
    // Done again it is tried again.
    bench.state.store!.redo()
    await bench.loaded()
    assert.deepEqual(there(), left)
    bench.state.store!.undo()
    await bench.loaded()
  }
  await bench.write()
})

test('a newer version goes into the film it was asked for, not into one that was opened meanwhile', async () => {
  const from = (rev: string) => ({ shelf: 'market' as const, id: 'maple', rev })
  const figureOf = (hash: string, rev: string) => ({ key: `livliv:${hash}`, package: hash, name: 'Maple', kind: 'livliv' as const, from: from(rev) })
  const older = '1'.repeat(64)
  const films = new Map(['a', 'b'].map(id => [id, { ...newFilm(id, id), figure: figureOf(older, 'v1') }]))
  const bench = new Bench({ writeFilm: async () => {}, films: async () => [], characters: async () => [], readFilm: async (id: string) => structuredClone(films.get(id)) } as unknown as StudioHost, () => {})
  const newer = { ...figureOf('2'.repeat(64), 'v2') }
  let isReady = () => {}
  Object.assign(bench, {
    character: async () => { throw new Error('figure-lost') },
    readyCharacter: () => new Promise(resolve => { isReady = () => resolve({ figure: newer, stand: { x: 0.5, y: 1, size: 1 }, canvas: { width: 100, height: 100 } }) }),
  })
  const character = { hash: newer.package, about: aboutOf({ name: 'Maple' } as ModelDef), from: newer.from }
  await bench.open('a')
  const replacing = bench.replaceLivLiv(character)
  await bench.open('b')
  isReady()
  await replacing
  assert.equal(bench.film!.figure!.package, older)
  const again = bench.replaceLivLiv(character)
  isReady()
  await again
  assert.equal(bench.film!.figure!.package, newer.package)
  await bench.write()
})

test('a newer version without the hat that was on has the hat its file has on, not none', async () => {
  const [older, newer] = ['1'.repeat(64), '2'.repeat(64)]
  const slot = (id: string, defaultOn: boolean, group: string | null = 'hat') => ({ id, group, defaultOn })
  const [before, now] = [[slot('red', true), slot('blue', false), slot('pin', false, null)], [slot('red', true), slot('pin', false, null)]]
  assert.deepEqual(statesOf(now, carriedOver({ red: false, blue: true, pin: true }, before, now)), { red: true, pin: true })
  // None was chosen of the group: so it is.
  assert.deepEqual(carriedOver({ red: false, pin: true }, before, now), { red: false, pin: true })
  const figureOf = (hash: string, rev: string) => ({ key: `livliv:${hash}`, package: hash, name: 'Maple', kind: 'livliv' as const, from: { shelf: 'mine' as const, id: 'maple', rev } })
  const film = { ...newFilm('a', 'a'), figure: { ...figureOf(older, 'v1'), livliv: { toggles: { red: false, blue: true }, feel: { hair: 1.5 } } } }
  const bench = new Bench({ writeFilm: async () => {}, films: async () => [], characters: async () => [], readFilm: async () => structuredClone(film) } as unknown as StudioHost, () => {})
  Object.assign(bench, { character: async () => { throw new Error('figure-lost') } })
  for (const [hash, toggles] of [[older, before], [newer, now]] as const) bench.abilities.set(`livliv:${hash}`, { whole: false, faces: [], without: [], toggles })
  await bench.open('a')
  await bench.putFigure({ figure: figureOf(newer, 'v2'), stand: { x: 0.5, y: 1, size: 1 }, canvas: { width: 100, height: 100 } })
  const { livliv } = bench.film!.figure!
  assert.deepEqual([statesOf(now, livliv?.toggles), livliv?.feel], [{ red: true, pin: false }, { hair: 1.5 }])
  await bench.write()
})

test('readFilm discards malformed face and toggle segments with missing or non-string kind without crashing', () => {
  assert.deepEqual([ownId(undefined), ownId(null), ownId(123), ownId('livliv:hat')], [null, null, null, 'hat'])
  const base = newFilm('malformed', 'Malformed')
  const raw = JSON.parse(JSON.stringify(base))
  raw.segments = [
    { id: 's1', row: 'her', part: 'face', start: 0, duration: 1, amount: 1 },
    { id: 's2', row: 'her', part: 'toggle', kind: null, start: 1, duration: 1, amount: 1 },
    { id: 's3', row: 'her', part: 'toggle', kind: 42, start: 2, duration: 1, amount: 1 },
    { id: 's3b', row: 'her', part: 'toggle', kind: { toString: 123 }, start: 2.5, duration: 1, amount: 1 },
    { id: 's3c', row: 'her', part: { toString: 123 }, kind: 'smile', start: 2.7, duration: 1, amount: 1 },
    { id: 's4', row: 'her', part: 'face', kind: 'smile', start: 3, duration: 1, amount: 0.7 },
  ]
  raw.plan = {
    title: 'Plan',
    idea: 'Test',
    parts: [{ id: 'p1', from: 0, to: 5, name: 'intro', picture: 'a', why: 'b' }],
    put: [
      { id: 'ps1', row: 'her', part: 'toggle', start: 0, duration: 1, amount: 1 },
      { id: 'ps1b', row: 'her', part: 'face', kind: { toString: 123 }, start: 0.5, duration: 1, amount: 1 },
      { id: 'ps1c', row: 'her', part: { toString: 123 }, kind: 'smile', start: 0.7, duration: 1, amount: 1 },
      { id: 'ps2', row: 'her', part: 'face', kind: 'smile', start: 1, duration: 1, amount: 0.6 },
    ],
    gone: [],
  }
  const res = readFilm(raw)
  assert.ok(res !== null)
  assert.equal(res.lost, 5)
  assert.deepEqual(res.film.segments.map(s => s.id), ['s4'])
  assert.deepEqual(res.film.plan?.put.map(s => s.id), ['ps2'])
})
