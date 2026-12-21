// What a piece is called on the screen.

import type { PieceRow } from './edits'
import { copy } from './copy'

export function rowName(row: PieceRow): string {
  const name = row.label ?? copy.roles[row.role]
  return row.ordinal === undefined ? name : `${name} ${row.ordinal}`
}
