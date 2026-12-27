// Putting a scene drawn by code (../scenes/) in a film by hand, and another in its place.

import type { Step } from './commands.ts'
import type { Film, Scene, Segment } from './document.ts'
import type { SceneValues } from '../scenes/params.ts'
import { goingBy } from '../scenes/whom.ts'
import { everyone, idOf, wholeFilm } from './cast.ts'
import { endOf, newId, SHORTEST } from './document.ts'
import { layerOver } from './layers.ts'
import { cutNear } from './sides.ts'

/** So long (s) a transition lasts to begin with, about the cut next to where the film is looked at, when that is within `NEAR`, or else right there. */
const PASSING = 1
const NEAR = 1.5

/** A scene, and what is set of it where it is put. */
type Set = Scene & { values?: SceneValues }

/** What is set of it, but for what goes with one who is not in `film`. */
const setIn = (film: Film, { values }: Set): SceneValues => (values ? goingBy(values, id => (everyone(film).some(who => idOf(who) === id) ? id : null)) : {})

/** `scene` as one of the film's: that which is there already, or a new one, with the step that takes it in. */
export function sceneTaken(film: Film, scene: Scene): { id: string, steps: Step[] } {
  const { scenes = {}, plan } = wholeFilm(film)
  const had = Object.keys(scenes).find(id => scenes[id].code === scene.code && scenes[id].name === scene.name)
  if (had) return { id: had, steps: [] }
  let number = 1
  while (Object.hasOwn(scenes, `x${number}`) || (plan?.scenes && Object.hasOwn(plan.scenes, `x${number}`))) number += 1
  return { id: `x${number}`, steps: [{ do: 'scene', id: `x${number}`, scene: { name: scene.name, code: scene.code } }] }
}

/** Puts `scene` in from `time` on, behind everyone until the next there, before them to the end, over what is there; `passing`: a transition, about the cut near `time`. Gives the segment's id too. */
export function sceneIn(film: Film, scene: Set, row: 'backdrop' | 'front', time: number, passing = false): { id: string, steps: Step[] } {
  const { id: of, steps } = sceneTaken(film, scene)
  const id = newId(wholeFilm(film))
  const now = Math.max(0, Math.min(film.seconds - SHORTEST, passing ? (cutNear(film, time, NEAR) ?? time) - PASSING / 2 : time))
  const next = film.segments.filter(each => row === 'backdrop' && each.row === row && each.start > now + SHORTEST).map(({ start }) => start)
  const until = passing ? Math.min(film.seconds, now + PASSING) : Math.min(film.seconds, ...next)
  const segment = { id, row, kind: 'code', scene: of, start: now, duration: until - now }
  return { id, steps: [...steps, { do: 'add', segment: { ...segment, ...layerOver({ ...film, scenes: { ...film.scenes, [of]: scene } }, segment), ...(scene.values ? { values: setIn(film, scene) } : {}) } }] }
}

/** Puts in what is there once, as what shows the words is or what moves the camera (`alike`): in place of the one at `time`, or else for as long as there is none. */
export function onceIn(film: Film, scene: Set, time: number, alike: (code: string) => boolean): { id: string, steps: Step[] } {
  const at = Math.max(0, Math.min(time, film.seconds - 0.001))
  const others = film.segments.filter(({ kind, scene: of }) => kind === 'code' && alike(film.scenes?.[of!]?.code ?? ''))
  const start = Math.max(0, ...others.map(endOf).filter(end => end <= at))
  const until = Math.min(film.seconds, ...others.map(({ start }) => start).filter(start => start > at))
  // Where there is no room between two, the one next to it.
  const had = others.findLast(each => isOn(each, at)) ?? (until - start < SHORTEST ? others.find(each => endOf(each) === start || each.start === until) : undefined)
  // One behind everyone comes before them, where all of them can be.
  if (had) return { id: had.id, steps: [...sceneInstead(film, had, scene), ...(had.row === 'front' ? [] : sceneTo(film, had, 'front'))] }
  const { id, steps } = sceneIn(film, scene, 'front', 0)
  return { id, steps: steps.map(step => (step.do === 'add' ? { ...step, segment: { ...step.segment, start, duration: until - start } } : step)) }
}

/** Draws `scene` where `segment` is: with nothing of what was set there. */
export function sceneInstead(film: Film, segment: Segment, scene: Set): Step[] {
  const { id, steps } = sceneTaken(film, scene)
  return [...steps, { do: 'change', id: segment.id, set: { scene: id, into: 0, values: { ...Object.fromEntries(Object.keys(segment.values ?? {}).map(key => [key, null])), ...setIn(film, scene) } as Segment['values'] } }]
}

/** Has `segment` go behind everyone, or before them: over what is there. */
export const sceneTo = (film: Film, segment: Segment, row: 'backdrop' | 'front'): Step[] =>
  [{ do: 'change', id: segment.id, set: { row, layer: undefined, ...layerOver(film, { ...segment, row }) } }]

/** Whether `segment` is seen at `time`. */
export const isOn = (segment: Segment, time: number) => time >= segment.start && time < endOf(segment)
