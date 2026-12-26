// Where everyone is in the picture a scene draws.

import type { Box, Moment } from './room.ts'
import type { Film } from '../animate/document.ts'
import type { Shown } from '../animate/compose.ts'
import { carriedAt, faceIn, placeOf } from '../animate/camera.ts'
import { callOf, idOf } from '../animate/cast.ts'
import { onStage } from '../animate/compose.ts'
import { carried } from '../animate/entrances.ts'

/** Those who are seen at `time`, the farthest back first; with `before`, as the shot of `view` shows them: a scene before them is not moved with it. */
export function figuresAt(film: Film, run: Shown, time: number, view: Box, before: boolean): Moment['figures'] {
  const seen = ({ x, y, width, height }: Box): Box => {
    const by = before ? film.frame.width / view.width : 1
    return before ? { x: (x - view.x) * by, y: (y - view.y) * by, width: width * by, height: height * by } : { x, y, width, height }
  }
  return onStage(film, run, time).map(({ who, run: own, film: theirs, share }) => {
    const stands = placeOf(theirs, own.canvas)
    const onWay = carried(theirs, own, stands, time, view)
    const face = faceIn(theirs, own)
    const by = face && carriedAt(theirs, time, own)
    return { id: idOf(who), name: callOf(film, who), ...seen(onWay(stands)), face: face && by ? seen(onWay({ ...face, x: face.x + by.x, y: face.y + by.y })) : null, share }
  })
}
