// What a piece is called on the screen.

import type { PieceRow } from './edits'
import { copy } from './copy'

export function rowName(row: PieceRow): string {
  if (row.role === 'handwear') return copy.armName(row.side!)
  const name = row.label ?? copy.roles[row.role]
  return row.ordinal === undefined ? name : `${name} ${row.ordinal}`
}

/** What a layer of `row` is among its others, by its place there. */
export function layerWord(row: PieceRow, index: number): string {
  const arm = row.arms?.[index]
  return arm ? `${copy.gestures[arm.gesture] ?? arm.gesture}${arm.hand ? copy.handAlone : ''}` : copy.layerOf(index + 1)
}
