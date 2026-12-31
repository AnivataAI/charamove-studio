import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { Film } from '../animate/document.ts'
import { done } from '../animate/commands.ts'
import { CATCHLIGHT_SINCE, newFilm, readFilm } from '../animate/document.ts'
import { lengthFor } from '../animate/recording.ts'
import { momentOf } from '../animate/sample.ts'
import { characterOf, kindOfFile, MAKERS } from '../characters.ts'
import { characterKey, readCharacter } from '../livliv/about.ts'
import { MOST_BYTES } from '../livliv/read.ts'
import { lend } from './lend.ts'
import { canMove, CONTROLS, Easing, type Pose, poseOf, shutAt, withoutIn } from './pose.ts'
import { HEAD, readCatchlight } from './read.ts'
import { CatchlightRun, type Moving, roomFor, standFor } from './run.ts'

const HASH = 'a'.repeat(64)
const SOME = ['mouth_open', 'mouth_smile', 'mouth_width', 'mouth_funnel', 'head_yaw', 'head_pitch', 'body_roll', 'body_move_y', 'eye_left_open', 'eye_left_gaze_x', 'blush']
const add = (part: string, kind: string, start: number, duration: number, amount = 1) => ({ do: 'add' as const, segment: { row: 'her' as const, part: part as never, kind, start, duration, amount, fadeIn: 0.1, fadeOut: 0.1 } })
const film = done({ ...newFilm('a', ''), seconds: 20 }, [add('body', 'rise', 1, 2), add('head', 'turn-left', 0.5, 2), add('body', 'lean-left', 9, 3), add('face', 'smile', 11, 4)], 'hand')

/** A file with sections so long, `more` added to how long the last says it is. */
function made(lengths: number[], { version = 7, more = 0, head = HEAD } = {}): ArrayBuffer {
  const table = 14 + 16 * lengths.length
  const view = new DataView(new ArrayBuffer(table + lengths.reduce((sum, each) => sum + each, 0)))
  ;[...head].forEach((letter, at) => view.setUint8(at, letter.charCodeAt(0)))
  view.setUint16(8, version, true)
  view.setUint32(10, lengths.length, true)
  let at = table
  for (const [index, length] of lengths.entries()) {
    view.setUint32(14 + 16 * index, index, true)
    view.setBigUint64(18 + 16 * index, BigInt(at), true)
    view.setUint32(26 + 16 * index, length + (index === lengths.length - 1 ? more : 0), true)
    at += length
  }
  return view.buffer
}

test('what is no character of Catchlight’s is refused, with why, before its player sees it', () => {
  const why = (bytes: ArrayBuffer) => { try { return readCatchlight(bytes).length } catch (error) { return (error as Error).message } }
  assert.equal(why(made([5, 9])), 60)
  assert.equal(why(new ArrayBuffer(3)), 'catchlight-not-one')
  assert.equal(why(made([5], { head: 'PKPKPKPK' })), 'catchlight-not-one')
  assert.deepEqual([4, 5, 7, 8].map(version => why(made([5], { version }))), ['catchlight-older', 35, 35, 'catchlight-newer'])
  assert.equal(why(made([5, 9], { more: 1 })), 'catchlight-broken')
  assert.equal(why(made([])), 'catchlight-broken')
  const cut = made([5, 9])
  new DataView(cut).setUint32(10, 4000, true)
  assert.equal(why(cut), 'catchlight-broken')
  assert.equal(why({ byteLength: MOST_BYTES + 1 } as ArrayBuffer), 'catchlight-large')
  const rust = readFileSync(new URL('../../src-tauri/src/characters.rs', import.meta.url), 'utf8')
  assert.ok(rust.includes(`head: b"${HEAD}"`))
  for (const { ending } of Object.values(MAKERS)) assert.ok(rust.includes(`ending: "${ending}"`))
})

test('what is lent is given back, however it goes: what was its own, and what it had from elsewhere', async () => {
  const target = Object.create({ gpu: 1 }) as { gpu?: number, ask?: number }
  target.ask = 2
  const now = () => [target.gpu, target.ask, Object.keys(target).join()]
  assert.deepEqual(lend(target, { gpu: undefined, ask: 3 }, now).slice(0, 2), [undefined, 3])
  assert.deepEqual(now(), [1, 2, 'ask'])
  assert.throws(() => lend(target, { gpu: 5 }, () => { throw new Error('a') }))
  assert.deepEqual(now(), [1, 2, 'ask'])
  const later = lend(target, { gpu: undefined }, async () => { await null; throw new Error('b') })
  assert.equal(target.gpu, undefined)
  await assert.rejects(later)
  assert.deepEqual(now(), [1, 2, 'ask'])
})

test('its player is held to one version: what it is asked for is not all said to stay', () => {
  assert.equal(JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).dependencies['@catchlight/player'], '0.15.0')
})

