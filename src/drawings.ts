// How the drawings of a drawn face move (./looks.ts), told to the player's own driving. That has a place for it, which
// its stage reads at every frame, but moves none by itself.

import type { Anime25DBasicDriving, Anime25DStickerFaceMotion, FigurePlayer } from '@myriad-you/figure-player'

type Told = { stickerFaceMotion: Readonly<Anime25DStickerFaceMotion> | null, stickerMouthShare: number }

/** What moves the figure of `player`: it keeps it to itself. */
export const drivingOf = (player: FigurePlayer): Anime25DBasicDriving | undefined => (player as unknown as { driving?: Anime25DBasicDriving }).driving

/** `motion`: null leaves them as they were drawn. `mouth`: how much of her mouth a drawn face has; what is said has the rest. */
export function moveDrawings(driving: Anime25DBasicDriving | undefined, motion: Readonly<Anime25DStickerFaceMotion> | null, mouth = 1): void {
  if (driving) Object.assign(driving as Told, { stickerFaceMotion: motion, stickerMouthShare: mouth })
}
