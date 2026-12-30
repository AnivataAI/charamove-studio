// Anivata as its brand's guide has it: the mark (the small one, without the eyes, under 150 pixels wide), with files
// of its own for the dark; and the two who live in it, the round one a person and the square one an AI.
// Never typed, recoloured or squeezed.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { appearance, onAppearance } from './appearance'
import flatOnDark from './brand/anivata/anivata-flat-on-dark.svg'
import flat from './brand/anivata/anivata-flat.svg'
import smallOnDark from './brand/anivata/anivata-small-on-dark.svg'
import small from './brand/anivata/anivata-small.svg'
import point from './brand/anivata/point.webp'
import ai from './brand/anivata/resident-ai.svg?raw'
import person from './brand/anivata/resident-hu.svg?raw'
import { copy, language } from './copy'

export function AnivataMark({ width }: { width: number }) {
  const dark = useSyncExternalStore(onAppearance, appearance) === 'dark'
  return <img className="anivata-mark" src={width < 150 ? dark ? smallOnDark : small : dark ? flatOnDark : flat} alt="Anivata" width={width} draggable={false} />
}

/** `waiting`: they hop by turns. `glad`: they jump. `asleep`: their eyes are shut. */
export type Mood = 'calm' | 'waiting' | 'glad' | 'asleep'

/** The two of them. They look at each other, and at the pointer once it moves. */
export function Residents({ mood = 'calm', peeking = false }: { mood?: Mood, /** Only their upper halves are seen, over an edge. */ peeking?: boolean }) {
  const both = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (mood === 'asleep') return
    let frame = 0
    const look = (event: PointerEvent) => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        for (const one of both.current?.querySelectorAll('svg') ?? []) {
          const eyes = one.querySelector<SVGGraphicsElement>('.rl')
          const box = one.getBoundingClientRect()
          if (!eyes || !box.width) continue
          const { x, y, width, height } = one.viewBox.baseVal
          const own = eyes.getBBox()
          const across = event.clientX - box.x - box.width / 2
          const down = event.clientY - box.y - box.height / 2
          const far = Math.hypot(across, down) || 1
          const reach = Math.min(1, far / (box.width * 1.5)) * width * 0.14 / far
          one.style.setProperty('--look-x', `${across * reach + x + width / 2 - own.x - own.width / 2}px`)
          one.style.setProperty('--look-y', `${down * reach + y + height / 2 - own.y - own.height / 2}px`)
        }
      })
    }
    document.addEventListener('pointermove', look, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('pointermove', look)
    }
  }, [mood])
  return (
    <div ref={both} className={`residents ${mood}${peeking ? ' peeking' : ''}`} aria-hidden>
      <span className="person" dangerouslySetInnerHTML={{ __html: person }} />
      <span className="ai" dangerouslySetInnerHTML={{ __html: ai }} />
    </div>
  )
}

/** Show the account picture or initial, name and available points. */
export function Holder({ name, avatar, points, unnamed, unit }: { name: string, avatar?: string | null | undefined, points: number | null, unnamed: string, unit: (points: number) => string }) {
  return (
    <div className="holder">
      <span className="initial">
        <span aria-hidden>{[...name.trim()][0]?.toUpperCase() ?? '·'}</span>
        {avatar && <img key={avatar} alt={copy.accountAvatar} src={`data:image/png;base64,${avatar}`} draggable={false} onError={event => { event.currentTarget.hidden = true }} />}
      </span>
      <div>
        <b>{name || unnamed}</b>
        {points !== null && <span className="points"><img src={point} alt="" draggable={false} />{points.toLocaleString(language)}<small>{unit(points)}</small></span>}
      </div>
    </div>
  )
}
