import type { Asked } from './animate/commands.ts'
import type { Film, Segment } from './animate/document.ts'
import type { LookValues } from './moves.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { FACE_SHIFT_NAMES } from '@myriad-you/figure-player/contract'
import { addedAt, usual } from './animate/adding.ts'
import { changedFrom } from './animate/changes.ts'
import { done } from './animate/commands.ts'
import { KINDS, MOVES_SINCE, newFilm, readFilm } from './animate/document.ts'
import { facesAt, momentOf } from './animate/sample.ts'
import { lookAt } from './looks.ts'
import { addedBy, movedBy, ONCE, restOfLook, secondsOf, TRIED, triedMove, type Tried } from './moves.ts'
import { SHIFTS, shifting, shiftSeconds, startOf, turnsAt, VIAS } from './shifts.ts'

const MOVES = Object.keys(TRIED) as Tried[]
const filmOf = (...segments: Partial<Asked>[]): Film => done({ ...newFilm('a', ''), seconds: 20 }, segments.map(segment => ({ do: 'add' as const, segment: { ...usual(segment.part ?? 'face', segment.kind!, 0), ...segment } })), 'hand')
const at = (film: Film, time: number) => momentOf(film, time).driver as Record<string, number>

test('each small move begins and ends as she was, without a jump, and has a name in every language', async () => {
  for (const kind of MOVES) {
    const move = triedMove(kind)
    const long = secondsOf(move)
    let before: LookValues = {}
    let most = 0
    for (let step = 0; step <= long * 240 + 1; step += 1) {
      const now = addedBy(move, step / 240)
      for (const name of new Set([...Object.keys(now), ...Object.keys(before)]) as Set<keyof LookValues>) {
        assert.ok(Math.abs((now[name] ?? 0) - (before[name] ?? 0)) < 0.11, `${kind} ${name} at ${step / 240}`)
        most = Math.max(most, Math.abs(now[name] ?? 0))
      }
      before = now
    }
    assert.ok(most > 0.15, kind)
    assert.equal(movedBy({ headYaw: 0.3 }, move, long), null)
    assert.ok(Object.values(movedBy({ headPitch: 1, bodyLift: 1, lidL: 0, lidR: 0 }, move, long / 2)!).every(value => value >= -1 && value <= 1))
  }
  Object.assign(globalThis, { document: { documentElement: {} } })
  const [words, { kindName }] = [await import('./copy.ts'), await import('./animate/copy.ts')]
  for (const language of ['zh', 'ja', 'en', 'ko'] as const) {
    words.chooseLanguage(language)
    assert.ok(MOVES.every(kind => words.copy.moves[kind]) && SHIFTS.every(shift => words.copy.shifts[shift]))
    const names = KINDS.body.map(kind => kindName(kind, 'body'))
    assert.equal(new Set(names).size, names.length, language)
    assert.ok(ONCE.every(kind => kindName(kind, 'body') !== kind), language)
  }
  Reflect.deleteProperty(globalThis, 'document')
})

test('she gets from one face to the next in each of the player’s ways, all there at the end, and passes through what she goes by', () => {
  assert.deepEqual([...SHIFTS].sort(), [...FACE_SHIFT_NAMES].sort())
  const [from, to] = [lookAt('downcast', 0)!, lookAt('excited', 0)!]
  const names = [...new Set([...Object.keys(from), ...Object.keys(to)])] as (keyof LookValues)[]
  const far = (a: LookValues, b: LookValues) => Math.max(...names.map(name => Math.abs((a[name] ?? restOfLook(name)) - (b[name] ?? restOfLook(name)))))
  for (const shift of SHIFTS) for (const via of [undefined, ...VIAS]) {
    const way = { shift, via }
    const long = shiftSeconds(way)
    assert.ok(far(shifting(from, to, way, 0), from) < 1e-9)
    assert.ok(far(shifting(from, to, way, long), to) < 1e-9, `${shift} ${via}`)
    let before = shifting(from, to, way, 0)
    for (let step = 1; step <= Math.ceil(long * 240); step += 1) {
      const now = shifting(from, to, way, step / 240)
      assert.ok(far(now, before) < 0.12, `${shift} ${via} at ${step / 240}: ${far(now, before)}`)
      before = now
    }
  }
  const half = (shift: typeof SHIFTS[number]) => { for (let time = 0; ; time += 0.01) if (shifting({}, { lipCurve: 1 }, { shift }, time).lipCurve! > 0.5) return time }
  assert.ok(half('snap') < half('ease') && half('ease') < half('pause') && half('ease') < half('slow'))
  assert.deepEqual(shifting({}, { lipCurve: 1 }, { shift: 'pause' }, 0.3).lipCurve, 0)
  // Her eyes go before her head, and her head goes a little past its end.
  const early = shifting({}, { gazeX: 0.5, headYaw: 0.5 }, { shift: 'slow' }, 0.4)
  assert.ok(early.gazeX! > early.headYaw! && early.headYaw! >= 0)
  assert.ok(Math.max(...Array.from({ length: 60 }, (_, index) => shifting({}, { headYaw: 0.5 }, { shift: 'snap' }, index / 100).headYaw!)) > 0.52)
  // From a smile by way of her plain face to another smile, the smile goes for a moment.
  const smiles = Array.from({ length: 200 }, (_, index) => shifting({ lipCurve: 0.9 }, { lipCurve: 0.9 }, { shift: 'ease', via: 'plain' }, index / 100).lipCurve!)
  assert.ok(Math.min(...smiles) < 0.6)
  assert.equal(startOf({ shift: 'ease' }), null)
  assert.ok(startOf({ shift: 'snap' })!.amount < 0.5)
})

