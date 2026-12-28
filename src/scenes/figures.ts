// Where everyone is in the picture a scene draws.

import type { Box, Moment } from './room.ts'
import type { Film } from '../animate/document.ts'
import type { Shown } from '../animate/compose.ts'
import { carriedAt, faceIn, placeOf } from '../animate/camera.ts'
import { callOf, idOf } from '../animate/cast.ts'
import { onStage } from '../animate/compose.ts'
import { carried } from '../animate/entrances.ts'
import { boundsOf, turnedTo } from '../animate/turned.ts'
import { around, onScreen, type View } from '../animate/lens.ts'

/** Those who are seen at `time`, the farthest back first; with `before`, as the shot of `view` shows them: a scene before them is not moved with it. */
export function figuresAt(film: Film, run: Shown, time: number, view: View, before: boolean): Moment['figures'] {
  const { behind } = view
  const seen = (box: Box): Box => {
    if (before) return onScreen(view, box, film.frame)
    if (!behind) return { ...box }
    // Where in what stands behind them they are seen: that may be farther away than they are.
    const by = behind.width / view.width
    return { x: behind.x + (box.x - view.x) * by, y: behind.y + (box.y - view.y) * by, width: box.width * by, height: box.height * by }
  }
  return onStage(film, run, time).map(({ who, run: own, film: theirs, share }) => {
    const stands = placeOf(theirs, own.canvas)
    const onWay = carried(theirs, own, stands, time, around(view))
    const face = faceIn(theirs, own)
    const by = face && carriedAt(theirs, time, own)
    const { y, height } = own.fills ?? { y: 0, height: 1 }
    const foot = turnedTo(theirs, { x: stands.x + stands.width / 2, y: stands.y + (y + height) * stands.height })
    return { id: idOf(who), name: callOf(film, who), ...seen(onWay(boundsOf(theirs, stands))), face: face && by ? seen(onWay({ ...face, x: face.x + by.x, y: face.y + by.y })) : null, share, foot: seen(onWay({ ...stands, x: foot.x - stands.width / 2, y: foot.y, height: 0 })).y }
  })
}
