import type { Asked } from './animate/commands.ts'
import type { Film } from './animate/document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { driverManifest, FACE_PRESETS } from '@myriad-you/figure-player/contract'
import { joins, usual } from './animate/adding.ts'
import { done } from './animate/commands.ts'
import { BREATH, KINDS, LOOKS_SINCE, newFilm, readFilm } from './animate/document.ts'
import { blinksIn, facesAt, momentOf } from './animate/sample.ts'
import { AT_REST, driverOf, FACE_GROUPS, facedWith, FACES, isAtRest, isPosed, tourOf } from './looking.ts'
import { drawingsOf, isLook, lives, LIVING, lookAt, LOOKS, looksOf, SIGNS } from './looks.ts'

const ranges = new Map(driverManifest().numbers.map(({ name, min, max }) => [name as string, [min, max]]))
const rests = new Map(driverManifest().numbers.map(({ name, rest }) => [name as string, rest]))
const filmOf = (...segments: Partial<Asked>[]): Film => done({ ...newFilm('a', ''), seconds: 20 }, segments.map(segment => ({ do: 'add' as const, segment: { ...usual('face', segment.kind!, 0), ...segment } })), 'hand')

test('there is every face of the player’s, and each kind of a film has a name of its own', async () => {
  // The words ask the page for its language.
  Object.assign(globalThis, { document: { documentElement: {} } })
  const [words, { kindName }] = [await import('./copy.ts'), await import('./animate/copy.ts')]
  assert.ok(LIVING.length >= Object.keys(FACE_PRESETS).length)
  assert.deepEqual([...FACES].slice(1).sort(), [...FACE_GROUPS.living, ...FACE_GROUPS.still].sort())
  assert.ok(LOOKS.every(look => (KINDS.face as readonly string[]).includes(look)))
  for (const language of ['zh', 'ja', 'en', 'ko'] as const) {
    words.chooseLanguage(language)
    const names = KINDS.face.map(kind => kindName(kind, 'face'))
    assert.deepEqual(names.filter((name, index) => names.indexOf(name) !== index), [], language)
    assert.ok(FACES.every(face => words.copy.faces[face]) && SIGNS.every(sign => words.copy.faces[sign]))
  }
  Reflect.deleteProperty(globalThis, 'document')
})

test('a look is the same whenever it is asked for, within what a figure can do, and without a jump', () => {
  for (const look of LOOKS) {
    let before = lookAt(look, 0)!
    for (let step = 1; step <= 60 * 40; step += 1) {
      const now = lookAt(look, step / 60)!
      for (const [name, value] of Object.entries(now) as [keyof typeof now, number][]) {
        const [min, max] = ranges.get(name)!
        assert.ok(value >= min - 0.05 && value <= max + 0.05, `${look} ${name} ${value}`)
        // A startle is all there in a twelfth of a second; nothing goes faster than a blink.
        assert.ok(Math.abs(value - (before[name] ?? rests.get(name)!)) < 0.45, `${look} ${name} at ${step / 60}: ${before[name]} ${value}`)
      }
      before = now
    }
    assert.deepEqual(lookAt(look, 7.3), lookAt(look, 7.3))
  }
})

test('those that live move, and the others do not', () => {
  const moves = (look: string) => { const at = Array.from({ length: 80 }, (_, index) => JSON.stringify([lookAt(look, index / 4), drawingsOf([{ kind: look, seconds: index / 4, share: 1 }])])); return new Set(at).size > 5 }
  for (const look of LOOKS) assert.equal(moves(look), lives(look), look)
})

test('what a figure was not drawn for it is not held in', () => {
  const plain = looksOf({ layers: [] })
  assert.ok(plain.includes('smug') && !plain.includes('silly') && !plain.includes('notes'))
  assert.ok(looksOf({ layers: [{ fade: 'mouthSilly' }] }).includes('silly'))
  assert.equal(facedWith({ ...AT_REST, face: 'silly', sign: 'notes', headYaw: 1 }, plain).face, 'rest')
  assert.ok(isAtRest(facedWith({ ...AT_REST, face: 'silly', sign: 'notes' }, plain)))
  const held = { ...AT_REST, face: 'smile' as const }
  assert.equal(facedWith(held, plain), held)
  assert.ok(tourOf({ L: [], R: [] }, plain).every(({ face, sign }) => !sign && (!isLook(face) || plain.includes(face))))
})

test('a look moves the head from where it is held, and a sign is over any face', () => {
  const [straight, turned] = [0, 0.5].map(headYaw => driverOf({ ...AT_REST, headYaw, face: 'thinking', sign: 'question' }))
  assert.ok(Math.abs(turned.headYaw! - straight.headYaw! - 0.5) < 1e-9)
  assert.equal(straight.accentQuestion, 1)
  assert.equal(driverOf({ ...AT_REST, face: 'maniac', mouth: 'a' }).maniac, 0)
})

test('a film with one is of the version that has it, and is read again', () => {
  assert.ok(filmOf({ kind: 'smile' }).version < LOOKS_SINCE)
  for (const kind of LOOKS) {
    const film = filmOf({ kind })
    assert.equal(film.version, LOOKS_SINCE, kind)
    assert.deepEqual(readFilm(JSON.parse(JSON.stringify(film)))!.film.segments, film.segments)
  }
})

