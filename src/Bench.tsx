// The looking-over panel above the stage's bar: poses, gestures, faces, mouths, light, wind and a shake.

import type { Gestures, Held } from './looking'
import type { Bend, Hand } from './reach'
import { Button, Link, Segments, Track } from './controls'
import { copy } from './copy'
import { AT_REST, canGesture, FACES, GESTURES, handFor, HANDS, isAtRest, LIGHTS, MOUTHS, POSES } from './looking'

export function Bench({ held, gestures, stops, touring, arms, onHold, onShake, onTour, onBend, onPutBack }: {
  held: Held
  /** What her hands were drawn doing. */
  gestures: Gestures
  /** How many there are to go through. */
  stops: number
  /** Which of all is shown, while they are gone through (./useTour.ts). */
  touring: number | null
  /** The arms held up that can be bent, and how each is. */
  arms: readonly (Hand & { bend: Bend })[]
  onHold: (held: Held) => void
  onShake: () => void
  onTour: () => void
  onBend: (hand: Hand, bend: Partial<Bend>) => void
  /** Puts the hands held up back where they were drawn; none when they are there. */
  onPutBack?: () => void
}) {
  const hold = (next: Partial<Held>) => onHold({ ...held, ...next })
  const made = GESTURES.filter(gesture => handFor(gestures, gesture, 'both'))
  return (
    <div className="float bench" role="group" aria-label={copy.bench}>
      <div className="bench-row">
        <span>{copy.poseName}</span>
        <Segments name={copy.poseName} value={held.pose} choices={POSES.map(value => ({ value, name: copy.poses[value] }))} onPick={pose => hold({ pose, headYaw: 0 })} />
      </div>
      <div className="bench-row">
        <span>{copy.gestureName}</span>
        {made.length > 1
          ? (
              <div className="bench-hands">
                {/* One the chosen hand was not drawn with is made with the hand that was. */}
                <Segments name={copy.gestureName} value={held.gesture} choices={made.map(value => ({ value, name: copy.gestures[value] }))} onPick={gesture => hold({ gesture, hand: handFor(gestures, gesture, held.hand) ?? held.hand })} />
                <Segments name={copy.handName} value={held.hand} choices={HANDS.map(value => ({ value, name: copy.hands[value], disabled: held.gesture === 'rest' || !canGesture(gestures, held.gesture, value) }))} onPick={hand => hold({ hand })} />
              </div>
            )
          : <span className="bench-none">{copy.gesturesNone}</span>}
      </div>
      {arms.map(arm => (
        <div key={arm.key} className="bench-row">
          <span>{arms.length > 1 ? copy.hands[arm.side] : copy.bendName}</span>
          <div className="bench-arm">
            <div>
              <span>{copy.elbowIn}</span>
              <Track name={copy.elbow(copy.hands[arm.side])} min={-100} max={100} middle value={arm.bend.elbow} onChange={elbow => onBend(arm, { elbow })} />
              <span>{copy.elbowOut}</span>
            </div>
            <div>
              <span>{copy.handBack}</span>
              <Track name={copy.handForward(copy.hands[arm.side])} min={-100} max={100} middle value={arm.bend.forward} onChange={forward => onBend(arm, { forward })} />
              <span>{copy.handFront}</span>
            </div>
          </div>
        </div>
      ))}
      <div className="bench-row">
        <span>{copy.faceName}</span>
        <Segments name={copy.faceName} value={held.face} choices={FACES.map(value => ({ value, name: copy.faces[value] }))} onPick={face => hold({ face })} />
      </div>
      <div className="bench-row">
        <span>{copy.mouthName}</span>
        <Segments name={copy.mouthName} value={held.mouth} choices={MOUTHS.map(value => ({ value, name: value === 'rest' ? copy.mouthRest : value.toUpperCase() }))} onPick={mouth => hold({ mouth })} />
      </div>
      <div className="bench-row">
        <span>{copy.lightName}</span>
        <Segments name={copy.lightName} value={held.light} choices={LIGHTS.map(value => ({ value, name: copy.lights[value] }))} onPick={light => hold({ light })} />
      </div>
      <div className="bench-row does-it">
        <Button onClick={onShake}>{copy.shake}</Button>
        <Button onClick={onTour}>{touring === null ? copy.tour : copy.tourStop(Math.min(touring + 1, stops), stops)}</Button>
        <label className="labelled">
          <input type="checkbox" className="check" checked={held.wind} onChange={event => hold({ wind: event.target.checked })} />
          <span>{copy.wind}</span>
        </label>
        {onPutBack && <Link onClick={onPutBack}>{copy.reachBack}</Link>}
        {!isAtRest(held) && touring === null && <Link onClick={() => onHold(AT_REST)}>{copy.benchRest}</Link>}
      </div>
    </div>
  )
}
