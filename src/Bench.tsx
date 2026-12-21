// The looking-over panel above the stage's bar: faces, mouths, poses, wind and a shake.

import type { Held } from './looking'
import { useEffect, useState } from 'react'
import { AT_REST, FACES, isAtRest, MOUTHS, POSES, TOUR } from './looking'
import { Button, Link, Segments } from './controls'
import { copy } from './copy'

/** How long (ms) each is held when all are gone through. */
const EACH = 1100

export function Bench({ held, onHold, onShake }: { held: Held, onHold: (held: Held) => void, onShake: () => void }) {
  /** Which of all is shown, while they are gone through. */
  const [step, setStep] = useState<number | null>(null)
  useEffect(() => {
    if (step === null) return
    if (step >= TOUR.length) {
      setStep(null)
      onHold(AT_REST)
      onShake()
      return
    }
    onHold({ ...TOUR[step], wind: held.wind })
    const wait = setTimeout(() => setStep(step + 1), EACH)
    return () => clearTimeout(wait)
    // Only the step moves it on: what is held is what it sets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])
  const hold = (next: Partial<Held>) => {
    setStep(null)
    onHold({ ...held, ...next })
  }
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
        <Button onClick={() => { setStep(null); onShake() }}>{copy.shake}</Button>
        <Button onClick={() => setStep(step === null ? 0 : null)}>{step === null ? copy.tour : copy.tourStop(step + 1, TOUR.length)}</Button>
        <label className="labelled">
          <input type="checkbox" className="check" checked={held.wind} onChange={event => onHold({ ...held, wind: event.target.checked })} />
          <span>{copy.wind}</span>
        </label>
        {!isAtRest(held) && step === null && <Link onClick={() => hold(AT_REST)}>{copy.benchRest}</Link>}
      </div>
    </div>
  )
}
