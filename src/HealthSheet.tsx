// What the package shown holds, how far that is from what it may, and what will be in the way.

import type { Playback } from './edits'
import type { Note } from './health'
import type { Playing } from './playing'
import { useEffect, useMemo, useState } from 'react'
import { copy } from './copy'
import { healthOf } from './health'
import { rowName } from './names'
import { PlayingCheck } from './PlayingCheck'
import { Sheet } from './Sheet'

function said(note: Note): string {
  const names = 'rows' in note ? note.rows.map(rowName).join(copy.comma) : ''
  return copy.healthNotes[note.kind](names)
}

export function HealthSheet({ name, playback, atlasUrl, skipped, looking, stage, draft, onClose }: {
  name: string
  playback: Playback
  atlasUrl: string
  /** What the last save or trial of it could not do. */
  skipped: string[]
  /** Which package this is of, said. */
  looking: string
  /** The stage she is played on, while there is one. */
  stage: () => Playing | null
  /** The changes are shown on it over the package they are made on. */
  draft: boolean
  onClose: () => void
}) {
  const [atlas, setAtlas] = useState<{ width: number, height: number } | null>(null)
  useEffect(() => {
    let current = true
    const image = new Image()
    image.onload = () => { if (current) setAtlas({ width: image.naturalWidth, height: image.naturalHeight }) }
    image.src = atlasUrl
    return () => { current = false }
  }, [atlasUrl])
  const health = useMemo(() => healthOf(playback, atlas ?? { width: 0, height: 0 }), [playback, atlas])
  const notes = [...skipped, ...health.notes.map(said)]
  return (
    <Sheet title={copy.healthTitle(name)} onClose={onClose} onEnter={onClose}>
      <p className="hint">{looking}</p>
      <section className="health">
        <h3>{copy.healthNotesTitle}</h3>
        {notes.length === 0
          ? <p className="hint">{copy.healthFine}</p>
          : <ul className="health-notes">{notes.map(note => <li key={note}>{note}</li>)}</ul>}
      </section>
      <div className="health-columns">
        <section className="health">
          <h3>{copy.healthCounts}</h3>
          <ul>
            {health.counts.map(({ of, value, limit, close }) => (
              <li key={of} data-close={close || undefined}>
                <span>{copy.healthOf[of]}</span>
                <span className="of">{of === 'atlas' && !atlas ? '…' : value}<small> / {limit}{close ? ` ${copy.healthClose}` : ''}</small></span>
                <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, value / limit * 100)}%` }} /></span>
              </li>
            ))}
          </ul>
        </section>
        {health.largest.length > 0 && <section className="health">
          <h3>{copy.healthLargest}</h3>
          <ul>
            {health.largest.map(({ row, share }) => (
              <li key={row.target}>
                <span>{rowName(row)}</span>
                <span className="of">{share < 0.01 ? '< 1' : Math.round(share * 100)}<small> %</small></span>
                <span className="bar" aria-hidden><i style={{ width: `${Math.min(100, share * 100)}%` }} /></span>
              </li>
            ))}
          </ul>
        </section>}
      </div>
      <PlayingCheck stage={stage} draft={draft} />
    </Sheet>
  )
}