test('in a film a look comes, is there and has gone, and all else is as it was', () => {
  const rest = momentOf(filmOf(), 12)
  for (const kind of LOOKS) {
    const film = filmOf({ kind, start: 2, duration: 4 })
    const [on, after] = [momentOf(film, 4), momentOf(film, 12)]
    assert.notDeepEqual(on.driver, momentOf(filmOf(), 4).driver, kind)
    assert.deepEqual(after, rest, kind)
  }
  // Its head goes on from what the head does by itself.
  const [without, thinking] = [filmOf(), filmOf({ kind: 'thinking', start: 0, duration: 9 })].map(film => momentOf(done(film, [{ do: 'add', segment: usual('head', 'turn-left', 3) }], 'hand'), 4).driver.headYaw!)
  assert.ok(Math.abs(thinking - without + 0.15) < 1e-6)
})

test('a look cut in two goes on where it was', () => {
  const film = filmOf({ kind: 'furious', start: 1, duration: 8 })
  const id = film.segments[0].id
  const cut = done(film, [{ do: 'split', id, at: 5 }], 'hand')
  assert.equal(cut.segments.length, 2)
  assert.equal(cut.segments.find(({ start }) => start === 5)!.into, 4)
  const [one, two] = [cut, film].map(film => momentOf(film, 6.5).drawings!)
  for (const [name, value] of Object.entries(one)) assert.ok(Math.abs(value - two[name as 'maniac']) < 1e-9, name)
})

test('all the way round a loop its end meets its beginning', () => {
  const seconds = BREATH * 2
  for (const kind of LIVING) {
    const film = done({ ...newFilm('a', ''), seconds, action: { clip: 'a', loop: true } }, [{ do: 'add', segment: { ...usual('face', kind, 0), duration: seconds } }], 'hand')
    const [ends, begins] = [momentOf(film, seconds - 1 / 240), momentOf(film, 0)]
    for (const [name, value] of Object.entries(begins.driver)) if (typeof value === 'number') assert.ok(Math.abs(value - (ends.driver[name as 'jaw'] as number)) < 0.02, `${kind} ${name} ${value} ${ends.driver[name as 'jaw']}`)
    for (const [name, value] of Object.entries(begins.drawings ?? {})) assert.ok(Math.abs(value - ends.drawings![name as 'maniac']) < 0.02, `${kind} ${name} ${ends.drawings![name as 'maniac']} ${value}`)
  }
})

test('a drawn face that follows itself does not go and come between', () => {
  const film = filmOf({ kind: 'speechless', start: 0, duration: 4 }, { kind: 'speechless', start: 4, duration: 4 })
  for (let time = 1; time < 7; time += 1 / 60) assert.ok(facesAt(film, time, ({ amount }) => amount).get('speechless')! > 0.999, `${time}`)
  // Nor do its drawings go and pop up again, right after it or before it has quite gone.
  for (const start of [4, 4.1]) {
    const angry = filmOf({ kind: 'furious', start: 1, duration: 3 }, { kind: 'furious', start, duration: 3 })
    for (let time = 2; time < 6.5; time += 1 / 60) assert.ok(momentOf(angry, time).drawings!.angerMarkScale > 0.9, `${start} ${time}`)
  }
  // The face goes on with them, dragged there or not.
  const [one, two] = [filmOf({ kind: 'maniac', start: 1, duration: 6 }), filmOf({ kind: 'maniac', start: 1, duration: 3 }, { kind: 'maniac', start: 4, duration: 3, into: 0 })]
  for (let time = 2; time < 6; time += 1 / 60) {
    const again = momentOf(two, time).driver
    for (const [name, value] of Object.entries(momentOf(one, time).driver)) if (typeof value === 'number') assert.ok(Math.abs(value - (again[name as 'jaw'] as number)) < 1e-6, `${name} ${time}`)
  }
  // One that comes long after does.
  const again = filmOf({ kind: 'furious', start: 1, duration: 3 }, { kind: 'furious', start: 6, duration: 3 })
  assert.ok(Array.from({ length: 20 }, (_, step) => momentOf(again, 5.9 + step / 60).drawings?.angerMarkScale ?? 1).some(scale => scale < 0.7))
})

test('a look that moves her head has her off her place', () => {
  for (const face of ['puzzled', 'smug', 'drowsy', 'maniac'] as const) assert.equal(isPosed({ ...AT_REST, face }), true, face)
  assert.equal(isPosed({ ...AT_REST, face: 'smile', sign: 'notes' }), false)
})

test('what is said has the mouth of a drawn face', () => {
  const film = done(filmOf({ kind: 'silly', start: 0, duration: 10 }), [{ do: 'add', segment: { row: 'mouth', kind: 'a', start: 4, duration: 0.4, amount: 1 } }], 'hand')
  assert.deepEqual([1, 4.2, 8].map(time => momentOf(film, time).talks), [0, 1, 0])
  // It passes, and does not jump.
  for (let step = 1; step < 600; step += 1) assert.ok(Math.abs(momentOf(film, step / 60).talks - momentOf(film, (step - 1) / 60).talks) < 0.08)
})

test('she does not blink in eyes that are shut or a drawing', () => {
  const blinks = (kind: string) => Array.from({ length: 200 }, (_, index) => blinksIn(filmOf({ kind, start: 0, duration: 20 }), index / 10, (index + 1) / 10)).filter(Boolean).length
  assert.ok(blinks('smug') > 2)
  assert.equal(blinks('dizzy'), 0)
  assert.equal(blinks('content'), 0)
})

test('a sign goes on together with a face', () => {
  const film = filmOf({ kind: 'smug', start: 0, duration: 10 })
  assert.equal(joins(film, usual('face', 'notes', 3), 3), true)
  assert.equal(joins(film, usual('face', 'shy', 3), 3), false)
  const both = done(film, [{ do: 'add', segment: { ...usual('face', 'notes', 3), together: true } }], 'hand')
  assert.equal(momentOf(both, 4.5).driver.accentNotes, 1)
  assert.equal(momentOf(both, 4.5).driver.lidL, momentOf(film, 4.5).driver.lidL)
})
