import type { Params } from '@livliv-dev/player/runtime'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as player from '@livliv-dev/player/runtime'
import { done } from '../animate/commands.ts'
import { usual, usuals } from '../animate/adding.ts'
import { ACTS_SINCE, goesAlong, KINDS, laneOf, mayCut, mayJoin, newFilm, readFilm, VERSION } from '../animate/document.ts'
import { CONTROL_NAMES, LIVLIV, SHARED } from '../animate/motion.ts'
import { actsAt, fadesOf, heldAt, momentOf, peakOf, quietAt } from '../animate/sample.ts'
import { ownTo } from '../characters.ts'
import { isLook } from '../looks.ts'
import { ONCE } from '../moves.ts'
import { actedAt, withActs } from './acting.ts'
import { actOf, ACTS, hasWay, isAct } from './acts.ts'
import { poseOf } from './pose.ts'

const still = { faces: new Map<string, number>(), open: 1, breath: 0.5, grounded: false }
const plain = () => poseOf({ driver: {}, mouth: null }, still)
const [words, icons] = ['copy.ts', 'MoveIcon.tsx'].map(name => readFileSync(new URL(`../animate/${name}`, import.meta.url), 'utf8'))
const part = (kind: string, start = 0, more = {}) => ({ ...usual('body', kind, start), ...more }) as never as Parameters<typeof actedAt>[1]

test('each of the player’s own moves is known by the name and the time the player has for it', () => {
  for (const kind of ACTS) {
    const { id, seconds, fullest } = actOf(kind)
    const action = new player.ActionPlayer()
    action.play(id as never)
    assert.ok(action.busy, `the player has no ${id}`)
    action.update(seconds - 0.002)
    assert.ok(action.busy, `${kind} is over sooner`)
    action.update(0.004)
    // What it takes off a drawn face goes a little later than the move.
    assert.equal((action as unknown as { playing: unknown[] }).playing.length, 0, `${kind} goes on longer`)
    assert.ok(fullest > 0 && fullest < seconds)
    // Most of all it ever is is there at its fullest.
    const far = (time: number) => { const { offsets, y, s } = actedAt(player, part(kind), time, false)!; return Object.entries(offsets).reduce((sum, [name, by]) => sum + Math.abs(by) / (/^(angle|body)/.test(name) ? 10 : 1), Math.abs(y) * 40 + Math.abs(s - 1) * 20) }
    const most = Math.max(...Array.from({ length: Math.floor(seconds * 50) }, (_, index) => far(index / 50)))
    assert.ok(far(fullest) > 0.75 * most, `${kind}: ${far(fullest)} of ${most}`)
    assert.ok(!isLook(kind) && !(ONCE as readonly string[]).includes(kind) && KINDS.body.includes(kind))
    // It is named in every language, and drawn.
    const named = new RegExp(`[ {](?:'${kind}'|${kind}): '`, 'g')
    assert.equal(words.match(named)?.length, 4, kind)
    assert.ok(new RegExp(`^  '${kind}': `, 'm').test(icons), kind)
  }
})

test('it goes the way that is asked for, however often it is looked at, and the other way is its mirror image', () => {
  for (const kind of ACTS.filter(hasWay)) {
    const { fullest, way } = actOf(kind)
    const at = (side: string) => actedAt(player, part(kind, 0, { side }), fullest, false)!.offsets
    const main = (kind === 'fidget' || Math.abs(at('R').angleX ?? 0) < 4.5) ? 'angleZ' : 'angleX'
    assert.ok(at('R')[main]! > 0 && at('L')[main]! < 0, `${kind} ${way} ${JSON.stringify(at('R'))}`)
    for (let time = 0; time < 5; time += 1) assert.deepEqual(at('R'), at('R'))
    for (const name of ['angleX', 'angleZ', 'bodyX', 'bodyZ'] as const) assert.equal(Math.abs(at('L')[name] ?? 0), Math.abs(at('R')[name] ?? 0))
    assert.equal(at('L').angleY, at('R').angleY)
  }
  for (const kind of ACTS.filter(kind => !hasWay(kind))) assert.deepEqual(actedAt(player, part(kind, 0, { side: 'L' }), 0.5, false), actedAt(player, part(kind, 0, { side: 'R' }), 0.5, false))
})

