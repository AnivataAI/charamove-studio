// Putting a scene drawn by code (../scenes/) in a film by hand, and another in its place.

import type { Step } from './commands.ts'
import type { Film, Scene, Segment } from './document.ts'
import type { SceneValues } from '../scenes/params.ts'
import { wholeFilm } from './cast.ts'
import { endOf, newId, SHORTEST } from './document.ts'
import { cutNear } from './sides.ts'
import { roomFor } from './room.ts'

/** So long (s) a transition lasts to begin with, about the cut next to where the film is looked at, when that is within `NEAR`, or else right there. */
const PASSING = 1
const NEAR = 1.5

/** A scene, and what is set of it where it is put. */
type Set = Scene & { values?: SceneValues }

/** `scene` as one of the film's: that which is there already, or a new one, with the step that takes it in. */
function taken(film: Film, scene: Scene): { id: string, steps: Step[] } {
  const { scenes = {} } = wholeFilm(film)
  const had = Object.keys(scenes).find(id => scenes[id].code === scene.code && scenes[id].name === scene.name)
  if (had) return { id: had, steps: [] }
  let number = 1
  while (Object.hasOwn(scenes, `x${number}`)) number += 1
  return { id: `x${number}`, steps: [{ do: 'scene', id: `x${number}`, scene: { name: scene.name, code: scene.code } }] }
}

/** Puts `scene` in from `time` on, behind everyone until the next there, before them to the end; `passing`: a transition, about the cut near `time`. Gives the segment's id too. */
export function sceneIn(film: Film, scene: Set, row: 'backdrop' | 'front', time: number, passing = false): { id: string, steps: Step[] } {
  const { id: of, steps } = taken(film, scene)
  const id = newId(wholeFilm(film))
  const now = Math.max(0, Math.min(film.seconds - SHORTEST, passing ? (cutNear(film, time, NEAR) ?? time) - PASSING / 2 : time))
  // Those before everyone lie over each other.
  const next = film.segments.filter(each => row === 'backdrop' && each.row === row && each.start > now + SHORTEST).map(({ start }) => start)
  const until = passing ? Math.min(film.seconds, now + PASSING) : Math.min(film.seconds, ...next)
  const segment = { id, row, kind: 'code', scene: of, start: now, duration: until - now, ...(scene.values ? { values: scene.values } : {}) }
  return { id, steps: [...steps, { do: 'add', segment }, ...roomFor(film, { ...segment, amount: 1, source: 'hand' })] }
}

/** Draws `scene` where `segment` is: with nothing of what was set there. */
export function sceneInstead(film: Film, segment: Segment, scene: Set): Step[] {
  const { id, steps } = taken(film, scene)
  return [...steps, { do: 'change', id: segment.id, set: { scene: id, into: 0, values: { ...Object.fromEntries(Object.keys(segment.values ?? {}).map(key => [key, null])), ...scene.values } as Segment['values'] } }]
}

/** Has `segment` go behind everyone, or before them. */
export const sceneTo = (film: Film, segment: Segment, row: 'backdrop' | 'front'): Step[] =>
  [{ do: 'change', id: segment.id, set: { row } }, ...roomFor(film, { ...segment, row })]

/** Whether `segment` is seen at `time`. */
export const isOn = (segment: Segment, time: number) => time >= segment.start && time < endOf(segment)
