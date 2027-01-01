import type { ModelDef } from '@livliv-dev/player/runtime'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { done } from '../animate/commands.ts'
import { laneOf, LIVLIV_OWN_SINCE, LIVLIV_TOGGLE_SINCE, newFilm, readFilm } from '../animate/document.ts'
import { faceName, feelOf, feltOf, livlivKey, mostFelt, nameIn, nextToggles, ownFacesOf, statesOf, togglePatchesAt, togglesOf } from './toggles.ts'

// As `puppet.toggles` tells it of the example in the Player's FORMAT.md, with two more that are in no group.
const slot = (id: string, defaultOn: boolean, group: string | null = null, labels?: Record<string, string>) => ({ id, group, defaultOn, ...(labels ? { labels } : {}) })
const those = [slot('hat', true, null, { en: 'Hat', zh: '帽子', ja: '帽子' }), slot('bow_a', true, 'bow'), slot('bow_b', false, 'bow'), slot('pin', true)]

test('what nobody speaks of stays as the file has it', () => {
  assert.deepEqual(statesOf(those), { hat: true, bow_a: true, bow_b: false, pin: true })
  assert.deepEqual(statesOf(those, { hat: false }), { hat: false, bow_a: true, bow_b: false, pin: true })
  assert.deepEqual(statesOf(those, { gone: true }), statesOf(those))
})

test('of a group the one put on last is on, and what is over goes back', () => {
  assert.deepEqual(statesOf(those, { bow_b: true }), { hat: true, bow_a: false, bow_b: true, pin: true })
  assert.deepEqual(statesOf(those, { bow_b: true, bow_a: false }), { hat: true, bow_a: false, bow_b: true, pin: true })
  assert.deepEqual(statesOf(those, { bow_b: true }, { bow_a: true }), statesOf(those))
  assert.deepEqual(statesOf(those, { bow_a: false }), { hat: true, bow_a: false, bow_b: false, pin: true })
})

test('nextToggles stores only overrides against defaults and clears back to undefined', () => {
  assert.deepEqual(nextToggles(those, undefined, { bow_b: true }), { bow_a: false, bow_b: true })
  assert.deepEqual(nextToggles(those, { bow_a: false, bow_b: true }, { bow_a: true }), undefined)
  assert.deepEqual(nextToggles(those, undefined, { bow_a: false }), { bow_a: false })
  assert.deepEqual(nextToggles(those, { hat: false }, { hat: true }), undefined)
  // Unknown toggle overrides from another version are preserved untouched.
  assert.deepEqual(nextToggles(those, { legacy: true }, { hat: false }), { legacy: true, hat: false })
})

test('feelOf multiplies tuning relative to file defaults, respects caps, scales hairFront/hairBack, and retunes only on turn/nod', () => {
  let retuned = 0
  const makePuppet = (tuning: Record<string, number>) => ({
    tuning: { ...tuning } as never,
    retune() { retuned += 1 },
  })

  // Feel all 1 leaves tuning identical to file defaults.
  const base = { turn: 0.64, nod: 0.9, hair: 0.8, hairFront: 1.1, hairBack: 0.7, breath: 1.0, gaze: 0.8 }
  const p1 = makePuppet(base)
  feelOf(p1, base, { turn: 1, nod: 1, hair: 1, breath: 1, gaze: 1 })
  assert.deepEqual(p1.tuning, base)
  assert.equal(retuned, 1)

  // Hair alone does not call retune, and scales hair, hairFront, hairBack together.
  retuned = 0
  const p2 = makePuppet(base)
  feelOf(p2, base, { hair: 1.5, breath: 0.5 })
  assert.equal(retuned, 0)
  assert.ok(Math.abs((p2.tuning as Record<string, number>).hair - 1.2) < 1e-9)
  assert.ok(Math.abs((p2.tuning as Record<string, number>).hairFront - 1.65) < 1e-9)
  assert.ok(Math.abs((p2.tuning as Record<string, number>).hairBack - 1.05) < 1e-9)
  assert.equal((p2.tuning as Record<string, number>).breath, 0.5)

  // Turn caps at 1.5 (unless file itself already exceeded 1.5); gaze caps at 1.
  const p3 = makePuppet({ turn: 1.2, nod: 1, gaze: 0.8 })
  feelOf(p3, { turn: 1.2, nod: 1, gaze: 0.8 }, { turn: 2, gaze: 2 })
  assert.equal((p3.tuning as Record<string, number>).turn, 1.5)
  assert.equal((p3.tuning as Record<string, number>).gaze, 1)
  assert.equal(retuned, 1)

  // File already above cap keeps its own value when multiplied up, scales down below it when < 1.
  const p4 = makePuppet({ turn: 1.8 })
  feelOf(p4, { turn: 1.8 }, { turn: 2 })
  assert.equal((p4.tuning as Record<string, number>).turn, 1.8)
  feelOf(p4, { turn: 1.8 }, { turn: 0.5 })
  assert.equal((p4.tuning as Record<string, number>).turn, 0.9)
})

