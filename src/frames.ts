// Which sequence frames are recorded for a game engine bundle, how large and how many a second.

import type { FigureFrameClip } from '@myriad-you/figure-player/workbench'

/** The player's clips, by what one would want them for. */
export const CLIP_GROUPS = ['idle', 'blink', 'mouth', 'face', 'look'] as const
export type ClipGroup = (typeof CLIP_GROUPS)[number]

/** Frames a second: each comes out whole on the 3.4 s breath, so it loops as it is. */
export const RATES = ['10', '20', '30'] as const
/** Pixels across. */
export const WIDTHS = ['256', '512', '768'] as const

export interface FrameChoice {
  groups: readonly ClipGroup[]
  width: (typeof WIDTHS)[number]
  fps: (typeof RATES)[number]
}

export const ALL_FRAMES: FrameChoice = { groups: CLIP_GROUPS, width: '768', fps: '30' }

function groupOf(name: string): ClipGroup {
  if (name === 'idle' || name === 'blink') return name
  if (name.startsWith('mouth-')) return 'mouth'
  return name.startsWith('look-') ? 'look' : 'face'
}

export function clipsOf(clips: readonly FigureFrameClip[], { groups }: FrameChoice): FigureFrameClip[] {
  return clips.filter(clip => groups.includes(groupOf(clip.name)))
}

/** Bytes a pixel of a frame takes as a PNG, as real figures came out. */
const BYTES_A_PIXEL = 1.5

/** About how many frames, and how many megabytes, for a figure of this canvas. */
export function sizeOfFrames(clips: readonly FigureFrameClip[], choice: FrameChoice, canvas: { width: number, height: number }): { frames: number, megabytes: number } {
  const frames = clipsOf(clips, choice).reduce((sum, clip) => sum + Math.max(1, Math.round(clip.seconds * Number(choice.fps))), 0)
  const width = Math.min(Number(choice.width), canvas.width)
  return { frames, megabytes: Math.max(1, Math.round(frames * width * width * canvas.height / canvas.width * BYTES_A_PIXEL / 1e6)) }
}