test('a film with one says so, and which version knows of it', () => {
  const key = characterKey({ hash: HASH, kind: 'catchlight' })
  assert.deepEqual([characterOf(key), characterOf(`livliv:${HASH}`), characterOf('site:3'), characterOf(undefined)], [{ kind: 'catchlight', hash: HASH }, { kind: 'livliv', hash: HASH }, null, null])
  assert.deepEqual(['/a/B.CLM', '/a/b.livliv', '/a/b.png', 'clm'].map(kindOfFile), ['catchlight', 'livliv', undefined, undefined])
  assert.ok(readCharacter({ hash: HASH, kind: 'catchlight', about: { name: 'a', author: null, license: null } }) !== null && readCharacter({ hash: HASH, kind: 'other', about: { name: 'a', author: null, license: null } }) === null)
  const figure = { key, package: HASH, name: 'A', kind: 'catchlight' as const }
  const put = done(newFilm('a', ''), [{ do: 'film', set: { figure } }], 'hand')
  assert.equal(put.version, CATCHLIGHT_SINCE)
  assert.deepEqual(readFilm(JSON.parse(JSON.stringify(put)))!.film.figure, figure)
  assert.equal(readFilm({ ...put, figure: { ...figure, kind: 'other' } })!.film.figure, null)
  for (const other of [{ package: '../a' }, { package: 'b'.repeat(64) }, { key: 'site:3' }, { kind: 'livliv' }]) assert.equal(readFilm({ ...put, figure: { ...figure, ...other } })!.film.figure, null)
})

test('every pose is one its controls can be put to; the lips shut for m, and a smile gives way to vowels', () => {
  const at = (driver: object, mouth: Parameters<typeof poseOf>[0]['mouth'] = null) => poseOf({ driver, mouth }, { breath: 1, lean: -1 })
  for (const value of [-3, -1, 0, 1, 3]) {
    const all = at(Object.fromEntries(['headYaw', 'headPitch', 'headRoll', 'bodyLean', 'bodyPitch', 'bodyLift', 'gazeX', 'gazeY', 'lidL', 'lidR', 'eyeWide', 'eyeSmile', 'browLift', 'anger', 'lipCurve', 'accentBlush', 'jaw', 'mouthRound'].map(name => [name, value])))
    for (const [name, each] of Object.entries(all)) assert.ok(each >= -1 && each <= 1, `${name} ${each}`)
  }
  assert.equal(at({ mouthSeal: 1 }, 'closed').mouth_open, 0)
  assert.ok(at({ jaw: 0.85 }, 'a').mouth_open === 1 && at({ jaw: 0.425 }, 'a').mouth_open === 0.5)
  assert.ok(at({ jaw: 0.85, lipCurve: 1 }, 'a').mouth_smile < at({ lipCurve: 1 }).mouth_smile)
  assert.ok(at({ bodyLean: 1 }).body_roll < 0)
  // Sad, the inner ends of the brows go up; angry, down.
  assert.ok(at({ lipCurve: -0.5 }).brow_left_inner_height > 0 && at({ lipCurve: -0.5, anger: 1 }).brow_left_inner_height < 0)
})

test('it goes to a pose soon and never past it; in a blink the lids are shut whatever they were', () => {
  const easing = new Easing()
  const pose = (head_yaw: number, eye_left_open = 0): Pose => ({ head_yaw, eye_left_open })
  easing.rest(pose(0))
  let before = 0
  for (let step = 0; step < 60; step += 1) {
    easing.step(pose(1))
    const { head_yaw: now } = easing.pose()
    assert.ok(now > before && now <= 1)
    before = now
  }
  assert.ok(before > 0.99)
  assert.deepEqual([shutAt(0), shutAt(0.09), shutAt(1)], [0, 1, undefined])
  assert.equal(easing.pose(1).eye_left_open, -1)
  assert.equal(easing.pose(1).head_yaw, before)
})

/** A player that only notes what it is asked. */
class Noted implements Moving {
  readonly controls
  readonly canvas = {} as HTMLCanvasElement
  lost = false
  readonly largest = 8192
  bounds: Moving['bounds'] = [-250, -900, 250, 1000]
  poses: Pose[] = []
  drawn: string[] = []
  size = ''
  steps = 0
  private values: Pose = {}
  constructor(names: readonly string[] = SOME) { this.controls = new Map(names.map(name => [name, []])) }
  get head(): Moving['head'] { const by = -20 * (this.values.body_roll ?? 0); return [-120 + by, 640, 120 + by, 940] }
  set(values: Pose): void { this.values = values }
  settle(): void { this.poses = [] }
  look(): void {}
  resize(width: number, height: number): void { this.size = `${width} ${height}` }
  step(): void { this.steps += 1; this.poses.push(this.values) }
  draw(): void { this.drawn.push(this.size) }
  dispose(): void {}
}
const page = { createElement: () => ({ width: 1, height: 1, getContext: () => ({ clearRect() {}, drawImage() {} }) }) }
const running = (player = new Noted()) => {
  Object.assign(globalThis, { document: page })
  const run = new CatchlightRun(player)
  run.setFilm(film)
  return { run, player }
}