test('own expression and toggle labels follow language, standard names, and sanitize control chars', () => {
  assert.equal(faceName('smile', { zh: '微笑\u202e\n', en: 'Smile' }, 'zh'), '微笑')
  assert.equal(faceName('tongue_out', undefined, 'zh'), '吐舌')
  assert.equal(faceName('tongue_out', undefined, 'ja'), '舌を出す')
  assert.equal(faceName('tongue_out', undefined, 'en'), 'Tongue out')
  assert.equal(faceName('x_cat', { zh: '猫猫眼' }, 'en'), '猫猫眼')
  assert.equal(faceName('x_unknown', undefined, 'en'), 'x_unknown')
  assert.equal(nameIn(those[0].id, those[0].labels, 'ja'), '帽子')
  assert.equal(nameIn(those[1].id, those[1].labels, 'en'), 'bow_a')

  const model = {
    expressions: [
      { id: 'smile', label: 'Smile', labels: { zh: '笑', ja: '笑顔', en: 'Smile' } },
      { id: 'x_sparkle', label: 'Sparkle', labels: { zh: '星星眼特效' } },
    ],
    layers: [
      { role: 'expr', param: 'smile' },
      { role: 'expr', param: 'shy' },
      { role: 'expr', param: 'x_toggle' },
    ],
  } as unknown as ModelDef
  const own = ownFacesOf(model)
  assert.deepEqual(own.map(({ id, labels }) => [id, faceName(id, labels, 'zh')]), [['smile', '笑'], ['x_sparkle', '星星眼特效'], ['shy', '害羞']])
})

test('livlivKey is canonical regardless of property order', () => {
  assert.equal(livlivKey(undefined), '')
  assert.equal(livlivKey({}), '')
  assert.equal(livlivKey({ toggles: {}, feel: {} }), '')
  assert.equal(
    livlivKey({ toggles: { b: false, a: true }, feel: { gaze: 0.5, turn: 1.2 } }),
    livlivKey({ toggles: { a: true, b: false }, feel: { turn: 1.2, gaze: 0.5 } }),
  )
})

test('togglesOf mirrors player ToggleStore semantics for missing defaults, empty group, and radio groups', () => {
  const model = {
    toggles: [
      { id: 'glasses', label: { en: 'Glasses', zh: '眼镜' } }, // omitted default -> true, omitted group -> null
      { id: 'scarf', group: '', default: false }, // empty string group -> null
      { id: 'hat_red', group: 'hat' }, // omitted default -> true (first in group wins)
      { id: 'hat_blue', group: 'hat', default: true }, // second default-on in same group -> false
      { id: 'hat_red', group: 'hat', default: false }, // duplicate id ignored
    ],
  } as unknown as ModelDef
  assert.deepEqual(togglesOf(model), [
    { id: 'glasses', group: null, defaultOn: true, labels: { en: 'Glasses', zh: '眼镜' } },
    { id: 'scarf', group: null, defaultOn: false },
    { id: 'hat_red', group: 'hat', defaultOn: true },
    { id: 'hat_blue', group: 'hat', defaultOn: false },
  ])
})

