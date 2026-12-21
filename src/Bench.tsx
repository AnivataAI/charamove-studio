// The looking-over panel above the stage's bar: faces, mouths, poses, wind and a shake.

import type { Held } from './looking'
import { Button, Link, Segments } from './controls'
import { copy } from './copy'
import { AT_REST, FACES, isAtRest, MOUTHS, POSES, TOUR } from './looking'

export function Bench({ held, touring, onHold, onShake, onTour }: {
  held: Held
  /** Which of all is shown, while they are gone through (./useTour.ts). */
  touring: number | null
  onHold: (held: Held) => void
  onShake: () => void
  onTour: () => void
}) {
  const hold = (next: Partial<Held>) => onHold({ ...held, ...next })
  return (
    <div className="float bench" role="group" aria-label={copy.bench}>
      <div className="bench-row">
        <span>{copy.poseName}</span>
        <Segments name={copy.poseName} value={held.pose} choices={POSES.map(value => ({ value, name: copy.poses[value] }))} onPick={pose => hold({ pose, headYaw: 0 })} />
      </div>
      <div className="bench-row">
        <span>{copy.faceName}</span>
        <Segments name={copy.faceName} value={held.face} choices={FACES.map(value => ({ value, name: copy.faces[value] }))} onPick={face => hold({ face })} />
      </div>
      <div className="bench-row">
        <span>{copy.mouthName}</span>
        <Segments name={copy.mouthName} value={held.mouth} choices={MOUTHS.map(value => ({ value, name: value === 'rest' ? copy.mouthRest : value.toUpperCase() }))} onPick={mouth => hold({ mouth })} />
      </div>
      <div className="bench-row does-it">
        <Button onClick={onShake}>{copy.shake}</Button>
        <Button onClick={onTour}>{touring === null ? copy.tour : copy.tourStop(Math.min(touring + 1, TOUR.length), TOUR.length)}</Button>
        <label className="labelled">
          <input type="checkbox" className="check" checked={held.wind} onChange={event => hold({ wind: event.target.checked })} />
          <span>{copy.wind}</span>
        </label>
        {!isAtRest(held) && touring === null && <Link onClick={() => onHold(AT_REST)}>{copy.benchRest}</Link>}
      </div>
    </div>
  )
}
