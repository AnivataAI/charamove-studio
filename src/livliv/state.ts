// All that LivLiv's player carries from one step to the next, taken and put back: so a film is gone to at any time
// from a little before it, and she is then to the pixel as she would be had it been played from its beginning. The
// player has no such thing of its own, and these are names within it: package.json holds it to one version, and
// state.test.ts tells when they are no longer all there is.

import type { Puppet } from '@livliv-dev/player/runtime'

type Bag = Record<string, unknown>
interface Twitches { next: number, random: Chances, pending: { t: number, deg: number, R: unknown }[] }
interface Soft { runs: Bag[], turns: unknown[], twitches: Twitches }
type Inside = Bag & { chainRuns: Bag[], soft: Soft | null, pv: { roll: number }, lashSpring: Bag }
const within = (puppet: Puppet) => puppet as unknown as Inside

const FLAT = ['time', 'smileShown', 'smileEyes', 'smileEyesOn', 'smileEyesDrawn', 'smileEyesW', 'reactSmile', 'mouthFrame', 'mouthHeld', 'mouthAmp', 'mouthShape', 'talkLeft', 'crouch', 'dip']
const DEEP = ['mouthW', 'chains', 'lastHead', 'drive', 'sway', 'body', 'bust', 'fbm', 'hairField', 'jelly']
/** Of a strand or a tail that swings, and of a soft part. */
const CHAIN = ['p', 'q', 'disp', 'beta', 'W', 'V', 'acc', 'rho', 'started', 'moving', 'phase']
const SOFT = ['theta', 'omega', 'p', 'v', 'a', 'started', 'pulses', 'x', 'u', 'shown', 'mouth', 'press', 'pv', 'pressAt', 'dentNorm']
/** Its names that must be there; those of `SOFT` differ by the kind of part. */
export const NEEDED = { puppet: [...FLAT, ...DEEP, 'lashSpring', 'chainRuns', 'soft', 'pv'], chain: CHAIN }

/** A generator of even numbers from 0 to 1, that can be put back to where it was. */
export interface Chances { (): number, state: number }
export function chancesFrom(state: number): Chances {
  const next = Object.assign(() => {
    next.state = (next.state + 0x6D2B79F5) >>> 0
    let t = next.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }, { state: state >>> 0 })
  return next
}

export interface Stood { flat: Bag, lash: Bag, chains: Bag[], soft: { runs: Bag[], next: number, chances: number, pending: { t: number, deg: number, turn: number }[] } | null }

const pick = (from: Bag, names: readonly string[]): Bag => Object.fromEntries(names.flatMap(name => (name in from ? [[name, structuredClone(from[name])]] : [])))
function put(to: Bag, from: Bag): void {
  for (const [name, value] of Object.entries(from)) {
    // An array of numbers is filled anew: others hold on to it.
    if (ArrayBuffer.isView(value) && ArrayBuffer.isView(to[name])) (to[name] as Float32Array).set(value as Float32Array)
    else to[name] = structuredClone(value)
  }
}

/** Has what is left to chance in her come from a seed: once, after she is loaded. */
export function seeded(puppet: Puppet, seed: number): void {
  const { soft } = within(puppet)
  if (soft?.twitches) soft.twitches.random = chancesFrom(seed)
}

export function taken(puppet: Puppet): Stood {
  const inside = within(puppet)
  const { soft } = inside
  return {
    flat: pick(inside, [...FLAT, ...DEEP]),
    lash: structuredClone({ ...inside.lashSpring }),
    chains: inside.chainRuns.map(run => pick(run, CHAIN)),
    soft: soft && {
      runs: soft.runs.map(run => pick(run, SOFT)),
      next: soft.twitches.next,
      chances: soft.twitches.random.state,
      pending: soft.twitches.pending.map(({ t, deg, R }) => ({ t, deg, turn: soft.turns.indexOf(R) })),
    },
  }
}

export function putBack(puppet: Puppet, stood: Stood): void {
  const inside = within(puppet)
  const { soft } = inside
  put(inside, stood.flat)
  Object.assign(inside.lashSpring, structuredClone(stood.lash))
  for (const [index, run] of inside.chainRuns.entries()) put(run, stood.chains[index])
  if (soft && stood.soft) {
    for (const [index, run] of soft.runs.entries()) put(run, stood.soft.runs[index])
    soft.twitches.next = stood.soft.next
    soft.twitches.random.state = stood.soft.chances
    soft.twitches.pending = stood.soft.pending.map(({ t, deg, turn }) => ({ t, deg, R: soft.turns[turn] }))
  }
  // What it worked out for the last pose it was in is not of this one.
  inside.pv.roll = Number.NaN
}
