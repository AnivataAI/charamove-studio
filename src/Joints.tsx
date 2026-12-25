// Her bones, over the figure and beside it: the skeleton found on the portrait (docs/edit-record.md
// §4.7), which decides where arms bend and the body turns, and each piece's own, which it swings along.

import type { MouseEvent, ReactNode } from 'react'
import type { Chain, Knot } from './chains'
import type { PieceBonesOf } from './usePieceBones'
import type { Point } from './skeleton'
import { useContext, useRef, useState } from 'react'
import { Zoom } from './zoom'
import { boneCount, moved as movedKnot, MOST_CHAINS, MOST_JOINTS } from './chains'
import { Button, Link } from './controls'
import { copy } from './copy'
import { movedStrand } from './hair'

/** The body's bones, chosen as a piece is. */
export const BODY = 'body'
/** The joint held: one of the body's by its name, or one of a piece's. */
export type Held = string | Knot

/** Bones drawn between the body's joints and down its middle, so the skeleton reads as one. */
export const BONES: [string, string][] = [
  ['eyeL', 'eyeR'], ['eyeL', 'nose'], ['eyeR', 'nose'], ['earL', 'eyeL'], ['earR', 'eyeR'],
  ['shoulderL', 'shoulderR'], ['shoulderL', 'elbowL'], ['elbowL', 'wristL'], ['shoulderR', 'elbowR'], ['elbowR', 'wristR'],
  ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['hipL', 'hipR'], ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'],
  ['bodyPivot', 'neckBottom'], ['neckBottom', 'neckPivot'],
  ['ankleL', 'heelL'], ['ankleL', 'bigToeL'], ['bigToeL', 'smallToeL'], ['ankleR', 'heelR'], ['ankleR', 'bigToeR'], ['bigToeR', 'smallToeR'],
]

/** How far (CSS pixels) a joint must be dragged before it moves. */
const DRAG_START = 3

const same = (a: Held | null, b: Held) => a !== null && (typeof a === 'string' || typeof b === 'string' ? a === b : a.chain === b.chain && a.joint === b.joint)

/** What has bones over the figure: a piece, or her hair, whose strands stay upright and have no joint between. */
export interface BonedPart {
  target: string
  name: string
  chains: readonly Chain[]
  hair?: boolean
}

/** Points told by name: the body's, those on her face, an arm's. */
export interface NamedPoints {
  target: string
  name: string
  points: Readonly<Record<string, Point>>
  /** Bones between them, and lines that only show what they are for. */
  bones?: readonly (readonly [string, string])[]
  lines?: (points: Readonly<Record<string, Point>>) => readonly [Point, Point][]
  /** Where all are once `name` is put at `point`. */
  put: (name: string, point: Point) => Readonly<Record<string, Point>>
  moved: ReadonlySet<string>
  called: (name: string) => string
}