test('in a film a small move is added to whatever she does, on the arm asked for, as long as it is there', () => {
  const lean = { part: 'body', kind: 'lean-left', start: 1, duration: 8, amount: 0.6 } as const
  const [bare, shrugs] = [filmOf(lean), filmOf(lean, { part: 'body', kind: 'shrug', start: 4 })]
  const [a, b] = [at(bare, 4.5), at(shrugs, 4.5)]
  assert.ok(Math.abs(a.bodyLean - b.bodyLean) < 1e-9 && b.bodyLift - a.bodyLift > 0.45 && b.browLift - a.browLift > 0.5 && b.armRaiseL > 0.3 && b.armRaiseR > 0.3)
  assert.deepEqual(at(bare, 7), at(shrugs, 7))
  // With her eyes shut a sigh does not shut them more; two at once add up within what she can.
  const both = filmOf({ kind: 'shut', start: 0, duration: 10 }, { part: 'body', kind: 'sigh', start: 3 }, { part: 'body', kind: 'startle', start: 3.5 })
  for (let time = 2; time < 8; time += 0.05) assert.ok(at(both, time).lidL >= 0 && Math.abs(at(both, time).bodyLift) <= 1)
  const beat = (side?: 'L' | 'R' | 'both') => at(filmOf({ part: 'body', kind: 'beat', start: 2, duration: 1, ...(side ? { side } : { side: undefined }) }), 2.2)
  assert.ok(beat().armRaiseR > 0.3 && beat().armRaiseL === 0 && beat('L').armRaiseL > 0.3 && beat('L').armRaiseR === 0 && beat('both').armRaiseL > 0.3)
  // Twice in its time, she hops twice.
  const hops = Array.from({ length: 200 }, (_, index) => at(filmOf({ part: 'body', kind: 'bounce', start: 2, duration: 1, repeat: 2 }), 2 + index / 200 - 0.07).bodyLift)
  assert.equal(hops.filter((value, index) => index > 0 && index < 199 && value > 0.05 && value > hops[index - 1] && value >= hops[index + 1]).length, 2)
})

test('in a film a face comes in a way of its own, and an older studio is told', () => {
  const film = (more: Partial<Segment> = {}) => filmOf({ kind: 'downcast', start: 1, duration: 4 }, { kind: 'excited', start: 5, duration: 5, ...more })
  assert.ok(film().version < MOVES_SINCE)
  for (const shift of SHIFTS) for (const via of [undefined, 'plain', 'amazed'] as const) {
    const way = film({ shift, via })
    assert.equal(way.version, MOVES_SINCE)
    let before = at(way, 4.8)
    for (let time = 4.8; time < 9; time += 1 / 120) {
      const now = at(way, time)
      for (const name of ['lipCurve', 'lidL', 'browLift', 'headPitch', 'headRoll', 'bodyLift'] as const) assert.ok(Math.abs(now[name] - before[name]) < 0.12, `${shift} ${via} ${name} at ${time}`)
      before = now
    }
    // Once she is there she is as with any other way, however old the look is by then.
    if (!via) assert.ok(Math.abs(at(way, 9.4).lipCurve - at(film(), 9.4).lipCurve) < 1e-6)
    assert.ok((facesAt(way, 9, () => 1).get('excited') ?? 0) > 0.99)
  }
  assert.ok(at(film({ shift: 'pause' }), 5.3).lipCurve < at(film(), 5.3).lipCurve)
  assert.ok(at(film({ shift: 'snap' }), 5.2).bodyLift > 0.1)
  // The look is not gone into before she has passed what she goes by way of.
  assert.ok(turnsAt({ shift: 'pause', via: 'plain' }) > 0.7)

  const { id } = film().segments[1]
  const change = (from: Film, set: Partial<Segment>) => done(from, [{ do: 'change', id: from.segments[1].id, set }], 'hand')
  const shifted = film({ shift: 'snap', via: 'amazed' })
  assert.ok(id)
  assert.deepEqual([change(shifted, { ease: 'crisp' }).segments[1]].map(({ shift, via }) => [shift, via]), [[undefined, undefined]])
  assert.equal(change(shifted, { shift: undefined }).segments[1].via, undefined)
  assert.equal(change(shifted, { kind: 'blink' }).segments[1].shift, undefined)
  const halves = done(shifted, [{ do: 'split', id: shifted.segments[1].id, at: 8 }], 'hand')
  assert.deepEqual(halves.segments.filter(({ kind }) => kind === 'excited').map(({ shift }) => shift), ['snap', undefined])
  for (const time of [7.9, 8.05, 8.5]) assert.ok(Math.abs(at(halves, time).lipCurve - at(shifted, time).lipCurve) < 1e-6, `${time}`)
  for (const wrong of [{ kind: 'blink', shift: 'snap' }, { kind: 'smile', via: 'plain' }, { part: 'head', kind: 'up', shift: 'snap' }, { kind: 'smile', shift: 'fast' }]) assert.throws(() => filmOf(wrong as Partial<Asked>), /shift/)
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(shifted)))!.film.segments, shifted.segments)
})

