// The piece that is chosen, framed on the figure and named; the frame goes with it as she sways.

import type { RefObject } from 'react'
import type { Box, Drawn, Seeing } from './follow'
import { useEffect, useRef } from 'react'
import { boxNow, drawnNow } from './follow'

/** Calls `draw` each frame with where the layers of `names` are drawn, while they are. */
export function useFollowed(stage: RefObject<Seeing | null>, names: readonly string[], draw: (drawn: Drawn) => void) {
  const latest = useRef(draw)
  latest.current = draw
  useEffect(() => {
    let frame = 0
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const drawn = stage.current && drawnNow(stage.current, names)
      if (drawn) latest.current(drawn)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [stage, names.join('\n')])
}

/** How far (CSS pixels) the frame is from the piece. */
const CLEAR = 8

export function Marker({ size, stage, layers, box, label, dashed }: {
  /** The package canvas's size. */
  size: { width: number, height: number }
  stage: RefObject<Seeing | null>
  /** The layers the piece is drawn by. */
  layers: readonly string[]
  /** Where the piece is as she rests, canvas pixels. */
  box: Box
  label: string
  dashed: boolean
}) {
  const element = useRef<HTMLDivElement>(null)
  const styleOf = ({ x, y, w, h }: Box) => ({
    left: `calc(${100 * x / size.width}% - ${CLEAR}px)`,
    top: `calc(${100 * y / size.height}% - ${CLEAR}px)`,
    width: `calc(${100 * w / size.width}% + ${2 * CLEAR}px)`,
    height: `calc(${100 * h / size.height}% + ${2 * CLEAR}px)`,
  })
  useFollowed(stage, layers, drawn => { if (element.current) Object.assign(element.current.style, styleOf(boxNow(drawn, box))) })
  return <div ref={element} className={dashed ? 'marker dashed' : 'marker'} style={styleOf(box)}><span>{label}</span></div>
}
