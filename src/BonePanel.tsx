// The bones, chosen as pieces are: the body's first, then each piece's own, and beside them what can be
// done with those chosen.

import type { ReactNode } from 'react'
import type { IconName } from './Icon'
import type { Playback } from './edits'
import type { StudioHost } from './host'
import type { PieceBonesOf } from './usePieceBones'
import { Button } from './controls'
import { copy } from './copy'
import { Icon } from './Icon'
import { BODY } from './Joints'
import { KeptPicture } from './KeptPicture'
import { GROUPS, Tile } from './PickPanel'
import { PieceThumb } from './PieceThumb'

export function BonePanel({ host, playback, atlasUrl, body, bound, hair, pieces, loose, chosen, onChoose, onDone, children }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  /** Whether the body's can be put right. */
  body: boolean
  /** What else she was bound by: how she is made to look and turn, and her raised arms. */
  bound: readonly { target: string, name: string, icon: IconName, group: 'head' | 'arms', changed: boolean }[]
  /** Her hair, front and back, by its layers. */
  hair: readonly { target: string, name: string, layers: string[], changed: boolean }[]
  pieces: readonly PieceBonesOf[]
  /** Whether what is chosen can be seen but not saved yet. */
  loose: boolean
  chosen: string
  onChoose: (target: string) => void
  onDone: () => void
  children: ReactNode
}) {
  const tile = (piece: PieceBonesOf) => (
    <Tile key={piece.target} name={piece.name} state={piece.changed ? 'changed' : undefined} chosen={piece.target === chosen} onChoose={() => onChoose(piece.target)}>
      {piece.image ? <KeptPicture host={host} image={piece.image} /> : <PieceThumb playback={playback} atlasUrl={atlasUrl} layers={piece.row.layers} />}
    </Tile>
  )
  const fresh = pieces.filter(piece => piece.image)
  return (
    <>
      <div className="pieces">
        <nav className="piece-strip" aria-label={copy.joint}>
          {body && (
            <section>
              <Tile name={copy.boneBody} state={undefined} chosen={chosen === BODY} onChoose={() => onChoose(BODY)}><Icon name="joint" /></Tile>
            </section>
          )}
          {fresh.length > 0 && <section><h3>{copy.boneFresh}</h3>{fresh.map(tile)}</section>}
          {GROUPS.map(group => {
            const own = pieces.filter(piece => !piece.image && group.roles.includes(piece.row.role))
            const locks = group.name === 'head' ? hair : []
            const others = bound.filter(each => each.group === group.name)
            return own.length + locks.length + others.length > 0 && (
              <section key={group.name}>
                <h3>{copy.groups[group.name]}</h3>
                {others.map(({ target, name, icon, changed }) => <Tile key={target} name={name} state={changed ? 'changed' : undefined} chosen={target === chosen} onChoose={() => onChoose(target)}><Icon name={icon} /></Tile>)}
                {locks.map(({ target, name, layers, changed }) => (
                  <Tile key={target} name={name} state={changed ? 'changed' : undefined} chosen={target === chosen} onChoose={() => onChoose(target)}>
                    <PieceThumb playback={playback} atlasUrl={atlasUrl} layers={layers} />
                  </Tile>
                ))}
                {own.map(tile)}
              </section>
            )
          })}
        </nav>
        {children}
      </div>
      {loose && <p className="hint panel-note">{copy.looseHow}</p>}
      <footer><Button main wide enter onClick={onDone}>{copy.done}</Button></footer>
    </>
  )
}
