// A piece's picture, drawn over in another program: taken out as a PNG, and put back when it is done.

import type { PieceRow, Playback, Redrawn } from './edits'
import type { StudioHost } from './host'
import { useState } from 'react'
import { Button, Field, Link } from './controls'
import { copy } from './copy'
import { KeptPicture } from './KeptPicture'
import { layerWord } from './names'
import { PieceThumb } from './PieceThumb'

/** Asks for a place or a file, does it and tells what came of it. */
export interface Redraw {
  take: (row: PieceRow, layer: string) => void
  put: (row: PieceRow, layer: string) => void
}

export function RedrawField({ host, playback, atlasUrl, row, redrawn, redraw, onBack }: {
  host: StudioHost
  playback: Playback
  atlasUrl: string
  row: PieceRow
  redrawn: Record<string, Redrawn> | undefined
  redraw: Redraw
  onBack: (layer: string) => void
}) {
  return (
    <Field name={copy.redraw}>
      <div>
        <ul className="layers">
          {row.layers.map((layer, index) => (
            <li key={layer}>
              <span className="picture">{redrawn?.[layer] ? <KeptPicture host={host} image={redrawn[layer].image} /> : <LayerThumb playback={playback} atlasUrl={atlasUrl} layer={layer} />}</span>
              <span className="name">{row.layers.length > 1 && layerWord(row, index)}</span>
              <Button tip={copy.redrawTakeTip} onClick={() => redraw.take(row, layer)}>{copy.redrawTake}</Button>
              <Button tip={copy.redrawPutTip} onClick={() => redraw.put(row, layer)}>{copy.redrawPutBack}</Button>
              {redrawn?.[layer] && <Link onClick={() => onBack(layer)}>{copy.redrawBack}</Link>}
            </li>
          ))}
        </ul>
        <p className="hint">{row.arms ? copy.redrawArm : copy.redrawHow}</p>
      </div>
    </Field>
  )
}

function LayerThumb({ playback, atlasUrl, layer }: { playback: Playback, atlasUrl: string, layer: string }) {
  const [layers] = useState([layer])
  return <PieceThumb playback={playback} atlasUrl={atlasUrl} layers={layers} />
}
