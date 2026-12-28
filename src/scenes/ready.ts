// Scenes that are there to begin with, for the user to put in and for an AI to learn from.

import type { Scene } from '../animate/document.ts'

/** Which there are, each with what it is for (`cut`: over a cut) and what it is, for an AI. */
export const READY_SCENES = [
  { id: 'flow', group: 'behind', what: 'slow bent gradients in three colours (one shader)' },
  { id: 'stars', group: 'behind', what: 'a night sky that drifts, with meteors (2D, each star by its number); it paints the whole sky: over another backdrop use blend screen, with sky and glow black' },
  { id: 'petals', group: 'behind', what: 'petals falling; see-through with clear: true, for the front (2D)' },
  { id: 'rain', group: 'behind', what: 'rain at night before lights out of focus (2D)' },
  { id: 'grid', group: 'behind', what: 'a ground of lines to the horizon, on the beat (shader)' },
  { id: 'rays', group: 'behind', what: 'rays and printed dots from behind her head (2D, by her face and the bars)' },
  { id: 'spectrum', group: 'behind', what: 'bars by the pitch of the music (2D)' },
  { id: 'glints', group: 'over', what: 'lights drifting before her that leave her face free (2D)' },
  { id: 'film', group: 'over', what: 'the look of the whole picture: warmth, contrast, grain, dark corners, bloom (uses picture)' },
  { id: 'focus', group: 'over', what: 'what is behind her out of focus, she sharp (uses behind, people)' },
  { id: 'ground', group: 'over', what: 'they stand on the ground: a shadow along it from their feet, and their likeness in it where it is wet; for a whole figure whose feet are seen, over a backdrop with ground there (uses behind, people)' },
  { id: 'outline', group: 'over', what: 'a line about her and light from behind her, on the beat (uses picture, people)' },
  { id: 'cutout', group: 'over', what: 'they are cut out of paper: an uneven white edge and a soft shadow on what is behind (uses behind, people)' },
  { id: 'pencil', group: 'over', what: 'the whole picture drawn with a pencil on paper, lines and hatching; tint colours the figures (uses behind, people)' },
  { id: 'mirrored', group: 'over', what: 'they are not there but mirrored: in water with rings on it (on: water), or in a pane of glass at night (on: glass); faces stay clear of the lights behind (uses behind, people, and where their faces are)' },
  { id: 'clouded', group: 'over', what: 'they show in the sky, pale and lost in cloud towards the bottom; over a backdrop of a sky (uses behind, people)' },
  { id: 'sung', group: 'words', what: 'the words low in the picture, each letter coloured and hopping as it is sung (2D, f.type)' },
  { id: 'columns', group: 'words', what: 'the words written downwards beside her, to one side and the other, each letter as it is sung (f.type with down, rooms)' },
  { id: 'loom', group: 'words', what: 'word by word as large as there is room for, behind her (f.type, uses behind, people)' },
  { id: 'orbit', group: 'words', what: 'the words on a ring about her that turns with the song, before her and behind (f.type, uses picture, people)' },
  { id: 'handheld', group: 'camera', what: 'the camera as held by hand: it wanders a little (camera, noise)' },
  { id: 'beat', group: 'camera', what: 'the camera comes a little nearer with each beat (camera, beat)' },
  { id: 'drift', group: 'camera', what: 'the camera goes slowly to and fro (camera)' },
  { id: 'wipe', group: 'cut', what: 'a transition: bands that sweep over a cut (2D, by progress)' },
  { id: 'fade', group: 'cut', what: 'a transition: the last picture, figures and all, passes evenly over into the next; 0.4 to 2 s long (uses before, after)' },
  { id: 'dissolve', group: 'cut', what: 'a transition: the next picture eats into the last along a noise (uses before, after)' },
  { id: 'push', group: 'cut', what: 'a transition: the next picture pushes the last out, blurred (uses before, after)' },
  { id: 'rush', group: 'cut', what: 'a transition: into the last picture and out of the next, blurred toward her face (uses before, after)' },
  { id: 'lids', group: 'cut', what: 'a transition: whoever watches blinks: lids shut over the last picture and open on the next, seen by their eyes; 0.6 to 0.9 s long (uses before, after)' },
  { id: 'glitch', group: 'cut', what: 'a transition: torn bands and colours apart (uses before, after)' },
] as const
export type ReadyScene = (typeof READY_SCENES)[number]['id']
export const SCENE_GROUPS = ['behind', 'over', 'words', 'camera', 'cut'] as const
/** The row one of `group` is for; `words` shows the words itself, `camera` moves what is seen and draws nothing. */
export const rowFor = (group: (typeof SCENE_GROUPS)[number]): 'backdrop' | 'front' => (group === 'behind' ? 'backdrop' : 'front')

const TEXTS = {
  flow: () => import('./ready/flow.js?raw'), stars: () => import('./ready/stars.js?raw'), petals: () => import('./ready/petals.js?raw'),
  rain: () => import('./ready/rain.js?raw'), grid: () => import('./ready/grid.js?raw'), rays: () => import('./ready/rays.js?raw'),
  spectrum: () => import('./ready/spectrum.js?raw'), glints: () => import('./ready/glints.js?raw'), wipe: () => import('./ready/wipe.js?raw'),
  film: () => import('./ready/film.js?raw'), focus: () => import('./ready/focus.js?raw'), ground: () => import('./ready/ground.js?raw'), outline: () => import('./ready/outline.js?raw'),
  cutout: () => import('./ready/cutout.js?raw'), pencil: () => import('./ready/pencil.js?raw'), mirrored: () => import('./ready/mirrored.js?raw'), clouded: () => import('./ready/clouded.js?raw'),
  sung: () => import('./ready/sung.js?raw'), columns: () => import('./ready/columns.js?raw'), loom: () => import('./ready/loom.js?raw'), orbit: () => import('./ready/orbit.js?raw'),
  handheld: () => import('./ready/handheld.js?raw'), beat: () => import('./ready/beat.js?raw'), drift: () => import('./ready/drift.js?raw'),
  fade: () => import('./ready/fade.js?raw'), dissolve: () => import('./ready/dissolve.js?raw'), push: () => import('./ready/push.js?raw'), rush: () => import('./ready/rush.js?raw'), glitch: () => import('./ready/glitch.js?raw'), lids: () => import('./ready/lids.js?raw'),
} satisfies Record<ReadyScene, () => Promise<{ default: string }>>

/** The text of the one called `id`, named `name` in a film. */
export const readyScene = async (id: ReadyScene, name: string = id): Promise<Scene> => ({ name, code: (await TEXTS[id]()).default })

/** How a scene is written, for whoever writes one. */
export const sceneGuide = async (): Promise<string> => (await import('./guide.md?raw')).default
