// A layer redrawn by words: what it is now and what came of it side by side. What comes is on the
// figure at once, as a change like any other; asked again, it is drawn from the one there was at first.

import type { Playback, Redrawn } from './edits'
import type { ImageChosen, StudioHost } from './host'
import { useEffect, useRef, useState } from 'react'
import { Button, Link } from './controls'
import { copy } from './copy'
import { saidOf } from './imageService'
import { drawnBounds } from './ownership'
import { PieceThumb } from './PieceThumb'
import { Sheet } from './Sheet'

/** How large each picture is shown, CSS pixels. */
const SHOWN = 300

export function RepaintSheet({ host, name, layer, playback, atlasUrl, first, chosen, onPaint, onPut, onSettings, onClose }: {
  host: StudioHost
  /** What the layer is called. */
  name: string
  layer: string
  playback: Playback
  atlasUrl: string
  /** The picture drawn over it already. */
  first: Redrawn | undefined
  /** The service that draws; null when none is connected. */
  chosen: ImageChosen | null
  /** Has the layer drawn by `words`, from `first`: the picture, or what went wrong. */
  onPaint: (words: string) => Promise<Redrawn | string>
  /** Puts a picture in the layer's place; undefined: the package's own. */
  onPut: (drawn: Redrawn | undefined) => void
  onSettings: () => void
  onClose: () => void
}) {
  const [words, setWords] = useState('')
  const [painting, setPainting] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const [made, setMade] = useState<Redrawn | null>(null)
  const [layers] = useState([layer])
  /** The one that is waited for; another, or none, once waiting was given up. */
  const waited = useRef(0)
  useEffect(() => () => { waited.current = -1 }, [])
  const paint = async () => {
    if (painting || !words.trim()) return
    const turn = waited.current += 1
    setPainting(true)
    setWrong(null)
    const came = await onPaint(words)
    if (waited.current !== turn) return
    setPainting(false)
    if (typeof came === 'string') return setWrong(came)
    setMade(came)
    onPut(came)
  }
  const stop = () => {
    waited.current += 1
    setPainting(false)
  }
  return (
    <Sheet title={copy.repaintTitle(name)} aside={chosen && <span className="hint">{saidOf(chosen)}</span>} held={painting} onClose={onClose}>
      <div className="repaint">
        <figure>
          <figcaption>{copy.repaintNow}</figcaption>
          <div>{first ? <Fitted host={host} image={first.image} /> : <PieceThumb playback={playback} atlasUrl={atlasUrl} layers={layers} size={SHOWN} />}</div>
        </figure>
        <figure>
          <figcaption>{copy.repaintMade}</figcaption>
          <div>
            {painting
              ? <span className="hint" role="status"><span className="spin" aria-hidden />{copy.repainting}</span>
              : made ? <Fitted key={made.image} host={host} image={made.image} /> : null}
          </div>
        </figure>
      </div>
      {chosen
        ? (
            <>
              <textarea data-first className="input words" rows={3} maxLength={1000} aria-label={copy.repaintWords} placeholder={copy.repaintExample} value={words} disabled={painting} onChange={event => setWords(event.target.value)} />
              {wrong && <p className="note" role="alert">{wrong}</p>}
              <div className="actions">
                <p className="hint">{painting ? copy.repaintWait : made ? copy.redrawPut : copy.repaintHow(saidOf(chosen).split(' · ')[0])}</p>
                {made && !painting && <Link onClick={() => { setMade(null); onPut(first) }}>{copy.repaintBack}</Link>}
                {painting && <Button onClick={stop}>{copy.repaintStop}</Button>}
                <Button main={!made} busy={painting} disabled={painting || !words.trim()} onClick={() => void paint()}>{made ? copy.repaintAgain : copy.repaintGo}</Button>
                {made && !painting && <Button main onClick={onClose}>{copy.done}</Button>}
              </div>
            </>
          )
        : (
            <div className="actions">
              <p className="hint">{copy.repaintNone}</p>
              <Button main onClick={onSettings}>{copy.repaintConnect}</Button>
            </div>
          )}
    </Sheet>
  )
}

/** A kept picture, what is drawn in it as large as fits. */
function Fitted({ host, image }: { host: StudioHost, image: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let gone = false
    void host.imagePixels(image).then(({ width, height, pixels }) => {
      const context = canvas.current?.getContext('2d')
      if (gone || !context) return
      const whole = new ImageData(new Uint8ClampedArray(pixels), width, height)
      const { left, top, right, bottom } = drawnBounds(whole) ?? { left: 0, top: 0, right: width, bottom: height }
      const from = new OffscreenCanvas(width, height)
      from.getContext('2d')!.putImageData(whole, 0, 0)
      const wide = Math.round(SHOWN * (window.devicePixelRatio || 1))
      const scale = wide / Math.max(right - left, bottom - top)
      canvas.current!.width = wide
      canvas.current!.height = wide
      context.imageSmoothingQuality = 'high'
      context.drawImage(from, left, top, right - left, bottom - top, (wide - (right - left) * scale) / 2, (wide - (bottom - top) * scale) / 2, (right - left) * scale, (bottom - top) * scale)
    }, () => {})
    return () => { gone = true }
  }, [host, image])
  return <canvas ref={canvas} style={{ width: SHOWN, height: SHOWN }} aria-hidden />
}