test('however a time is come to, she does the same there', () => {
  const [{ run: played, player: one }, { run: jumped, player: other }] = [running(), running()]
  for (let frame = 0; frame <= 450; frame += 1) assert.ok(played.go(frame / 30, Infinity))
  assert.equal(one.steps, 204 + 900)
  // She is not run up again to go on; and is when she goes back, or far on.
  for (const time of [12, 3, 15]) assert.ok(jumped.go(time, Infinity))
  assert.equal(other.steps, 240 + (204 + 180) + 240)
  const last = (player: Noted) => player.poses.slice(-60).flatMap(pose => Object.values(pose))
  const theirs = last(one)
  for (const [index, value] of last(other).entries()) assert.ok(Math.abs(value - theirs[index]) < 1e-6)
  // A little at a time comes to the same.
  let turns = 0
  while (!jumped.go(9, 0)) turns += 1
  assert.ok(turns > 200 && jumped.time === 9)
  assert.deepEqual(momentOf(film, 9).driver, jumped.driver)
})

test('it is drawn at the size asked for once it is there, and not again for nothing; a change is seen', () => {
  const { run, player } = running()
  run.fit(540)
  assert.ok(run.go(2, Infinity) && run.go(2, Infinity))
  assert.deepEqual(player.drawn, [`${run.canvas.width} 540`])
  run.fit(99999)
  assert.ok(run.go(2, Infinity))
  assert.equal(run.canvas.height, 4096)
  run.setFilm(done(film, [add('gaze', 'up', 1.5, 2)], 'hand'))
  const { steps } = player
  assert.ok(run.time === null && run.go(2, Infinity) && player.steps > steps)
  // Taken away as it is drawn, what is on the canvas is not taken for the picture.
  const other = running()
  other.player.draw = () => { other.player.lost = true }
  assert.throws(() => other.run.go(2, Infinity), { message: 'figure-lost' })
  player.lost = true
  assert.throws(() => run.go(2.1, Infinity), { message: 'figure-lost' })
  assert.equal(run.gone, true)
})

test('what one cannot do is told by its controls; one with none is refused', () => {
  assert.deepEqual(running().run.without, ['gesture', 'light'])
  assert.deepEqual(withoutIn(['mouth_open', 'head_roll']), ['body', 'face', 'gaze', 'gesture', 'light'])
  assert.deepEqual(withoutIn(['head_roll'])[0], 'mouth')
  assert.deepEqual([['mouth_open'], ['blush'], ['leg_left_swing'], []].map(canMove), [true, true, false, false])
  assert.deepEqual(CONTROLS.filter(name => withoutIn([name]).length === 7), ['eye_left_open', 'eye_right_open', 'mouth_width', 'teeth_upper_raise', 'mouth_funnel', 'lip_lower_drop'])
  assert.throws(() => running(new Noted(['leg_left_swing'])), { message: 'catchlight-still' })
  assert.throws(() => running(Object.assign(new Noted(), { bounds: null })), { message: 'catchlight-broken' })
})

test('where it stands goes by how much of it there is, and where its head goes by itself', () => {
  const { run } = running()
  assert.ok(run.room.whole && run.leans.bodyLean![1].x > 0)
  assert.ok(run.face!.y > 0 && run.face!.x > 0 && run.face!.x + run.face!.width < run.size.width)
  const half = roomFor([-200, 300, 200, 1000], [-120, 640, 120, 940])
  assert.ok(!half.whole && standFor(half).y > 1)
  assert.deepEqual([roomFor([0, 0, 10, 30], null).whole, roomFor([0, 0, 10, 20], null).whole], [true, false])
  // Its feet are a little above the frame's foot.
  const { y, size } = standFor({ whole: true })
  assert.ok(Math.abs(y - size * 0.02 / 1.12 - 0.985) < 0.002)
})

test('what was recorded of a face moves her too, the mouth by the voice or as it was recorded', () => {
  const curve = (value: number) => Array.from({ length: lengthFor(10) }, () => value * 1000)
  const recording = { name: 'me.mov', seconds: 10, blinks: [], curves: { headYaw: curve(0.5), lidL: curve(0), jaw: curve(0.6) } }
  const taken = (mouth?: 'own') => done({ ...newFilm('f', 'f'), seconds: 10 }, [
    { do: 'recording', id: 'r1', recording }, { do: 'add', segment: { row: 'her', part: 'performance', kind: 'recorded', recording: 'r1', start: 0, duration: 10, ...(mouth ? { mouth } : {}) } },
    { do: 'add', segment: { row: 'mouth', kind: 'u', start: 5, duration: 0.5, amount: 1 } },
  ], 'hand')
  const pose = (film: Film, time: number) => poseOf(momentOf(film, time), { breath: 0, lean: 1 })
  const silent = pose(taken(), 2)
  assert.deepEqual([silent.head_yaw, silent.eye_left_open, silent.eye_right_open].map(value => Math.round(value * 100) / 100), [0.5, -1, 0])
  assert.ok(silent.mouth_open > 0.8 && silent.mouth_funnel === 0)
  assert.ok(pose(taken(), 5.25).mouth_funnel > 0.8)
  assert.ok(pose(taken('own'), 5.25).mouth_funnel === 0 && pose(taken('own'), 5.25).mouth_open > 0.8)
})
