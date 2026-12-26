// What is otherwise between two versions (./differences.ts), said: of what, and what each has there.

import type { Aspect, Difference } from './differences'
import type { Draft, Motion, PieceRow, Step } from './edits'
import { copy } from './copy'
import { differencesBetween, pieceOf } from './differences'
import { named, rowOfLayer } from './edits'
import { layerWord, rowName } from './names'

export interface Value {
  text: string
  /** A colour to show with it. */
  colour?: string
}

/** What a target is called, by the rows and by what `drafts` add or split off; the last of them that names it. */
export type Namer = (target: string) => string

export function namerOf(rows: readonly PieceRow[], drafts: readonly Draft[]): Namer {
  const made = new Map(drafts.flatMap(({ added = [], assigned = [] }) => [...added, ...assigned].flatMap(({ target, label }) => (label ? [[target, label]] : []))))
  return target => {
    const row = rows.find(row => row.target === target)
    return row ? rowName(row) : made.get(target) ?? copy.mounts[target] ?? copy.roles[target as never] ?? target
  }
}

/** What a difference is of: the piece, the joint, the hand. */
export function nameOf(difference: Difference, rows: readonly PieceRow[], called: Namer): string {
  const { aspect, target, a, b } = difference
  const step = (a[0] ?? b[0]) as Step
  if (step.op === 'hold' || step.op === 'arm') return `${copy.gestures[target] ?? target} · ${copy.hands[step.side]}`
  if (step.op === 'joint' || step.op === 'anchor') return copy.jointName(target)
  if (step.op === 'turn') return copy.turnName(target)
  const piece = pieceOf(difference, rows)
  if (aspect !== 'replace') return called(piece)
  const row = rowOfLayer(rows, target)
  // One layer of several is said too.
  return row && row.layers.length > 1 ? `${rowName(row)} · ${layerWord(row, row.layers.indexOf(target))}` : called(piece)
}

/** Which side of it is otherwise. */
export function aspectOf({ aspect, a, b }: Difference): string {
  const step = (a[0] ?? b[0]) as Step
  if (step.op === 'turn') return `${copy.aspects.turn} · ${copy.boundWays[step.way]}`
  if (step.op === 'arm') return `${copy.aspects.arm} · ${copy.boundNames[step.joint]}`
  return copy.aspects[aspect] ?? aspect
}

const whole = (value: number) => String(Math.round(value))
const signed = (value: number) => (value > 0 ? `+${whole(value)}` : whole(value))
const share = (value: number) => `${signed(value * 100)}%`
const listed = (words: readonly (string | false | 0 | undefined)[]) => words.filter(Boolean).join(copy.comma)

function motionSaid(motion: Motion | null | undefined): string {
  if (!motion) return copy.motionNone
  const kind = copy.motionKinds[motion.motion]
  return motion.motion === 'rigid' ? kind : listed([kind, `${copy.stiffness} ${whole(motion.stiffness * 100)}`, `${copy.weight} ${whole(motion.weight * 100)}`])
}

const placeSaid = (step: { above?: string, below?: string }, called: Namer) => (
  step.above !== undefined ? copy.above(called(step.above)) : step.below !== undefined ? copy.below(called(step.below)) : copy.valueDefault
)

function valueOf(aspect: Aspect, steps: readonly Step[], called: Namer): Value {
  const [step] = steps
  if (!step) {
    return { text: aspect === 'remove' ? copy.valueKept : aspect === 'add' || aspect === 'assign' ? copy.valueNone : copy.valueDefault }
  }
  switch (step.op) {
    case 'remove': return { text: copy.valueRemoved }
    case 'assign': return { text: aspect === 'rename' && step.label !== undefined ? step.label : copy.valueSplit }
    case 'replace': return { text: copy.valueRedrawn }
    case 'rename': return { text: step.label }
    case 'recolor': {
      const { hue, saturation, lightness, tint } = step
      return {
        text: listed([
          hue !== 0 && `${copy.hue} ${signed(hue)}`,
          saturation !== 0 && `${copy.saturation} ${signed(saturation)}`,
          lightness !== 0 && `${copy.lightness} ${signed(lightness)}`,
          tint && `${copy.tint} ${copy.tints[tint.color] ?? tint.color} ${whole(tint.strength)}%`,
        ]) || copy.valueDefault,
        colour: tint?.color,
      }
    }
    case 'order': return { text: placeSaid(step, called) }
    case 'motion': return { text: motionSaid(step.motion) }
    case 'add':
      switch (aspect) {
        case 'rename': return { text: step.label }
        case 'position': return { text: `${whole(step.x)}, ${whole(step.y)}` }
        case 'mount': return { text: called(step.mount) }
        case 'order': return { text: placeSaid(step, called) }
        case 'motion': return { text: motionSaid(step.motion) }
        default: return { text: copy.valueThere }
      }
    case 'joint': return { text: `${whole(step.x)}, ${whole(step.y)}` }
    case 'anchor': return { text: step.x === undefined ? whole(step.y) : `${whole(step.x)}, ${whole(step.y)}` }
    // Where the shoulder is while the arm hangs, and the rest while it is up.
    case 'arm': return { text: `${whole(step.x)}, ${whole(step.y)}` }
    case 'hold': return {
      text: listed([
        step.out !== 0 && `${copy.turnAcross} ${share(step.out)}`,
        step.up !== 0 && `${copy.turnAlong} ${share(step.up)}`,
        step.forward && `${copy.handForward} ${share(step.forward)}`,
        step.swivel && `${copy.elbow} ${signed(step.swivel * 180 / Math.PI)}°`,
      ]) || copy.valueDefault,
    }
    case 'chain': return { text: step.chains ? copy.boneCount(step.chains.length, step.chains.reduce((sum, chain) => sum + chain.length - 1, 0)) : copy.valueNone }
    case 'strands': return { text: copy.strandCount(step.strands.length) }
    case 'turn': return {
      text: listed([
        step.x !== 0 && `${copy.turnAcross} ${signed(step.x)}`,
        step.y !== 0 && `${copy.turnAlong} ${signed(step.y)}`,
        step.wide !== 1 && `${copy.turnWide} ${whole(step.wide * 100)}%`,
        step.high !== 1 && `${copy.turnHigh} ${whole(step.high * 100)}%`,
      ]) || copy.valueDefault,
    }
    default: return { text: copy.valueThere }
  }
}

/** What each version has there. Two that would be said alike are not: what is otherwise is finer than the words. */
export function valuesOf({ aspect, a, b }: Difference, called: Namer): [Value, Value] {
  const [was, now] = [valueOf(aspect, a, called), valueOf(aspect, b, called)]
  if (was.text !== now.text) return [was, now]
  return [was, { ...now, text: now.text === copy.valueThere ? copy.valueChanged : copy.valueOther(now.text) }]
}

/** What was changed from draft `a` to `b`, in few words: each piece, as `b` calls it, and what of it. */
export function summaryOf(a: Draft, b: Draft, pieces: readonly PieceRow[]): string {
  const rows = named(pieces, b.changes)
  const differences = differencesBetween(a, b, rows)
  const called = namerOf(rows, [a, b])
  const of = new Map<string, Set<string>>()
  for (const difference of differences) {
    const name = nameOf(difference, rows, called)
    of.set(name, (of.get(name) ?? new Set()).add(copy.aspects[difference.aspect] ?? difference.aspect))
  }
  return [...of].map(([name, aspects]) => copy.setTo(name, [...aspects].join(copy.comma))).join(copy.semicolon)
}

