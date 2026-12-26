// Asks before a figure is removed from this computer: it is not brought back.

import type { Figure } from './host'
import { Button } from './controls'
import { copy } from './copy'
import { Sheet } from './Sheet'

export function RemoveSheet({ who, figure, dirty, onRemove, onClose }: {
  /** The AI that asks for it. */
  who?: string
  figure: Figure
  /** Something of it is not saved. */
  dirty: boolean
  onRemove: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={copy.removeTitle(figure.name)} onClose={onClose}>
      <div className="removing">
        {who && <p className="hint">{copy.askedBy(who)}</p>}
        <p>{copy.removeHow(figure.versions.length, dirty)}</p>
        <p className="hint">{copy.removeFilms}</p>
      </div>
      <div className="actions">
        <Button onClick={onClose}>{copy.cancel}</Button>
        <span className="bad"><Button onClick={onRemove}>{copy.removeGo}</Button></span>
      </div>
    </Sheet>
  )
}
