// Asks the user what an AI has asked for and only they decide.

import { Button } from './controls'
import { copy } from './copy'
import { Sheet } from './Sheet'

export function AskSheet({ who, title, how, go, onGo, onClose }: {
  /** The AI that asks. */
  who: string
  title: string
  how: string
  go: string
  onGo: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="removing">
        <p className="hint">{copy.askedBy(who)}</p>
        <p>{how}</p>
      </div>
      <div className="actions">
        <Button onClick={onClose}>{copy.cancel}</Button>
        <Button main onClick={onGo}>{go}</Button>
      </div>
    </Sheet>
  )
}
