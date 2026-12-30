// The figure on the stage as the player plays her, read anew twice a second.

import type { Playing, PlayingNow } from './playing'
import { useEffect, useState } from 'react'
import { copy } from './copy'
import { milliseconds, playingNow } from './playing'

const EVERY_MS = 500

export function PlayingCheck({ stage, draft }: {
  stage: () => Playing | null
  /** She is played as she was before the changes, these drawn over: the package's own counts are without them. */
  draft: boolean
}) {
  const [now, setNow] = useState<PlayingNow | null>(null)
  useEffect(() => {
    const read = () => {
      const playing = stage()
      setNow(playing && playingNow(playing))
    }
    read()
    const timer = setInterval(read, EVERY_MS)
    return () => clearInterval(timer)
  }, [])
  const { playing } = copy
  const cost = now?.cost
  const columns: [string, string | null | undefined][][] = [
    [
      [playing.layers, now && playing.count(now.layers)],
      [playing.hair, now && playing.hairIs(now.hair.strands, now.hair.layers)],
      [playing.eyes, now && playing.openClose(now.eyes.open, now.eyes.close)],
      [playing.mouth, now && playing.openClose(now.mouth.open, now.mouth.close)],
      [playing.canvas, now && `${now.canvas.width} × ${now.canvas.height}`],
      [playing.range, now && playing.rangeIs(now.range.pitch, now.range.torso, now.range.sleeve)],
      [playing.deviation, now && `${now.deviation}%`],
    ],
    [
      [playing.cpu, cost && milliseconds(cost.frame)],
      [playing.deform, cost && milliseconds(cost.deform)],
      [playing.hand, cost && milliseconds(cost.upload)],
      [playing.vertices, cost && playing.done(`${cost.vertices}`, `${cost.skipped}`)],
      [playing.upload, cost && playing.done(`${cost.kilobytes} KB`, `${cost.saved} KB`)],
      [playing.draws, cost && `${cost.draws}`],
    ],
  ]
  return (
    <section className="health">
      <h3>{playing.title}</h3>
      <p className="hint">{draft ? playing.hintDraft : playing.hint}</p>
      <div className="health-columns">
        {columns.map((rows, index) => (
          <ul key={index}>
            {rows.map(([label, value]) => <li key={label}><span>{label}</span><span className="of">{value ?? '…'}</span></li>)}
          </ul>
        ))}
      </div>
    </section>
  )
}
