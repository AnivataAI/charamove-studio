// The studio's own mark, as the brand's guide has it: the small one with the product's name, flat for a width under
// 200 pixels and never under 90, with a file of its own for the dark; where there is no room for that, its two figures
// alone. Never typed, recoloured or squeezed.

import icon from './brand/charamove-icon-flat.svg'
import onDark from './brand/charamove-studio-badge-flat-on-dark.svg'
import onLight from './brand/charamove-studio-badge-flat.svg'

export function Badge() {
  return (
    <picture className="badge" data-tauri-drag-region>
      <source srcSet={icon} media="(max-width: 1179px)" />
      <source srcSet={onDark} media="(prefers-color-scheme: dark)" />
      <img src={onLight} alt="Charamove Studio" draggable={false} data-tauri-drag-region />
    </picture>
  )
}