test('it is as long as its segment, as often as is asked, and nothing before and after', () => {
  const once = part('bow', 2)
  assert.deepEqual([1.99, 4.01].map(time => actedAt(player, once, time, false)), [null, null])
  const [slow, twice] = [part('bow', 0, { duration: 4 }), part('bow', 0, { duration: 4, repeat: 2 })]
  const near = (a: Partial<Params>, b: Partial<Params>) => { for (const name of Object.keys(a) as (keyof Params)[]) assert.ok(Math.abs(a[name]! - (b[name] ?? 0)) < 1e-6, name) }
  near(actedAt(player, slow, 1.6, false)!.offsets, actedAt(player, part('bow'), 0.8, false)!.offsets)
  near(actedAt(player, twice, 2.8, false)!.offsets, actedAt(player, part('bow'), 0.8, false)!.offsets)
})

test('it is added to what she does, within what the player draws, and leaves the mouth to the voice', () => {
  const with_ = (kind: string, at: number, quiet = 1, pose = plain(), grounded = false, held: Record<string, number> = {}) => withActs(player, pose, [actedAt(player, part(kind), at, grounded)!], { quiet, held: new Map(Object.entries(held)) }, grounded)
  const turned = poseOf({ driver: { headYaw: 0.9 }, mouth: null }, still)
  assert.equal(with_('turn-away', 0.9, 1, turned).params.angleX, 30)
  assert.ok(with_('turn-away', 0.9).params.angleX > 10)
  assert.deepEqual([with_('gasp', 0.2, 1).params.mouthOpen > 0.3, with_('gasp', 0.2, 0).params.mouthOpen], [true, 0])
  // A drawn face gives way to a move that is of the eyes, and is there again after it.
  const smiling = { ...plain(), params: { ...plain().params, smile: 1 }, faces: { angry: 1 } }
  const during = with_('flinch', 0.3, 1, smiling)
  assert.deepEqual([during.params.smile, during.faces.angry], [0, 0])
  assert.ok(with_('flinch', 0.94, 1, smiling).params.smile > 0.95)
  assert.deepEqual(with_('bow', 0.8, 1, smiling).faces, { angry: 1 })
  // Her feet stay on the ground: what goes down is in the knees.
  const low = with_('flinch', 0.08, 1, plain(), true)
  assert.ok(low.crouch < -0.01 && low.move.y === 0)
  assert.ok(with_('flinch', 0.08).move.y < -0.01)
  const near = with_('come-closer', 0.8)
  assert.ok(near.scale > 1.04 && near.move.s === near.scale)
  assert.equal(plain().scale, 1)
  // What curves have of her stays theirs.
  const kept = with_('bow', 0.8, 1, plain(), false, { headPitch: 1, lidL: 1, lidR: 0.5, bodyLift: 1 })
  assert.deepEqual([kept.params.angleY, kept.params.eyeLOpen, kept.params.eyeROpen, kept.move.y], [0, 1, 0.5, 0])
  assert.equal(actedAt(player, part('blinks', 0, { amount: 0 }), 0.35, false), null)
  // Her body turns no farther with a move than without, and not at all with her head when it is not to.
  const yaw = 0.35
  const total = ({ params }: ReturnType<typeof plain>) => params.bodyX + params.angleX * yaw
  const posed = (driver: object) => poseOf({ driver, mouth: null }, { ...still, yaw })
  assert.ok(Math.abs(total(with_('turn-away', 0.9, 1, posed({ torsoTurn: 1 }))) - 20.5) < 1e-6)
  assert.ok(Math.abs(total(with_('look-away', 0.9, 1, posed({ torsoFollow: 0 })))) < 1e-6)
})

