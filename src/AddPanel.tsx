// Adding pieces to a figure: taken from another figure, or from a picture. Each is one `add` step
// (docs/edit-record.md §4.5); once added it is changed like any other (./AddedEditor.tsx).

import type { Playback } from './edits'
import type { Figure, StudioHost } from './host'
import { useEffect, useRef, useState } from 'react'
import { Button, Segments, Select } from './controls'
import { copy } from './copy'
import { Icon } from './Icon'
import { pieceRows } from './edits'
import { current } from './host'
import { mayTake } from './livliv/take'
import { rowName } from './names'
import { PieceThumb } from './PieceThumb'

/** The kinds of picture a piece can be made from. */
export const PICTURES = ['png', 'jpg', 'jpeg', 'webp']

export function AddPanel({ host, figures, figure, onto, onTake, onPicture, onError }: {
  host: StudioHost
  figures: Figure[]
  /** The figure open. */
  figure: Figure
  /** Her manifest. */
  onto: Record<string, unknown>
  onTake: (from: Figure, target: string, name: string) => void
  onPicture: () => void
  onError: (error: unknown) => void
}) {
  const [from, setFrom] = useState<'figure' | 'picture'>('figure')
  return (
    <>
      <div className="panel-body">
        <Segments name={copy.addFrom} value={from} choices={[{ value: 'figure', name: copy.fromFigure }, { value: 'picture', name: copy.fromPicture }]} onPick={setFrom} />
        {from === 'figure'
          ? <TakeFrom host={host} figures={figures} figure={figure} onto={onto} onTake={onTake} onError={onError} />
          : (
              <div className="field">
                <Button onClick={onPicture}>{copy.pickPicture}</Button>
                <p className="hint">{copy.pictureHow}</p>
              </div>
            )}
      </div>
    </>
  )
}

/** The pieces of a figure in the library, to take one from. */
function TakeFrom({ host, figures, figure, onto, onTake, onError }: { host: StudioHost, figures: Figure[], figure: Figure, onto: Record<string, unknown>, onTake: (from: Figure, target: string, name: string) => void, onError: (error: unknown) => void }) {
  // The others first: a piece is most often wanted from one of them.
  const choices = [...figures.filter(each => each.key !== figure.key), ...figures.filter(each => each.key === figure.key)]
  const [key, setKey] = useState(choices[0]?.key ?? '')
  const from = figures.find(each => each.key === key)
  const id = from && current(from)
  const [source, setSource] = useState<{ id: string, playback: Playback, atlasUrl: string, rows: ReturnType<typeof pieceRows>, /** Its pieces stay on it. */ bound: boolean } | null>(null)
  const told = useRef(onError)
  told.current = onError
  const on = useRef(onto)
  on.current = onto

  useEffect(() => {
    if (!id) return
    let gone = false
    let made: string | null = null
    Promise.all([host.manifest(id), host.atlasUrl(id)]).then(async ([manifest, atlasUrl]) => {
      if (gone) return URL.revokeObjectURL(atlasUrl)
      made = atlasUrl
      const playback = manifest.anime25dPlayback as Playback
      const bound = !await mayTake(host, manifest, on.current)
      if (!gone) setSource({ id, playback, atlasUrl, rows: pieceRows(playback).filter(row => !row.holdsSkin), bound })
    }).catch(error => { if (!gone) told.current(error) })
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [host, id])

  const shown = source && source.id === id ? source : null
  return (
    <div className="field">
      <Select name={copy.pickFigure} value={key} onChange={setKey}>
        {choices.map(each => <option key={each.key} value={each.key}>{each.name}</option>)}
      </Select>
      {shown?.bound ? <p className="hint">{copy.livliv.staysOn}</p> : shown?.rows.length === 0 && <p className="hint">{copy.nothingToTake}</p>}
      <div className="strips">
        {!shown?.bound && shown?.rows.map(row => (
          <button key={row.target} type="button" className="row" onClick={() => from && onTake(from, row.target, rowName(row))}>
            <span className="picture"><PieceThumb playback={shown.playback} atlasUrl={shown.atlasUrl} layers={row.layers} size={28} /></span>
            <span className="name">{rowName(row)}</span>
            <span className="add" aria-hidden><Icon name="add" /></span>
          </button>
        ))}
      </div>
    </div>
  )
}
