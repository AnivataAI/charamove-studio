// Scenes that are there to begin with, for the user to put in and for an AI to learn from.

import type { Scene } from '../animate/document.ts'

/** Which there are, each with what it is for (`cut`: over a cut) and what it is, for an AI. */
export const READY_SCENES = [
  { id: 'flow', group: 'behind', what: 'slow bent gradients in three colours (one shader)' },
  { id: 'stars', group: 'behind', what: 'a night sky that drifts, with meteors (2D, each star by its number)' },
  { id: 'petals', group: 'behind', what: 'petals falling; see-through too, for the front (2D)' },
  { id: 'rain', group: 'behind', what: 'rain at night before lights out of focus (2D)' },
  { id: 'grid', group: 'behind', what: 'a ground of lines to the horizon, on the beat (shader)' },
  { id: 'rays', group: 'behind', what: 'rays and printed dots from behind her head (2D, by her face and the bars)' },
  { id: 'spectrum', group: 'behind', what: 'bars by the pitch of the music (2D)' },
  { id: 'glints', group: 'over', what: 'lights drifting before her that leave her face free (2D)' },
  { id: 'film', group: 'over', what: 'the look of the whole picture: warmth, contrast, grain, dark corners, bloom (uses picture)' },
  { id: 'focus', group: 'over', what: 'what is behind her out of focus, she sharp (uses behind, people)' },
  { id: 'outline', group: 'over', what: 'a line about her and light from behind her, on the beat (uses picture, people)' },
  { id: 'wipe', group: 'cut', what: 'a transition: bands that sweep over a cut (2D, by progress)' },
  { id: 'dissolve', group: 'cut', what: 'a transition: the next picture eats into the last along a noise (uses before, after)' },
  { id: 'push', group: 'cut', what: 'a transition: the next picture pushes the last out, blurred (uses before, after)' },
  { id: 'rush', group: 'cut', what: 'a transition: into the last picture and out of the next, blurred toward her face (uses before, after)' },
  { id: 'glitch', group: 'cut', what: 'a transition: torn bands and colours apart (uses before, after)' },
] as const
export type ReadyScene = (typeof READY_SCENES)[number]['id']
export const SCENE_GROUPS = ['behind', 'over', 'cut'] as const
/** The row one of `group` is for. */
export const rowFor = (group: (typeof SCENE_GROUPS)[number]): 'backdrop' | 'front' => (group === 'behind' ? 'backdrop' : 'front')

const TEXTS = {
  flow: () => import('./ready/flow.js?raw'), stars: () => import('./ready/stars.js?raw'), petals: () => import('./ready/petals.js?raw'),
  rain: () => import('./ready/rain.js?raw'), grid: () => import('./ready/grid.js?raw'), rays: () => import('./ready/rays.js?raw'),
  spectrum: () => import('./ready/spectrum.js?raw'), glints: () => import('./ready/glints.js?raw'), wipe: () => import('./ready/wipe.js?raw'),
  film: () => import('./ready/film.js?raw'), focus: () => import('./ready/focus.js?raw'), outline: () => import('./ready/outline.js?raw'),
  dissolve: () => import('./ready/dissolve.js?raw'), push: () => import('./ready/push.js?raw'), rush: () => import('./ready/rush.js?raw'), glitch: () => import('./ready/glitch.js?raw'),
} satisfies Record<ReadyScene, () => Promise<{ default: string }>>

/** The text of the one called `id`, named `name` in a film. */
export const readyScene = async (id: ReadyScene, name: string = id): Promise<Scene> => ({ name, code: (await TEXTS[id]()).default })

/** How a scene is written, for whoever writes one. */
export const sceneGuide = async (): Promise<string> => (await import('./guide.md?raw')).default