test('her body turns by itself, and goes along with her head as far as is asked', () => {
  const turn = (driver: object) => poseOf({ driver, mouth: null }, { ...still, yaw: 0.25 }).params.bodyX
  assert.deepEqual([turn({ torsoTurn: 1 }), turn({ torsoTurn: -0.5 }), turn({ headYaw: 1 })], [17.5, -8.75, 0])
  // With her head it goes no farther than that.
  assert.equal(turn({ torsoTurn: 1, headYaw: 1 }), 10)
  // All the player adds is taken off again.
  assert.deepEqual([turn({ headYaw: 1, torsoFollow: 0 }), turn({ headYaw: -0.4, torsoFollow: 0.5 })], [-7.5, 1.5])
  assert.deepEqual(CONTROL_NAMES.filter(name => LIVLIV.includes(name) !== SHARED.includes(name)), ['torso', 'follow', 'wide', 'smile', 'lips', 'blush'])
  assert.deepEqual([ownTo('livliv').controls, ownTo('catchlight')], [LIVLIV, { acts: [], controls: SHARED }])
})

test('in a film they go along with whatever she does, several at once, and move no figure of another’s', () => {
  const film = done({ ...newFilm('a', ''), seconds: 10 }, [
    { do: 'add', segment: usual('body', 'forward', 1) }, { do: 'add', segment: usual('body', 'giggle', 1) }, { do: 'add', segment: usual('body', 'come-closer', 1.2) },
    { do: 'add', segment: { row: 'mouth', kind: 'a', start: 4, duration: 1, amount: 1 } },
  ], 'hand')
  assert.equal(film.segments.length, 4)
  assert.equal(film.version, ACTS_SINCE)
  assert.equal(VERSION >= ACTS_SINCE, true)
  assert.equal(readFilm(JSON.parse(JSON.stringify(film)))!.film.segments.length, 4)
  assert.deepEqual(actsAt(film, 1.5).map(({ kind }) => kind), ['giggle', 'come-closer'])
  const bare = { ...film, segments: film.segments.filter(({ kind }) => !isAct(kind)) }
  for (const time of [1.2, 1.8, 2.6]) assert.deepEqual(momentOf(film, time).driver, momentOf(bare, time).driver)
  // A curve that turns the body did nothing of a LivLiv character before.
  const turned = done({ ...newFilm('b', ''), seconds: 10 }, [{ do: 'add', segment: { row: 'her', part: 'motion', kind: 'curves', start: 0, duration: 2, amount: 1, fadeIn: 0, fadeOut: 0, values: { torso: 1, up: 0 } } }], 'hand')
  assert.ok(turned.version < ACTS_SINCE)
  const hers = done(turned, [{ do: 'film', set: { figure: { key: `livliv:${'a'.repeat(64)}`, package: 'a'.repeat(64), name: 'A', kind: 'livliv' } } }], 'hand')
  assert.deepEqual([hers.version, readFilm(JSON.parse(JSON.stringify({ ...hers, version: 35 })))!.film.version], [ACTS_SINCE, ACTS_SINCE])
  const later = done({ ...hers, version: 35, segments: [] }, [{ do: 'add', segment: { row: 'her', part: 'motion', kind: 'curves', start: 0, duration: 2, values: { torso: 1 } } }], 'hand')
  assert.equal(later.version, ACTS_SINCE)
  assert.deepEqual([...heldAt(turned, 1)], [['headPitch', 1], ['torsoTurn', 1]])
  assert.deepEqual([quietAt(film, 2), quietAt(film, 4.5), quietAt(bare, 9)], [1, 0, 1])
  const giggle = film.segments.find(({ kind }) => kind === 'giggle')!
  assert.deepEqual([goesAlong(giggle), mayJoin(giggle), mayCut(giggle), fadesOf(giggle), laneOf(giggle)], [true, false, false, [0, 0], 'once giggle'])
  assert.ok(Math.abs(peakOf(giggle) - 1.5) < 1e-6)
})

test('an AI is told of them for a character that has them, and for no other', () => {
  assert.ok(ACTS.every(kind => kind in usuals(true) && !(kind in usuals())))
  const agent = readFileSync(new URL('../animate/agent.ts', import.meta.url), 'utf8')
  assert.ok(agent.includes('own_moves'))
  assert.ok(readFileSync(new URL('../../src-tauri/src/tools.json', import.meta.url), 'utf8').includes('own_moves'))
})