test('togglePatchesAt + statesOf switch immediately, honor radio groups chronologically, hold until superseded, and revert cleanly', () => {
  const slots = [
    slot('glasses', false, null),
    slot('hat_red', true, 'hat'),
    slot('hat_blue', false, 'hat'),
  ]
  const film = done(newFilm('w1', 'Toggles'), [
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 1, duration: 2, amount: 1 } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:hat_blue', start: 2, duration: 2, amount: 1 } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 5, duration: 1, amount: 1, then: 'hold' } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 7, duration: 1, amount: 0 } },
  ], 'hand')
  const stateAt = (time: number, base?: Record<string, boolean>) => statesOf(slots, base, ...togglePatchesAt(film, time))

  // Film version bumps to 38 when a toggle is on the timeline; fadeIn/fadeOut/ease are stripped; each toggle gets its own lane.
  assert.equal(film.version, LIVLIV_TOGGLE_SINCE)
  assert.notEqual(laneOf(film.segments[0]), laneOf(film.segments[1]))
  assert.equal(laneOf(film.segments[0]), 'toggle livliv:glasses')
  assert.equal(laneOf(film.segments[1]), 'toggle livliv:hat_blue')
  assert.equal(readFilm(structuredClone(film))?.lost, 0)

  // Before any segment -> defaults.
  assert.deepEqual(stateAt(0.5), { glasses: false, hat_red: true, hat_blue: false })
  // 1..2s: glasses ON, hat_red stays ON.
  assert.deepEqual(stateAt(1.5), { glasses: true, hat_red: true, hat_blue: false })
  // 2..3s: glasses ON AND hat_blue replaces hat_red.
  assert.deepEqual(stateAt(2.5), { glasses: true, hat_red: false, hat_blue: true })
  // 3..4s: glasses reverts to OFF, hat_blue stays ON.
  assert.deepEqual(stateAt(3.5), { glasses: false, hat_red: false, hat_blue: true })
  // 4..5s: both segments ended -> reverts completely to film default!
  assert.deepEqual(stateAt(4.5), { glasses: false, hat_red: true, hat_blue: false })
  // 5..7s: held glasses stays ON past its duration (6s) until superseded at 7s.
  assert.deepEqual(stateAt(6.5), { glasses: true, hat_red: true, hat_blue: false })
  // 7..8s: glasses forced OFF (even if film default was ON).
  assert.deepEqual(stateAt(7.5, { glasses: true }), { glasses: false, hat_red: true, hat_blue: false })
  // After 8s (then: 'back'): as the film has it, not as the one before it was held: that was until the next.
  assert.deepEqual(stateAt(8.5), { glasses: false, hat_red: true, hat_blue: false })
  assert.deepEqual(stateAt(8.5, { glasses: true }), { glasses: true, hat_red: true, hat_blue: false })

  // Overlapping radio-group segments: later-started wins, earlier returns once later ends.
  const radioFilm = done(newFilm('w2', 'Radio'), [
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:hat_blue', start: 1, duration: 5, amount: 1 } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:hat_red', start: 2, duration: 2, amount: 1 } },
  ], 'hand')
  assert.deepEqual(statesOf(slots, undefined, ...togglePatchesAt(radioFilm, 1.5)), { glasses: false, hat_red: false, hat_blue: true })
  assert.deepEqual(statesOf(slots, undefined, ...togglePatchesAt(radioFilm, 3.0)), { glasses: false, hat_red: true, hat_blue: false })
  assert.deepEqual(statesOf(slots, undefined, ...togglePatchesAt(radioFilm, 5.0)), { glasses: false, hat_red: false, hat_blue: true })
  assert.deepEqual(statesOf(slots, undefined, ...togglePatchesAt(radioFilm, 6.5)), { glasses: false, hat_red: true, hat_blue: false })

  // Overlapping same-toggle segments: enclosing outer span resumes once inner span ends.
  const nestedFilm = done(newFilm('w2b', 'Nested'), [
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 0, duration: 10, amount: 1 } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 2, duration: 2, amount: 0 } },
  ], 'hand')
  assert.deepEqual(statesOf(slots, undefined, ...togglePatchesAt(nestedFilm, 1)), { glasses: true, hat_red: true, hat_blue: false })
  assert.deepEqual(statesOf(slots, undefined, ...togglePatchesAt(nestedFilm, 3)), { glasses: false, hat_red: true, hat_blue: false })
  assert.deepEqual(statesOf(slots, undefined, ...togglePatchesAt(nestedFilm, 5)), { glasses: true, hat_red: true, hat_blue: false })

  // insert_time extends an active part: toggle segment cleanly (like light/open).
  const extended = done(newFilm('w2c', 'Insert'), [
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 1, duration: 4, amount: 1 } },
    { do: 'insert', at: 2, seconds: 3 },
  ], 'hand')
  assert.equal(extended.segments[0].start, 1)
  assert.equal(extended.segments[0].duration, 7)

  // togglesOf ignores invalid toggle IDs that violate OWN_ID.
  assert.deepEqual(
    togglesOf({ toggles: [{ id: 'ok_1' }, { id: '../bad' }, { id: 'has space' }, { id: '' }] }).map(t => t.id),
    ['ok_1'],
  )

  // Validation: a toggle rejects non-binary amount, strips fadeIn/fadeOut/ease, and films without one stay below 38.
  const noToggle = done(newFilm('w3', 'OwnFace'), [
    { do: 'add', segment: { row: 'her', part: 'face', kind: 'livliv:smile', start: 0, duration: 1, amount: 1 } },
  ], 'hand')
  assert.equal(noToggle.version, LIVLIV_OWN_SINCE)
  const stripped = done(newFilm('w4', 'NoFade'), [
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 0, duration: 2, amount: 1, fadeIn: 0.5, fadeOut: 0.5, ease: 'crisp' } },
  ], 'hand')
  assert.equal(stripped.segments[0].fadeIn, undefined)
  assert.equal(stripped.segments[0].fadeOut, undefined)
  assert.equal(stripped.segments[0].ease, undefined)
  assert.throws(() => done(newFilm('w5', 'BadAmount'), [
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 0, duration: 1, amount: 0.5 } },
  ], 'hand'), /0 \(off\) or 1 \(on\)/)
})

