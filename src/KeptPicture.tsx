// A picture kept in the library, by its hash: an added piece's, or the shape the brush painted.

import type { StudioHost } from './host'
import { useEffect, useState } from 'react'

/** `onSize`: told its size on every render once it is shown, as a draft read back anew has not got it. */
export function KeptPicture({ host, image, onSize }: { host: StudioHost, image: string, onSize?: (width: number, height: number) => void }) {
  const [shown, setShown] = useState<{ image: string, url: string } | null>(null)
  const [size, setSize] = useState<{ image: string, width: number, height: number } | null>(null)
  useEffect(() => {
    let made: string | null = null
    let gone = false
    host.imageUrl(image).then(found => {
      if (gone) URL.revokeObjectURL(found)
      else setShown({ image, url: (made = found) })
    }, () => {})
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [host, image])
  useEffect(() => {
    if (size?.image === image) onSize?.(size.width, size.height)
  })
  return shown && <img src={shown.url} alt="" draggable={false} onLoad={event => setSize({ image: shown.image, width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })} />
}
