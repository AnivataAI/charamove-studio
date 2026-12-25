// How a piece moves on its own: the choice in a piece's editor.

import type { ReactNode } from 'react'
import type { Motion, MotionKind, PieceRow } from './edits'
import type { Choice } from './controls'
import { Field, Link, Segments, Track } from './controls'
import { copy } from './copy'
import { MOTION_KINDS, motionFor } from './edits'

type Pick = MotionKind | 'none'

const choices = (): readonly Choice<Pick>[] => [
  { value: 'none', name: copy.motionNone },
  ...MOTION_KINDS.map(kind => ({ value: kind, name: copy.motionKinds[kind] })),
]

/** Which motion, and how springy and how heavy it is; where it hangs from is the point on the figure. */
function Motions({ row, motion, aside, onPick, onChange }: { row: PieceRow, motion: Motion | null, aside?: ReactNode, onPick?: (value: Pick) => boolean, onChange: (motion: Motion | null, key?: string) => void }) {
  return (
    <Field name={copy.motion} icon="motion" aside={aside}>
      <Segments name={copy.motion} value={motion?.motion ?? 'none'} choices={choices()} onPick={value => { if (!onPick?.(value)) onChange(value === 'none' ? null : motionFor(row, value, motion ?? undefined)) }} />
      {motion && motion.motion !== 'rigid' && (
        <div className="springs">
          <span>{copy.soft}</span>
          <Track name={copy.stiffness} min={0} max={100} value={Math.round(motion.stiffness * 100)} onChange={value => onChange({ ...motion, stiffness: value / 100 }, 'stiffness')} />
          <span>{copy.stiff}</span>
          <span>{copy.light}</span>
          <Track name={copy.weight} min={0} max={100} value={Math.round(motion.weight * 100)} onChange={value => onChange({ ...motion, weight: value / 100 }, 'weight')} />
          <span>{copy.heavy}</span>
        </div>
      )}
    </Field>
  )
}

/** For a piece the package has: `motion` absent is as the package has it, null is none of its own. */
export function MotionField({ row, motion, onChange }: { row: PieceRow, motion: Motion | null | undefined, onChange: (motion: Motion | null | undefined, key?: string) => void }) {
  const reset = motion !== undefined && <Link onClick={() => onChange(undefined)}>{copy.reset}</Link>
  if (row.mixedParts) {
    return (
      <Field name={copy.motion} icon="motion" aside={reset}>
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
  return (
    <Motions
      row={row}
      motion={motion === undefined ? row.motion ?? null : motion}
      aside={reset}
      onPick={value => {
        // Picked as the package has it: no change.
        if (value !== (row.motion?.motion ?? 'none')) return false
        if (motion !== undefined) onChange(undefined)
        return true
      }}
      onChange={onChange}
    />
  )
}

/** For a piece added: it has a motion or none. */
export function AddedMotion({ row, motion, onChange }: { row: PieceRow, motion: Motion | null, onChange: (motion: Motion | null, key?: string) => void }) {
  return <Motions row={row} motion={motion} onChange={(motion, key) => onChange(motion, key ?? 'motion')} />
}