/** Every bone over the figure: those of what is chosen to be dragged, the rest faint, to be chosen. */
export function BonesOverlay({ size, named, parts, chosen, held, onChoose, onHold, onMenu, onMove, onAdd }: {
  /** The package canvas's size. */
  size: { width: number, height: number }
  named: readonly NamedPoints[]
  parts: readonly BonedPart[]
  /** The target of what is chosen. */
  chosen: string
  held: Held | null
  onChoose: (target: string) => void
  onHold: (joint: Held) => void
  /** What can be done with a joint is asked for. */
  onMenu: (event: MouseEvent<SVGElement>, joint: Held) => void
  onMove: (joint: Held, point: Point) => void
  /** Puts one more joint in the bone after `knot`. */
  onAdd: (knot: Knot) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ joint: Held, client: { x: number, y: number }, moving: boolean, point: Point | null } | null>(null)
  /** Where the joint being dragged is, until it is let go: only then is the draft changed. */
  const [dragging, setDragging] = useState<{ joint: Held, point: Point } | null>(null)
  const radius = Math.max(size.width, size.height) / 128 / useContext(Zoom)

  const pointAt = (clientX: number, clientY: number): Point | null => {
    const rect = svg.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return null
    const x = (clientX - rect.left) * size.width / rect.width
    const y = (clientY - rect.top) * size.height / rect.height
    return [Math.round(Math.min(size.width, Math.max(0, x)) * 2) / 2, Math.round(Math.min(size.height, Math.max(0, y)) * 2) / 2]
  }
  const joint = (which: Held, key: string, [x, y]: Point, name: string, kind: string, r: number) => (
    <circle
      key={key}
      cx={x}
      cy={y}
      r={r}
      className={`joint${kind}${same(dragging?.joint ?? null, which) ? ' moved' : ''}`}
      strokeWidth={radius * 0.36}
      onPointerDown={event => {
        if (event.button !== 0) return
        event.stopPropagation()
        svg.current?.setPointerCapture(event.pointerId)
        drag.current = { joint: which, client: { x: event.clientX, y: event.clientY }, moving: false, point: null }
        onHold(which)
      }}
      onContextMenu={event => onMenu(event, which)}
    >
      <title>{name}</title>
    </circle>
  )
  const halo = ([x, y]: Point) => <circle cx={x} cy={y} r={radius * 2.2} className="halo" />

  return (
    <svg
      ref={svg}
      className="joints"
      viewBox={`0 0 ${size.width} ${size.height}`}
      preserveAspectRatio="none"
      onPointerMove={event => {
        const hold = drag.current
        if (!hold) return
        if (!hold.moving && Math.hypot(event.clientX - hold.client.x, event.clientY - hold.client.y) < DRAG_START) return
        hold.moving = true
        const point = pointAt(event.clientX, event.clientY)
        if (!point) return
        hold.point = point
        setDragging({ joint: hold.joint, point })
      }}
      onPointerUp={() => {
        const hold = drag.current
        drag.current = null
        // From the ref: the last move may not be drawn yet when the pointer is let go.
        if (hold?.moving && hold.point) onMove(hold.joint, hold.point)
        setDragging(null)
      }}
      onPointerCancel={() => {
        drag.current = null
        setDragging(null)
      }}
    >
      {[...parts].sort((a, b) => Number(a.target === chosen) - Number(b.target === chosen)).map(part => {
        const own = part.target === chosen
        const chains = own && dragging && typeof dragging.joint !== 'string' ? (part.hair ? movedAmong(part.chains, dragging.joint, dragging.point) : movedKnot(part.chains, dragging.joint, dragging.point)) : part.chains
        const at = own && held && typeof held !== 'string' ? chains[held.chain]?.[held.joint] : undefined
        return (
          <g key={part.target} className={own ? undefined : 'faint'} onPointerDown={own ? undefined : event => { if (event.button === 0) onChoose(part.target) }}>
            {!own && <title>{part.name}</title>}
            {['bone-edge', 'bone'].map(line => chains.map((each, index) => (
              <polyline key={`${line} ${index}`} points={each.map(point => point.join(',')).join(' ')} className={line} strokeWidth={radius * (line === 'bone' ? 0.36 : 0.8)} />
            )))}
            {!own && chains.map((each, index) => <circle key={index} cx={each[0][0]} cy={each[0][1]} r={radius * 0.6} className="root" />)}
            {at && halo(at)}
            {own && !part.hair && !dragging && chains.map((each, chain) => each.length < MOST_JOINTS && each.slice(1).map(([x, y], index) => (
              Math.hypot(x - each[index][0], y - each[index][1]) > radius * 4 && (
                <circle key={`${chain} ${index}`} cx={(x + each[index][0]) / 2} cy={(y + each[index][1]) / 2} r={radius * 0.5} className="between" strokeWidth={radius * 0.24} onClick={() => onAdd({ chain, joint: index })}>
                  <title>{copy.boneInsert}</title>
                </circle>
              )
            )))}
            {own && chains.map((each, chain) => each.map((point, index) => (
              // Of joints at one place the first is the one taken: they move together.
              index === 0 && chains.slice(0, chain).some(other => Math.hypot(other[0][0] - point[0], other[0][1] - point[1]) < 1)
                ? null
                : joint({ chain, joint: index }, `${chain}-${index}`, point, part.hair ? (index === 0 ? copy.hairRoot : copy.hairTip) : index === 0 ? copy.boneRoot : copy.boneJoint(index), index === 0 ? ' root' : '', index === 0 ? radius : radius * 0.8)
            )))}
          </g>
        )
      })}
      {[...named].sort((a, b) => Number(a.target === chosen) - Number(b.target === chosen)).map(each => {
        const own = each.target === chosen
        const points = own && typeof dragging?.joint === 'string' ? each.put(dragging.joint, dragging.point) : each.points
        const between = [...(each.bones ?? []).flatMap(([a, b]) => (points[a] && points[b] ? [[points[a], points[b]] as const] : [])), ...(each.lines?.(points) ?? [])]
        return (
          <g key={each.target} className={own ? undefined : 'faint'} onPointerDown={own ? undefined : event => { if (event.button === 0) onChoose(each.target) }}>
            {!own && <title>{each.name}</title>}
            {['bone-edge', 'bone'].map(line => between.map(([a, b], index) => (
              <line key={`${line} ${index}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className={line} strokeWidth={radius * (line === 'bone' ? 0.36 : 0.8)} />
            )))}
            {own && typeof held === 'string' && points[held] && halo(points[held])}
            {own && Object.entries(points).map(([name, point]) => joint(name, name, point, each.called(name), each.moved.has(name) ? ' moved' : '', radius))}
          </g>
        )
      })}
    </svg>
  )
}

/** A strand as it is dragged: its layer's neighbours hold it once it is let go. */
const movedAmong = (chains: readonly Chain[], knot: Knot, point: Point) => {
  const [moved] = movedStrand([chains[knot.chain]], { chain: 0, joint: knot.joint }, point)
  return chains.map((each, index) => (index === knot.chain ? moved : each))
}

/** Her hair's strands, beside the figure. */
export function HairBones({ name, strands, held, changed, onMore, onDrop, onRestore, onShake }: {
  name: string
  strands: number
  held: Knot | null
  changed: boolean
  /** Puts one more by the one held; none with no room for it. */
  onMore: (() => void) | undefined
  /** Takes the one held away; none for the last of its layer. */
  onDrop: (() => void) | undefined
  onRestore: () => void
  onShake: () => void
}) {
  return (
    <BonesEditor name={name} aside={changed && <Link onClick={onRestore}>{copy.hairRestore}</Link>} says={copy.hairHow}>
      <p className="bone-count">{copy.hairCount(strands)}</p>
      <div className="bone-acts">
        <Button disabled={!onMore} onClick={() => onMore?.()}>{copy.hairMore}</Button>
        <Button tip={copy.shakeTip} onClick={onShake}>{copy.shake}</Button>
      </div>
      {held
        ? (
            <div className="bone-held">
              <b>{held.joint === 0 ? copy.hairRoot : copy.hairTip}</b>
              {onDrop && <Link onClick={onDrop}>{copy.hairDrop}</Link>}
            </div>
          )
        : <p className="hint">{copy.boneTake}</p>}
    </BonesEditor>
  )
}

/** The body's bones, beside the figure. */
export function BodyBones({ held, found, moved, any, onPlaceAll, onRestore, onShake }: {
  held: string | null
  /** Whether the package has the joint held, and whether the draft puts it elsewhere. */
  found: boolean
  moved: boolean
  /** Whether there is a joint at all. */
  any: boolean
  /** Puts all those missing at once; none while there are none it could. */
  onPlaceAll: (() => void) | undefined
  onRestore: () => void
  onShake: () => void
}) {
  return (
    <BonesEditor name={copy.boneBody} says={copy.jointHow}>
      {onPlaceAll && <Button wide onClick={onPlaceAll}>{any ? copy.jointPlaceRest : copy.jointPlaceAll}</Button>}
      <Button wide tip={copy.shakeTip} onClick={onShake}>{copy.shake}</Button>
      {held && (
        <div className="bone-held">
          <b>{copy.jointName(held)}</b>
          {moved && <Link onClick={onRestore}>{found ? copy.jointRestore : copy.jointDrop}</Link>}
        </div>
      )}
    </BonesEditor>
  )
}

/** A piece's own bones, beside the figure. */
export function PieceBones({ name, chains, none, held, changed, onSplit, onFirst, onLonger, onBranch, onShorter, onRestore }: {
  name: string
  chains: readonly Chain[]
  /** Why it has none: `whole` can be given some. */
  none: PieceBonesOf['none']
  held: Knot | null
  /** They are put by hand in the draft. */
  changed: boolean
  /** Goes to split it off what it is drawn with. */
  onSplit: () => void
  /** Puts the first bones in a piece that has none; none while its pixels are not read. */
  onFirst: (() => void) | undefined
  onLonger: () => void
  onBranch: () => void
  onShorter: () => void
  onRestore: () => void
}) {
  const own = held && chains[held.chain]
  const restore = changed && <Link onClick={onRestore}>{copy.boneAutomatic}</Link>
  if (none === 'shared' || none === 'cannot') {
    return (
      <BonesEditor name={name} aside={restore} says={none === 'shared' ? copy.boneShared : copy.boneCannot}>
        {none === 'shared' && <Button wide onClick={onSplit}>{copy.boneSplit}</Button>}
      </BonesEditor>
    )
  }
  if (chains.length === 0) {
    return (
      <BonesEditor name={name} aside={restore} says={none === 'whole' ? copy.boneWhole : copy.boneNone}>
        <Button wide disabled={!onFirst} onClick={() => onFirst?.()}>{copy.boneFirst}</Button>
      </BonesEditor>
    )
  }
  return (
    <BonesEditor name={name} aside={restore} says={copy.boneHow}>
      <p className="bone-count">{copy.boneCount(chains.length, boneCount(chains))}</p>
      <div className="bone-acts">
        <Button disabled={!own || own.length >= MOST_JOINTS} onClick={onLonger}>{copy.boneLonger}</Button>
        <Button disabled={!own || chains.length >= MOST_CHAINS} onClick={onBranch}>{copy.boneBranch}</Button>
      </div>
      {own
        ? (
            <div className="bone-held">
              <b>{held.joint === 0 ? copy.boneRoot : copy.boneJoint(held.joint)}</b>
              {held.joint > 0 && <Link onClick={onShorter}>{copy.boneShorter}</Link>}
            </div>
          )
        : <p className="hint">{copy.boneTake}</p>}
    </BonesEditor>
  )
}

export function BonesEditor({ name, aside, says, children }: { name: string, aside?: ReactNode, says: string, children: ReactNode }) {
  return (
    <div className="editor panel-body">
      <div className="field">
        <div className="title"><b>{name}</b>{aside}</div>
        <p className="hint">{says}</p>
      </div>
      {children}
    </div>
  )
}