test('no slider goes past where a character moves more', () => {
  assert.deepEqual(mostFelt(), { turn: 1.5, nod: 2, hair: 2, breath: 2, gaze: 1 })
  assert.equal(mostFelt({ turn: 0.6 }).turn, 2)
  assert.deepEqual([mostFelt({ turn: 0 }).turn, mostFelt({ turn: 0.9 }).turn], [0, 1.65], 'nothing moves one that does not; else in the steps of a slider')
  assert.deepEqual([mostFelt({ hair: 0, hairFront: 0.5 }).hair, mostFelt({ hair: 0, hairFront: 0 }).hair], [2, 0])
  // One set past that before moves as the slider now shows it.
  assert.deepEqual([feltOf({ turn: 0.9 }, { turn: 1.87 }), feltOf({ turn: 0 }, { turn: 1.87 })], [{ turn: 0.9 * 1.65 }, { turn: 0 }])
  // One whose file has it past that moves as its file says.
  assert.equal(mostFelt({ turn: 1.8 }).turn, 1)
  for (const own of [{ turn: 1, gaze: 1 }, { turn: 0.9, gaze: 0.8 }]) {
    const [most, at] = [mostFelt(own), (feel: object) => feltOf(own, feel)]
    for (const name of ['turn', 'gaze'] as const) assert.ok(at({ [name]: most[name] })[name] > at({ [name]: most[name] - 0.05 })[name], name)
  }
})
