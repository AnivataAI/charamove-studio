// The studio's own marks, as the brand's guide has them, each with a file of its own for the dark: the small one with
// the product's name, flat for a width under 200 pixels and never under 90; where there is no room for that, its two
// figures alone; the whole one, flat from 300 pixels to 600; and the two by themselves, with their shine, from 64.
// Never typed, recoloured or squeezed.

import { useSyncExternalStore } from 'react'
import { appearance, onAppearance } from './appearance'
import icon from './brand/charamove-icon-flat.svg'
import wholeOnDark from './brand/charamove-studio-flat-on-dark.svg'
import whole from './brand/charamove-studio-flat.svg'
import onDark from './brand/charamove-studio-badge-flat-on-dark.svg'
import onLight from './brand/charamove-studio-badge-flat.svg'
import two from './brand/charamove-two.svg'

export function Badge() {
  const look = useSyncExternalStore(onAppearance, appearance)
  return (
    <span className="badge" data-tauri-drag-region>
      <img className="whole" src={look === 'dark' ? onDark : onLight} alt="Charamove Studio" draggable={false} data-tauri-drag-region />
      <img className="alone" src={icon} alt="Charamove Studio" draggable={false} data-tauri-drag-region />
    </span>
  )
}

/** The whole mark. */
export function StudioMark({ width }: { width: number }) {
  const look = useSyncExternalStore(onAppearance, appearance)
  return <img className="studio-mark" src={look === 'dark' ? wholeOnDark : whole} alt="Charamove Studio" width={width} draggable={false} />
}

/** The two of it by themselves. They blink, each in its own time. */
export function TheTwo({ width }: { width: number }) {
  return <img className="the-two" src={two} alt="" width={width} draggable={false} />
}
