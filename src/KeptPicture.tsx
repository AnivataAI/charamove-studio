// A picture kept in the library, by its hash: an added piece's, or the shape the brush painted.

import type { StudioHost } from './host'
import { useEffect, useState } from 'react'

/** `onSize`: told its size once it is shown. */
export function KeptPicture({ host, image, onSize }: { host: StudioHost, image: string, onSize?: (width: number, height: number) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let made: string | null = null
    let gone = false
    host.imageUrl(image).then(found => {
      if (gone) URL.revokeObjectURL(found)
      else setUrl((made = found))
    }, () => {})
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [host, image])
  return url && <img src={url} alt="" draggable={false} onLoad={event => onSize?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)} />
}
