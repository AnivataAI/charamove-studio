// Everything that can be changed of one of her arms: which gesture it is held up in, and of that gesture
// how the arm is bent and its pictures. The gesture chosen here is the one she is looked at in.

import type { Change, PieceRow, Playback } from './edits'
import type { StudioHost } from './host'
import type { Gestures, Held } from './looking'
import type { Bend, Hand, Reaches } from './reach'
import type { Redraw } from './RedrawField'
import { Field, Link, Segments, Track } from './controls'
import { copy } from './copy'
import { GESTURES } from './looking'
import { rowName } from './names'
import { bendOf, handsOf, reachKey } from './reach'
import { withLayer } from './redraw'
import { RedrawField } from './RedrawField'

export function ArmEditor({ host, playback, atlasUrl, row, change, gestures, gesture, hand, boneless, reaches, redraw, onGesture, onBend, onPutBack, onJoints, onChange }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  row: PieceRow & { side: 'L' | 'R' }
  change: Change | undefined
  gestures: Gestures
  /** What this hand does now. */
  gesture: Held['gesture']
  /** The hand held up, when it can be moved; one drawn flat cannot. */
  hand: Hand | undefined
  /** No bones can be drawn of the arm as it hangs: the package does not say where its joints are, and they can be placed. */
  boneless: boolean
  reaches: Reaches | undefined
  redraw: Redraw
  onGesture: (gesture: Held['gesture']) => void
  onBend: (hand: Hand, bend: Partial<Bend>) => void
  onPutBack: (hand: Hand) => void
  onJoints: () => void
  onChange: (change: Change) => void
}) {
  const own = GESTURES.filter(each => each === 'rest' || gestures[row.side].includes(each))
  const layersOf = (gesture: string) => row.layers.filter((_, index) => row.arms![index].gesture === gesture)
  const changed = (gesture: string) => reaches?.[reachKey(gesture, row.side)] !== undefined || layersOf(gesture).some(layer => change?.redrawn?.[layer])
  /** Whether any gesture holds this arm up as a modelled one, that can be posed. */
  const modelled = own.some(gesture => handsOf(playback, { gesture, hand: row.side }).length > 0)
  const bend = hand && bendOf(hand, reaches?.[hand.key])
  return (
    <div className="editor panel-body" role="group" aria-label={rowName(row)}>
      <header><h2>{rowName(row)}</h2></header>
      {own.length > 1 && (
        <Field name={copy.gestureTitle} icon="hand">
          <Segments name={copy.gestureTitle} value={gesture} choices={own.map(value => ({ value, name: copy.gestures[value], changed: changed(value) ? copy.changed : undefined }))} onPick={onGesture} />
        </Field>
      )}
      <Field name={copy.bendName} icon="arm" aside={hand && reaches?.[hand.key] && <Link onClick={() => onPutBack(hand)}>{copy.reset}</Link>}>
        {hand && bend
          ? (
              <div className="springs">
                <span>{copy.elbowIn}</span>
                <Track name={copy.elbow} min={-100} max={100} middle value={bend.elbow} onChange={elbow => onBend(hand, { elbow })} />
                <span>{copy.elbowOut}</span>
                <span>{copy.handBack}</span>
                <Track name={copy.handForward} min={-100} max={100} middle value={bend.forward} onChange={forward => onBend(hand, { forward })} />
                <span>{copy.handFront}</span>
              </div>
            )
          : <p className="hint">{!modelled ? copy.armsFlat : gesture === 'rest' ? copy.armHangs : copy.armFlat}</p>}
        {boneless && gesture === 'rest' && <p className="hint">{copy.noBones} <Link onClick={onJoints}>{copy.placeJoints}</Link></p>}
      </Field>
      <RedrawField host={host} playback={playback} atlasUrl={atlasUrl} row={row} layers={own.length > 1 ? layersOf(gesture) : row.layers} redrawn={change?.redrawn} redraw={redraw} onBack={layers => onChange(layers.reduce<Change | undefined>((change, layer) => withLayer(change, layer, undefined), change)!)} />
    </div>
  )
}
