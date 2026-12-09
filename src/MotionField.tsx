// How a piece moves on its own: the choice in a piece's editor, and its line in the list.

import type { Draft, MotionKind, PieceRow } from './edits'
import { copy } from './copy'
import { MOTION_KINDS, motionFor, stiffer } from './edits'

/** How a piece moves, for its line in the list. */
export function movesAs(row: PieceRow, motion: Draft['changes'][string]['motion']): string {
  const now = motion === undefined ? row.motion ?? null : motion
  return now === null ? '' : copy.motionKinds[now.motion]
}

export function MotionField({ row, motion, onChange }: {
  row: PieceRow
  motion: Draft['changes'][string]['motion']
  onChange: (motion: Draft['changes'][string]['motion']) => void
}) {
  const now = copy.motionNow(row.motion ? copy.motionKinds[row.motion.motion] : copy.motionNone)
  const value = motion === undefined ? 'keep' : motion === null ? 'none' : motion.motion
  const kinds = row.mixedParts ? [] : MOTION_KINDS
  return (
    <fieldset>
      <legend>{copy.motion}</legend>
      <select
        value={value}
        onChange={event => {
          const picked = event.target.value
          onChange(picked === 'keep' ? undefined : picked === 'none' ? null : motionFor(row, picked as MotionKind, motion ?? undefined))
        }}
      >
        <option value="keep">{`${copy.motionKeep}（${now}）`}</option>
        <option value="none">{copy.motionNone}</option>
        {kinds.map(kind => <option key={kind} value={kind}>{copy.motionKinds[kind]}</option>)}
      </select>
      {row.mixedParts && <p className="hint">{copy.mixedParts}</p>}
      {motion && motion.motion !== 'rigid' && (
        <div className="springs">
          <button type="button" onClick={() => onChange(stiffer(motion, -1))} disabled={motion.stiffness <= 0}>{copy.softer}</button>
          <button type="button" onClick={() => onChange(stiffer(motion, 1))} disabled={motion.stiffness >= 1}>{copy.stiffer}</button>
          <meter min={0} max={1} value={motion.stiffness} />
        </div>
      )}
      {motion !== undefined && <p className="hint">{copy.motionLater}</p>}
    </fieldset>
  )
}
