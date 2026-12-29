// What a piece is called on the screen.

import type { PieceRow } from './edits'
import type { Head, Held } from './looking'
import type { Via } from './shifts'
import { kindName } from './animate/copy'
import { copy } from './copy'
import { isTurned, posesOf } from './looking'

export function rowName(row: PieceRow): string {
  if (row.role === 'handwear') return copy.armName(row.side!)
  if (row.role === 'front-hair' || row.role === 'back-hair') return copy.hair[row.role]
  const name = row.label ?? (row.made ? copy.rolesMade[row.role] : undefined) ?? copy.roles[row.role]
  return row.ordinal === undefined ? name : `${name} ${row.ordinal}`
}

/** What a layer of `row` is among its others, by its place there. */
export function layerWord(row: PieceRow, index: number): string {
  const arm = row.arms?.[index]
  return arm ? `${copy.gestures[arm.gesture] ?? arm.gesture}${arm.hand ? copy.handAlone : ''}` : copy.layerOf(index + 1)
}

/** How her head is held, said; null when it is straight. */
export function headSaid(head: Head): string | null {
  return isTurned(head) ? posesOf(head).map(pose => copy.poses[pose]).join(copy.comma) || copy.slightly : null
}

/** What her hands do, said; null when they hang. */
export function handsSaid({ gesture, hand }: Held): string | null {
  return gesture === 'rest' ? null : `${copy.gestures[gesture]}${copy.comma}${copy.hands[hand]}`
}

/** What face she makes and the sign beside it, said; null for none. */
export const faceSaid = ({ face, sign }: Held): string | null => [face === 'rest' ? null : copy.faces[face], sign && copy.faces[sign]].filter(Boolean).join(copy.comma) || null

/** What she passes through on the way to another face, said. */
export const viaSaid = (via: Via | 'none'): string => (via === 'none' ? copy.viaNone : via === 'plain' ? copy.faces.rest : copy.faces[via])

/** What of her is not as she stands, said: "Tilt left, Smile". */
export function heldSaid(held: Held): string {
  const { mouth, wind, light } = held
  return [
    headSaid(held),
    handsSaid(held),
    faceSaid(held),
    mouth !== 'rest' ? `${copy.mouthName} ${kindName(mouth)}` : null,
    held.fine ? copy.fineName : null,
    wind ? copy.wind : null,
    light !== 'off' ? copy.lit(copy.lights[light]) : null,
  ].filter(Boolean).join(copy.comma)
}
