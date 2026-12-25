// Changing her pieces: all of them in a strip at the side, always there, and beside it everything that
// can be changed of the one chosen.

import type { MouseEvent, ReactNode } from 'react'
import type { Added, Change, Draft, PieceRow, Playback } from './edits'
import type { Tool } from './ToolTabs'
import type { StudioHost } from './host'
import { useEffect, useMemo, useRef } from 'react'
import { keptOf } from './boundSteps'
import { Caps, Link } from './controls'
import { copy } from './copy'
import { isHair, shownLayers } from './edits'
import { Icon } from './Icon'
import { KeptPicture } from './KeptPicture'
import { rowName } from './names'
import { PieceThumb } from './PieceThumb'

export const GROUPS: { name: 'head' | 'body' | 'arms' | 'legs', roles: readonly PieceRow['role'][] }[] = [
  { name: 'head', roles: ['front-hair', 'back-hair', 'headwear', 'earwear'] },
  { name: 'body', roles: ['topwear', 'neckwear', 'objects'] },
  { name: 'arms', roles: ['handwear'] },
  { name: 'legs', roles: ['bottomwear', 'legwear', 'footwear'] },
]

/** The rows as the strip shows them, top to bottom of the figure. */
export function listed(rows: readonly PieceRow[]): PieceRow[] {
  return GROUPS.flatMap(group => rows.filter(row => group.roles.includes(row.role)))
}

export function PickPanel({ host, playback, atlasUrl, rows, draft, chosen, canJoint, onChoose, onMenu, onSize, onClearUnmatched, onTool, children }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  rows: readonly PieceRow[]
  draft: Draft
  /** The target of the piece chosen, one of hers or one added. */
  chosen: string | null
  canJoint: boolean
  onChoose: (target: string) => void
  /** What can be done with the piece is asked for. */
  onMenu: (event: MouseEvent<HTMLElement>, target: string) => void
  /** An added picture's size, learnt once it is shown: not part of the record, so not a change. */
  onSize: (image: string, width: number, height: number) => void
  onClearUnmatched: () => void
  onTool: (tool: Tool) => void
  /** The editor of the piece chosen; none when none is. */
  children: ReactNode
}) {
  const added = draft.added ?? []
  const kept = keptOf(draft, rows).length
  return (
    <div className="pieces">
      {(rows.length > 0 || added.length > 0) && (
        <nav className="piece-strip" aria-label={copy.pieces}>
          {GROUPS.map(group => {
            const own = rows.filter(row => group.roles.includes(row.role))
            return own.length > 0 && (
              <section key={group.name}>
                <h3>{copy.groups[group.name]}</h3>
                {own.map(row => <RowTile key={row.target} playback={playback} atlasUrl={atlasUrl} row={row} changed={changeOf(row, draft)} recolor={draft.changes[row.target]?.recolor} chosen={row.target === chosen} onChoose={() => onChoose(row.target)} onMenu={event => onMenu(event, row.target)} />)}
              </section>
            )
          })}
          {added.length > 0 && (
            <section>
              <h3>{copy.groups.added}</h3>
              {added.map(piece => (
                <Tile key={piece.target} name={piece.label} state="added" chosen={piece.target === chosen} onChoose={() => onChoose(piece.target)} onMenu={event => onMenu(event, piece.target)}>
                  <KeptPicture host={host} image={piece.image} onSize={(width, height) => { if (piece.width !== width || piece.height !== height) onSize(piece.image, width, height) }} />
                </Tile>
              ))}
            </section>
          )}
        </nav>
      )}
      {children ?? (
        <div className="editor panel-body">
          {rows.every(row => row.arms || isHair(row)) && added.length === 0 ? <Ways canJoint={canJoint} onTool={onTool} /> : (
            <>
              <p className="hint">{copy.pickHow}</p>
              <p className="hint all-keys"><Caps command="keys" />{copy.keysAny}</p>
            </>
          )}
          {kept > 0 && <p className="note">{copy.unmatched(kept)} <Link onClick={onClearUnmatched}>{copy.clearUnmatched}</Link></p>}
        </div>
      )}
    </div>
  )
}

export type State = 'changed' | 'removed' | 'added'

function changeOf(row: PieceRow, { changes, reaches }: Draft): State | undefined {
  const change: Change | undefined = changes[row.target]
  if (change?.removed) return 'removed'
  // An arm bent is kept by its gesture and side (./reach.ts), not with the arm.
  return change || (row.arms && Object.keys(reaches ?? {}).some(key => key.endsWith(`@${row.side!.toLowerCase()}`))) ? 'changed' : undefined
}

export function RowTile({ playback, atlasUrl, row, recolor, changed, chosen, onChoose, onMenu }: { playback: Playback, atlasUrl: string, row: PieceRow, recolor: Change['recolor'], changed: State | undefined, chosen: boolean, onChoose: () => void, onMenu?: (event: MouseEvent<HTMLElement>) => void }) {
  const shown = useMemo(() => shownLayers(row), [row])
  return (
    <Tile name={rowName(row)} state={changed} chosen={chosen} onChoose={onChoose} onMenu={onMenu}>
      <PieceThumb playback={playback} atlasUrl={atlasUrl} layers={shown} recolor={recolor} />
    </Tile>
  )
}

export function Tile({ name, state, chosen, onChoose, onMenu, children }: { name: string, state: State | undefined, chosen: boolean, onChoose: () => void, onMenu?: (event: MouseEvent<HTMLElement>) => void, children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null)
  // Chosen on the figure or with the arrow keys: brought into sight.
  useEffect(() => { if (chosen) button.current?.scrollIntoView({ block: 'nearest' }) }, [chosen])
  const said = state ? copy.setTo(name, copy[state]) : name
  return (
    <button ref={button} type="button" className={state === 'removed' ? 'tile gone' : 'tile'} aria-pressed={chosen} aria-label={said} title={said} onClick={onChoose} onContextMenu={onMenu}>
      <span className="picture">{children}</span>
      <em>{name}</em>
      {(state === 'changed' || state === 'added') && <i className={state === 'added' ? 'dot good' : 'dot change'} />}
    </button>
  )
}

/** What can be done with a figure none of whose pieces can be changed. */
function Ways({ canJoint, onTool }: { canJoint: boolean, onTool: (tool: Tool) => void }) {
  const ways: { tool: Tool, name: string, how: string }[] = [
    { tool: 'brush', name: copy.noPiecesBrush, how: copy.noPiecesBrushHow },
    { tool: 'add', name: copy.noPiecesAdd, how: copy.noPiecesAddHow },
    ...(canJoint ? [{ tool: 'joint' as const, name: copy.noPiecesJoint, how: copy.noPiecesJointHow }] : []),
  ]
  return (
    <>
      <p className="hint">{copy.noPieces}</p>
      {ways.map(way => (
        <button key={way.tool} type="button" className="way" onClick={() => onTool(way.tool)}>
          <Icon name={way.tool} />
          <span><b>{way.name}</b><span className="hint">{way.how}</span></span>
          <Caps command={way.tool} />
        </button>
      ))}
    </>
  )
}
