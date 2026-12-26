// Scenes that are there to begin with, for the user to put in and for an AI to learn from.

import type { Scene } from '../animate/document.ts'

/** Which there are, each with the row it is for and what it is, for an AI. */
export const READY_SCENES = [
  { id: 'flow', row: 'backdrop', what: 'slow bent gradients in three colours (one shader)' },
  { id: 'stars', row: 'backdrop', what: 'a night sky that drifts, with meteors (2D, each star by its number)' },
  { id: 'petals', row: 'backdrop', what: 'petals falling; see-through too, for the front (2D)' },
  { id: 'rain', row: 'backdrop', what: 'rain at night before lights out of focus (2D)' },
  { id: 'grid', row: 'backdrop', what: 'a ground of lines to the horizon, on the beat (shader)' },
  { id: 'rays', row: 'backdrop', what: 'rays and printed dots from behind her head (2D, by her face and the bars)' },
  { id: 'spectrum', row: 'backdrop', what: 'bars by the pitch of the music (2D)' },
  { id: 'glints', row: 'front', what: 'lights drifting before her that leave her face free (2D)' },
  { id: 'wipe', row: 'front', what: 'a transition: bands that sweep over a cut (2D, by progress)' },
] as const
export type ReadyScene = (typeof READY_SCENES)[number]['id']

const TEXTS = {
  flow: () => import('./ready/flow.js?raw'), stars: () => import('./ready/stars.js?raw'), petals: () => import('./ready/petals.js?raw'),
  rain: () => import('./ready/rain.js?raw'), grid: () => import('./ready/grid.js?raw'), rays: () => import('./ready/rays.js?raw'),
  spectrum: () => import('./ready/spectrum.js?raw'), glints: () => import('./ready/glints.js?raw'), wipe: () => import('./ready/wipe.js?raw'),
} satisfies Record<ReadyScene, () => Promise<{ default: string }>>

/** The text of the one called `id`, named `name` in a film. */
export const readyScene = async (id: ReadyScene, name: string = id): Promise<Scene> => ({ name, code: (await TEXTS[id]()).default })

/** How a scene is written, for whoever writes one. */
export const sceneGuide = async (): Promise<string> => (await import('./guide.md?raw')).default
