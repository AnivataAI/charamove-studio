// The bones of an arm held up, drawn over it as it moves: its hand and its elbow are dragged to pose it (./reach.ts).
// Only the two points take the pointer: a press anywhere else still picks a piece on the figure.

import type { PointerEvent, RefObject } from 'react'
import type { Hand, Posing, Reach } from './reach'
import type { Point } from './skeleton'
import { useContext, useEffect, useRef, useState } from 'react'
import { Zoom } from './zoom'
import { copy } from './copy'
import { draggedBy, palmOf } from './reach'
import type { Seeing } from './follow'
import { pointNow } from './follow'
import { useFollowed } from './Marker'
import { hangingBones } from './skeleton'

/** The points of a hand (docs/format.md §5.3.6) each finger's bones go through, from its root. */
const FINGERS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [0, 9, 10, 11, 12], [0, 13, 14, 15, 16], [0, 17, 18, 19, 20]]

/** How far (CSS pixels) a point must be dragged before it moves. */
const DRAG_START = 3

type Grip = 'hand' | 'elbow'

export function ArmBones({ size, arms, hand, reach, holds, faint, onTake, onDrag, onMove }: {
  /** The package canvas's size. */
  size: { width: number, height: number }
  /** The arms of the figure on the stage. */
  arms: RefObject<Posing | null>
  hand: Hand
  /** How the draft has it moved. */
  reach: Reach | undefined
  /** Where the package on the stage itself holds it. */
  holds: Reach | undefined
  /** The other hand is the one being changed. */
  faint: boolean
  /** Told that it is taken hold of. */
  onTake: () => void
  /** Told how it is dragged, before it is let go; null once it is. */
  onDrag: (reach: Partial<Reach> | null) => void
  onMove: (reach: Partial<Reach>) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ client: Point, from: Point, to: Partial<Reach> | null } | null>(null)
  const dragTold = useRef(onDrag)
  dragTold.current = onDrag
  const [held, setHeld] = useState<Grip | null>(null)
  const radius = Math.max(size.width, size.height) / 110 / useContext(Zoom)

  // Drawn each frame she is, from where her bones are then: a hand waves.
  useEffect(() => {
    let frame = 0
    const draw = () => {
      frame = requestAnimationFrame(draw)
      const element = svg.current
      if (!element) return
      const up = arms.current?.raisedArmVariants()[hand.side] === hand.gesture
      const bones = up ? arms.current!.armBonesOnCanvas(hand.side) : null
      const there = bones?.gesture === hand.gesture
      element.style.visibility = there ? '' : 'hidden'
      if (!there) return
      const line = (points: readonly Point[]) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
      const drawn = [line([bones.shoulder, bones.elbow, bones.wrist, bones.hand[0]]), ...FINGERS.map(finger => line(finger.map(at => bones.hand[at])))]
      element.querySelectorAll('polyline').forEach((each, index) => each.setAttribute('points', drawn[index % drawn.length]))
      const at = { hand: palmOf(bones), elbow: bones.elbow }
      for (const grip of ['hand', 'elbow'] as const) element.querySelector(`.${grip}`)!.setAttribute('transform', `translate(${at[grip].join(' ')})`)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [arms, hand])

  // Taken off her as it is dragged, it is let go where the draft has it.
  useEffect(() => () => { if (drag.current) dragTold.current(null) }, [])

  const pointAt = (event: PointerEvent): Point | null => {
    const rect = svg.current?.getBoundingClientRect()
    return rect && rect.width > 0 ? [(event.clientX - rect.left) * size.width / rect.width, (event.clientY - rect.top) * size.height / rect.height] : null
  }

  const end = (keep: boolean) => {
    const to = drag.current?.to
    drag.current = null
    setHeld(null)
    if (keep && to) onMove(to)
    onDrag(null)
  }

  const point = (grip: Grip) => (
    <g
      className={held === grip ? `anchor-point held ${grip}` : `anchor-point ${grip}`}
      strokeWidth={radius * 0.36}
      onPointerDown={event => {
        const from = pointAt(event)
        if (event.button !== 0 || !from) return
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { client: [event.clientX, event.clientY], from, to: null }
        onTake()
      }}
      onPointerMove={event => {
        const now = drag.current
        const to = pointAt(event)
        if (!now || !to) return
        if (!now.to && Math.hypot(event.clientX - now.client[0], event.clientY - now.client[1]) < DRAG_START) return
        const by = arms.current && draggedBy(arms.current, hand, holds, reach, grip, [to[0] - now.from[0], to[1] - now.from[1]], now.to)
        if (!by) return
        now.to = by
        setHeld(grip)
        onDrag(now.to)
      }}
      onPointerUp={() => end(true)}
      onPointerCancel={() => end(false)}
    >
      <title>{grip === 'hand' ? copy.reachTip : copy.elbowTip}</title>
      {/* Wider than it is drawn, to be easy to take hold of. */}
      <circle r={radius * 2.4} className="anchor-reach" />
      <circle r={radius} />
    </g>
  )

  return (
    <svg ref={svg} className={faint ? 'anchor arm-bones faint' : 'anchor arm-bones'} viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none" style={{ visibility: 'hidden' }}>
      {(['bone-edge', 'bone'] as const).map(line => [null, ...FINGERS].map((finger, index) => (
        <polyline key={`${line} ${index}`} className={line} strokeWidth={radius * (line === 'bone' ? 0.3 : 0.6) * (finger ? 0.7 : 1)} />
      )))}
      {point('elbow')}
      {point('hand')}
    </svg>
  )
}

/** The bones of an arm that hangs, as far as the package knows her joints (./skeleton.ts): to see only, for a gesture is what an arm is posed in. */
export function HangingArm({ size, stage, layers, joints, side }: {
  /** The package canvas's size. */
  size: { width: number, height: number }
  stage: RefObject<Seeing | null>
  /** The layers the arm is drawn by as it hangs. */
  layers: readonly string[]
  /** Every joint, where it is as she rests. */
  joints: Readonly<Record<string, Point>>
  side: Hand['side']
}) {
  const radius = Math.max(size.width, size.height) / 110 / useContext(Zoom)
  const arm = hangingBones(joints, side)
  const svg = useRef<SVGSVGElement>(null)
  useFollowed(stage, layers, drawn => {
    const now = arm.map(point => pointNow(drawn, point))
    svg.current?.querySelectorAll('polyline').forEach(line => line.setAttribute('points', now.map(point => point.join(',')).join(' ')))
    svg.current?.querySelectorAll('circle').forEach((knuckle, index) => { knuckle.setAttribute('cx', `${now[index][0]}`); knuckle.setAttribute('cy', `${now[index][1]}`) })
  })
  if (arm.length < 2) return null
  const points = arm.map(point => point.join(',')).join(' ')
  return (
    <svg ref={svg} className="anchor arm-bones" viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none">
      <polyline points={points} className="bone-edge" strokeWidth={radius * 0.6} />
      <polyline points={points} className="bone" strokeWidth={radius * 0.3} />
      {arm.map(([x, y], index) => <circle key={index} cx={x} cy={y} r={radius * 0.6} className="knuckle" strokeWidth={radius * 0.2} />)}
    </svg>
  )
}
