// How a piece moves on its own: the choice in a piece's editor.

import type { Motion, MotionKind, PieceRow } from './edits'
import type { Choice } from './controls'
import { Field, Link, Segments, Select, Track } from './controls'
import { copy } from './copy'
import { MOTION_KINDS, motionFor } from './edits'

type Pick = MotionKind | 'none'

const CHOICES: readonly Choice<Pick>[] = [
  { value: 'none', name: copy.motionNone },
  ...MOTION_KINDS.map(kind => ({ value: kind, name: copy.motionKinds[kind] })),
]

/** How springy and how heavy it is, and a word on where it hangs from (the point on the figure). */
export function Springs({ motion, onChange }: { motion: Motion, onChange: (motion: Motion, key: string) => void }) {
  return (
    <>
      <div className="springs">
        <span>{copy.soft}</span>
        <Track name={copy.stiffness} min={0} max={100} value={Math.round(motion.stiffness * 100)} onChange={value => onChange({ ...motion, stiffness: value / 100 }, 'stiffness')} />
        <span>{copy.stiff}</span>
        <span>{copy.light}</span>
        <Track name={copy.weight} min={0} max={100} value={Math.round(motion.weight * 100)} onChange={value => onChange({ ...motion, weight: value / 100 }, 'weight')} />
        <span>{copy.heavy}</span>
      </div>
      <p className="hint">{copy.anchorHint}</p>
    </>
  )
}

/** For a piece the package has: `motion` absent is as the package has it, null is none of its own. */
export function MotionField({ row, motion, onChange }: { row: PieceRow, motion: Motion | null | undefined, onChange: (motion: Motion | null | undefined, key?: string) => void }) {
  const now = motion === undefined ? row.motion ?? null : motion
  const reset = motion !== undefined && <Link onClick={() => onChange(undefined)}>{copy.reset}</Link>
  if (row.mixedParts) {
    return (
      <Field name={copy.motion} aside={reset}>
        <Segments
          name={copy.motion}
          value={motion === undefined ? 'keep' : 'none'}
          choices={[{ value: 'keep', name: copy.motionKeep }, { value: 'none', name: copy.motionNone }]}
          onPick={value => onChange(value === 'keep' ? undefined : null)}
        />
        <p className="hint">{copy.mixedParts}</p>
      </Field>
    )
  }
  const pick = (value: Pick) => {
    // Picked as the package has it: no change.
    if (value === (row.motion?.motion ?? 'none')) return motion === undefined ? undefined : onChange(undefined)
    onChange(value === 'none' ? null : motionFor(row, value, motion ?? undefined))
  }
  return (
    <Field name={copy.motion} aside={reset}>
      <Segments name={copy.motion} value={now?.motion ?? 'none'} choices={CHOICES} onPick={pick} />
      {now && now.motion !== 'rigid' && <Springs motion={now} onChange={onChange} />}
    </Field>
  )
}

/** For a piece added: it has a motion or none (its springs are set below, across the panel). */
export function AddedMotion({ row, motion, onChange }: { row: PieceRow, motion: Motion | null, onChange: (motion: Motion | null) => void }) {
  return (
    <Field name={copy.motion}>
      <Select name={copy.motion} value={motion?.motion ?? 'none'} onChange={value => onChange(value === 'none' ? null : motionFor(row, value as MotionKind, motion ?? undefined))}>
        {CHOICES.map(choice => <option key={choice.value} value={choice.value}>{choice.name}</option>)}
      </Select>
    </Field>
  )
}