test('cut short by what comes right after, a face comes as it did, and a loop does not go to its face anew each time', () => {
  for (const shift of SHIFTS) {
    const whole = filmOf({ kind: 'downcast', start: 1, duration: 4 }, { kind: 'excited', start: 5, duration: 6, shift })
    const { id } = whole.segments[1]
    const cut = 5 + shiftSeconds({ shift }) * 0.6
    const halves = done(whole, [{ do: 'split', id, at: cut }], 'hand')
    for (let time = 5; time < cut - 0.15; time += 0.05) for (const name of ['lipCurve', 'headPitch', 'bodyLift', 'lidL'] as const) assert.ok(Math.abs(at(whole, time)[name] - at(halves, time)[name]) < 1e-6, `${shift} ${name} at ${time}`)
  }
  const round = (more: Partial<Asked>): Film => done({ ...newFilm('a', ''), seconds: 6, action: { clip: 'idle', loop: true } } as Film, [{ do: 'add', segment: { ...usual('face', 'smile', 0), start: 0, duration: 6, ...more } as Asked }], 'hand')
  for (const shift of SHIFTS) for (let time = 0; time < 6; time += 0.1) for (const name of ['eyeWide', 'lipCurve', 'bodyLift'] as const) assert.ok(Math.abs(at(round({ shift, via: 'plain' }), time)[name] - at(round({}), time)[name]) < 1e-6, `${shift} ${name} at ${time}`)
})

test('what is put after a face that comes in a way of its own changes nothing before the player is told it does', () => {
  for (const shift of SHIFTS) for (const [duration, then, next] of [[1, undefined, 4], [2, undefined, 5], [0.5, 'hold', 12], [0.5, 'hold', 3.5]] as const) {
    const before = filmOf({ kind: 'smile', start: 3, duration, then, shift })
    const after = done(before, [{ do: 'add', segment: { ...usual('face', 'sad', 0), start: next, duration: 3 } as Asked }], 'hand')
    const from = changedFrom(before, after)
    for (let time = 0; time < Math.min(from, 15); time += 0.05) for (const name of ['lipCurve', 'browLift', 'eyeSmile', 'bodyLift', 'lidL'] as const) assert.ok(Math.abs(at(before, time)[name] - at(after, time)[name]) < 1e-6, `${shift} ${duration} ${then} ${name} at ${time}, said from ${from}`)
  }
})

test('small moves at once are added, and none is pushed aside', () => {
  const sigh = filmOf({ part: 'body', kind: 'sigh', start: 3 })
  assert.equal(addedAt(sigh, { ...usual('body', 'shrug', 0) }, 4.5).start < 4.5, true)
  const [one, two] = [at(filmOf({ part: 'body', kind: 'beat', start: 2, side: 'L' }, { part: 'body', kind: 'beat', start: 2 }), 2.2), at(filmOf({ part: 'body', kind: 'beat', start: 2, side: 'both' }), 2.2)]
  assert.deepEqual([one.armRaiseL, one.armRaiseR], [two.armRaiseL, two.armRaiseR])
})

test('an AI is told of every one of them', () => {
  const tools = readFileSync(new URL('../src-tauri/src/tools.json', import.meta.url), 'utf8')
  assert.ok(ONCE.every(kind => tools.includes(kind)))
  assert.equal(tools.split(`"via": { "enum": ${JSON.stringify(['none', ...VIAS]).replaceAll(',', ', ')}`).length, 3)
  assert.equal(tools.split(`"shift": { "enum": ${JSON.stringify(['none', ...SHIFTS]).replaceAll(',', ', ')}`).length, 3)
})
