// The player's own moves (acts.ts) laid over what a film asks of her. The player plays them on and picks a side by
// chance; here each is asked for as it is so long after it began, on the side the film says, so that the preview, a jump
// and the export are the same.

import type { ActionPlayer, Params } from '@livliv-dev/player/runtime'
import type { Segment } from '../animate/document.ts'
import type { Pose } from './pose.ts'
import { actOf, isAct } from './acts.ts'

type Player = Pick<typeof import('@livliv-dev/player/runtime'), 'ActionPlayer' | 'addGaze' | 'PARAM_RANGES' | 'smooth'>
/** What it keeps to itself of what it plays. */
type Playing = { playing: { side: number }[] }

/** Of these the eyes and the mouth are the move: a drawn face gives way to them. */
const LIVE: ReadonlySet<string> = new Set(['skeptical', 'gasp', 'flinch'])
/** Over so long a drawn face goes and comes back, seconds. */
const GIVES = [0.12, 0.3] as const

export interface Acted {
  offsets: Partial<Params>
  gaze: { x: number, y: number }
  y: number
  s: number
  /** How much of a drawn face gives way. */
  live: number
}

/** What `segment`, one of its moves, does at `time`; null when it is not there then. */
export function actedAt(player: Player, { kind, start, duration, amount, repeat = 1, side }: Pick<Segment, 'kind' | 'start' | 'duration' | 'amount' | 'repeat' | 'side'>, time: number, grounded: boolean): Acted | null {
  if (!isAct(kind) || amount <= 0 || time < start || time >= start + duration) return null
  const { id, seconds, way } = actOf(kind)
  const each = duration / repeat
  const at = Math.min(((time - start) % each) / each * seconds, seconds - 1e-6)
  const action = new player.ActionPlayer()
  action.grounded = grounded
  action.play(id as Parameters<ActionPlayer['play']>[0], amount)
  for (const playing of (action as unknown as Playing).playing) playing.side = way === undefined ? 1 : way * (side === 'L' ? -1 : 1)
  const offsets = { ...action.update(at) }
  return { offsets, gaze: { ...action.gaze }, y: action.y, s: action.s, live: LIVE.has(kind) ? player.smooth(0, GIVES[0], at) * (1 - player.smooth(seconds - GIVES[1], seconds, at)) : 0 }
}

/** What the moves may have of her: `quiet`, how much of her mouth, which is the voice's first; `held`, how much of each control curves have, which take the place of all else in it. */
export interface Room { quiet: number, held: ReadonlyMap<string, number> }
export const FREE: Room = { quiet: 1, held: new Map() }

/** The controls each of the player's is asked by. */
const ASKED: Partial<Record<keyof Params, readonly string[]>> = {
  angleX: ['headYaw'], angleY: ['headPitch'], angleZ: ['headRoll'], bodyX: ['torsoTurn'], bodyZ: ['bodyLean'], eyeBallX: ['gazeX'], eyeBallY: ['gazeY'],
  eyeLOpen: ['lidL'], eyeROpen: ['lidR'], browLY: ['browLift', 'browLiftL'], browRY: ['browLift', 'browLiftR'], mouthOpen: ['jaw'], vowel: ['jaw'],
}

/** `pose` with `acts` over it. */
export function withActs({ addGaze, PARAM_RANGES }: Player, pose: Pose, acts: readonly Acted[], { quiet, held }: Room, grounded: boolean): Pose {
  if (acts.length === 0) return pose
  const left = (...names: readonly string[]) => names.reduce((left, name) => left * (1 - (held.get(name) ?? 0)), 1)
  const params = { ...pose.params }
  const [gaze, move] = [{ x: 0, y: 0 }, { ...pose.move }]
  let [crouch, live, scale] = [pose.crouch, 0, 1]
  for (const { offsets, gaze: look, y, s, live: gives } of acts) {
    for (const [name, by] of Object.entries(offsets) as [keyof Params, number][]) {
      if (name === 'eyeBallX' || name === 'eyeBallY') continue
      params[name] += by * left(...ASKED[name] ?? []) * (name === 'mouthOpen' || name === 'vowel' ? quiet : 1)
    }
    gaze.x += look.x * left('gazeX')
    gaze.y += look.y * left('gazeY')
    const rises = y * left('bodyLift')
    move.y += grounded ? Math.max(0, rises) : rises
    crouch += grounded ? Math.min(0, rises) : 0
    scale *= 1 + (s - 1) * left('bodyPitch')
    live = Math.max(live, gives)
  }
  const { body: { yaw, follow, farthest } } = pose
  for (const [name, [least, most]] of Object.entries(PARAM_RANGES) as [keyof Params, [number, number]][]) if (name !== 'bodyX') params[name] = Math.max(least, Math.min(most, params[name]))
  // Her body goes along with what a move turns her head by as with all else, and no farther than it does.
  const along = params.angleX * yaw
  const turned = params.bodyX - (1 - follow) * (params.angleX - pose.params.angleX) * yaw + along
  params.bodyX = Math.max(-farthest, Math.min(farthest, turned)) - along
  // As far as the player lets her eyes go in them.
  addGaze(params, gaze.x, gaze.y)
  params.smile *= 1 - live
  return { ...pose, params, faces: Object.fromEntries(Object.entries(pose.faces).map(([face, share]) => [face, share * (1 - live)])), move: { ...move, s: move.s * scale }, crouch, scale }
}
