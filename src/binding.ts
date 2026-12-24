// How she was bound when she was made (her hair's strands, the points she moves about, her raised arms' bones, how her
// head's parts turn), as the draft has it: made into the package for the stage to play, since the live preview draws none of it.

import type { Draft, Playback } from './edits.ts'
import { withAnchors } from './anchors.ts'
import { withArms } from './armBind.ts'
import { withHair } from './hair.ts'
import { withTurns } from './turnBind.ts'

export type Binding = Pick<Draft, 'hair' | 'anchors' | 'arms' | 'turns'>

export const bindingOf = ({ hair, anchors, arms, turns }: Draft): Binding | null => (hair || anchors || arms || turns ? { hair, anchors, arms, turns } : null)

export function boundBy(playback: Playback, { hair, anchors, arms, turns }: Binding): Playback {
  let made = playback
  if (hair) made = withHair(made, hair)
  if (anchors) made = withAnchors(made, anchors)
  if (arms) made = withArms(made, arms)
  if (turns) made = withTurns(made, turns)
  return made
}

/** Each gesture held where it was drawn, for its bones to be put on the drawing. */
export const asDrawn = (playback: Playback): Playback => ({ ...playback, layers: playback.layers.map(layer => (layer.armVariant?.held ? { ...layer, armVariant: { ...layer.armVariant, held: undefined } } : layer)) })

/** Without her raised arms, which take the stage longest to make ready. */
export const armless = (playback: Playback): Playback => ({ ...playback, layers: playback.layers.filter(layer => !layer.armVariant) })
