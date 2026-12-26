// Whose player draws a character, by the mark its maker has for it: ours as the brand's guide has it (flat under 200
// pixels wide and never under 90), LivLiv's as its player draws it, and Catchlight's, which has no letters, with
// its name beside it. None is typed over, recoloured or squeezed.

import type { Kind } from './characters'
import { useSyncExternalStore } from 'react'
import { appearance, onAppearance } from './appearance'
import catchlight from './brand/players/catchlight.svg'
import oursOnDark from './brand/players/charamove-flat-on-dark.svg'
import ours from './brand/players/charamove-flat.svg'
import oursPlayerOnDark from './brand/players/charamove-player-flat-on-dark.svg'
import oursPlayer from './brand/players/charamove-player-flat.svg'
import livlivOnDark from './brand/players/livliv-on-dark.svg'
import livlivPlayerOnDark from './brand/players/livliv-player-on-dark.svg'
import livlivPlayer from './brand/players/livliv-player.png'
import livliv from './brand/players/livliv.svg'
import { KINDS } from './characters'
import { copy } from './copy'

/** For the light, and for the dark. */
const MARKS = {
  ours: { name: [ours, oursOnDark], player: [oursPlayer, oursPlayerOnDark] },
  livliv: { name: [livliv, livlivOnDark], player: [livlivPlayer, livlivPlayerOnDark] },
} as const

/** Which version of each player is built in: put here as the page is built (vite.config.ts). */
declare const PLAYER_VERSIONS: Readonly<Record<Kind | 'ours', string>>

/** The three of them, each with its version. */
export function Players() {
  return (
    <ul className="players" aria-label={copy.players}>
      {(['ours', ...KINDS] as const).map(of => <li key={of}><PlayerMark of={of} player /><span className="hint">{PLAYER_VERSIONS[of]}</span></li>)}
    </ul>
  )
}

/** `of`: 'ours' for the studio's own. `player`: that of the player itself, which Catchlight has none of. */
export function PlayerMark({ of, player = false }: { of: Kind | 'ours', player?: boolean }) {
  const dark = useSyncExternalStore(onAppearance, appearance) === 'dark'
  if (of === 'catchlight') return <span className="player-mark catchlight"><img src={catchlight} alt="" draggable={false} />Catchlight</span>
  const [onLight, onDark] = MARKS[of][player ? 'player' : 'name']
  return <img className={`player-mark ${of}${player ? ' whole' : ''}`} src={dark ? onDark : onLight} alt={`${of === 'ours' ? 'Charamove' : 'LivLiv'}${player ? ' Player' : ''}`} draggable={false} />
}
