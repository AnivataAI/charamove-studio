// What else she was bound by when she was made, beside the figure: the points on her face, how the parts of her head
// turn, and the bones of her raised arms.

import type { Anime25DArmSide } from '@myriad-you/figure-player'
import type { Turned, Way } from './turnBind'
import { Link, Segments, Select, Slider } from './controls'
import { copy } from './copy'
import { BonesEditor } from './Joints'

/** What her face is held at, to see what a point does. */
export const FACE_LOOKS = ['rest', 'half', 'open'] as const
export type FaceLook = (typeof FACE_LOOKS)[number]

export function FaceBones({ look, held, moved, changed, onLook, onRestore, onRestoreAll }: {
  look: FaceLook
  held: string | null
  /** Whether the one held is put elsewhere, and whether any is. */
  moved: boolean
  changed: boolean
  onLook: (look: FaceLook) => void
  onRestore: () => void
  onRestoreAll: () => void
}) {
  return (
    <BonesEditor name={copy.boundFace} aside={changed && <Link onClick={onRestoreAll}>{copy.boundRestore}</Link>} says={copy.boundFaceHow}>
      <Segments name={copy.boundLook} value={look} choices={FACE_LOOKS.map(value => ({ value, name: copy.boundLooks[value] }))} onPick={onLook} />
      {held
        ? <div className="bone-held"><b>{copy.jointName(held)}</b>{moved && <Link onClick={onRestore}>{copy.jointRestore}</Link>}</div>
        : <p className="hint">{copy.boneTake}</p>}
    </BonesEditor>
  )
}

export function TurnBones({ way, family, families, by, most, ways, changedWays, onWay, onFamily, onChange, onRestore }: {
  way: Way
  family: string
  /** The parts that have a key this way. */
  families: readonly { family: string, changed: boolean }[]
  by: Turned
  /** How far a part may be moved, canvas pixels. */
  most: number
  /** The ways some part of her head has a key. */
  ways: readonly Way[]
  changedWays: ReadonlySet<Way>
  onWay: (way: Way) => void
  onFamily: (family: string) => void
  onChange: (by: Partial<Turned>, key: string) => void
  /** Puts this part back this way; none while it is as it was. */
  onRestore: (() => void) | undefined
}) {
  const share = (value: number) => Math.round((value - 1) * 100)
  return (
    <BonesEditor name={copy.boundTurn} says={copy.boundTurnHow}>
      <Segments name={copy.boundTurn} value={way} choices={ways.map(value => ({ value, name: copy.boundWays[value], changed: changedWays.has(value) ? copy.changed : undefined }))} onPick={onWay} />
      <Select name={copy.boundPart} value={family} onChange={onFamily}>
        {families.map(({ family, changed }) => <option key={family} value={family}>{changed ? `${copy.turnName(family)} ●` : copy.turnName(family)}</option>)}
      </Select>
      <div className="field">
        <div className="title"><b>{copy.turnName(family)}</b>{onRestore && <Link onClick={onRestore}>{copy.boundRestore}</Link>}</div>
        <Slider name={copy.turnAcross} value={Math.round(by.x)} min={-most} max={most} middle onChange={x => onChange({ x }, 'x')} />
        <Slider name={copy.turnAlong} value={Math.round(by.y)} min={-most} max={most} middle onChange={y => onChange({ y }, 'y')} />
        <Slider name={copy.turnWide} value={share(by.wide)} min={-50} max={50} middle onChange={wide => onChange({ wide: 1 + wide / 100 }, 'wide')} />
        <Slider name={copy.turnHigh} value={share(by.high)} min={-50} max={50} middle onChange={high => onChange({ high: 1 + high / 100 }, 'high')} />
      </div>
    </BonesEditor>
  )
}

export function ArmBound({ side, gesture, arms, held, moved, onPick, onRestore }: {
  side: Anime25DArmSide
  gesture: string
  /** The gestures that can be put right, each with its side. */
  arms: readonly { side: Anime25DArmSide, gesture: string, changed: boolean }[]
  held: string | null
  /** Whether this arm is changed. */
  moved: boolean
  onPick: (side: Anime25DArmSide, gesture: string) => void
  onRestore: () => void
}) {
  const own = arms.filter(arm => arm.side === side)
  const sides = (['L', 'R'] as const).filter(side => arms.some(arm => arm.side === side))
  return (
    <BonesEditor name={copy.boundArms} aside={moved && <Link onClick={onRestore}>{copy.boundRestore}</Link>} says={copy.boundArmsHow}>
      {sides.length > 1 && <Segments name={copy.handName} value={side} choices={sides.map(value => ({ value, name: copy.hands[value] }))} onPick={side => onPick(side, arms.some(arm => arm.side === side && arm.gesture === gesture) ? gesture : arms.find(arm => arm.side === side)!.gesture)} />}
      <Segments name={copy.gestureName} value={gesture} choices={own.map(({ gesture, changed }) => ({ value: gesture, name: copy.gestures[gesture] ?? gesture, changed: changed ? copy.changed : undefined }))} onPick={gesture => onPick(side, gesture)} />
      {held ? <div className="bone-held"><b>{copy.jointName(held)}</b></div> : <p className="hint">{copy.boneTake}</p>}
    </BonesEditor>
  )
}
