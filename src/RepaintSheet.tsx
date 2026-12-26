// A layer redrawn by words: what it is now and what came of it side by side. What comes is on the
// figure at once, as a change like any other; asked again, it is drawn from the one there was at first.

import type { Change, Playback, Recolor, Redrawn, tintOf } from './edits'
import type { ImageChosen, StudioHost } from './host'
import { useEffect, useRef, useState } from 'react'
import { recoloured } from './colour'
import { Button, Link } from './controls'
import { copy } from './copy'
import { saidOf } from './imageService'
import { drawnBounds } from './ownership'
import { PieceThumb } from './PieceThumb'
import { Sheet } from './Sheet'

/** How large each picture is shown, CSS pixels. */
const SHOWN = 300

export function RepaintSheet({ host, name, layer, playback, atlasUrl, first, recolor, tint, chosen, asked, onPaint, onPut, onSettings, onClose }: {
  host: StudioHost
  /** What the layer is called. */
  name: string
  layer: string
  playback: Playback
  atlasUrl: string
  /** The picture drawn over it already. */
  first: Redrawn | undefined
  /** The colour both are shown in: the one that becomes part of the picture. */
  recolor: Recolor | undefined
  tint: ReturnType<typeof tintOf>
  /** The service that draws; null when none is connected. */
  chosen: ImageChosen | null
  /** The AI that asks for it, and by which words. */
  asked: { who: string, words: string } | undefined
  /** Has the layer drawn by `words`, from what it was at first: the picture and its piece with it, or what went wrong. Not sent any more once `given` up. */
  onPaint: (words: string, given: () => boolean) => Promise<{ image: string, change: Change } | string>
  /** Has the piece as that says; undefined: as it was at first. */
  onPut: (change: Change | undefined) => void
  onSettings: () => void
  onClose: () => void
}) {
  const [words, setWords] = useState(asked?.words ?? '')
  const [painting, setPainting] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const [made, setMade] = useState<string | null>(null)
  const [layers] = useState([layer])
  /** The one that is waited for; another, or none, once waiting was given up. */
  const waited = useRef(0)
  useEffect(() => () => { waited.current = -1 }, [])
  // The keyboard stays with what can be done: to stop while it is drawn, and then to ask again.
  const acts = useRef<HTMLDivElement>(null)
  const asking = useRef<HTMLTextAreaElement>(null)
  const began = useRef(false)
  useEffect(() => {
    if (painting) acts.current?.querySelector<HTMLElement>('button:enabled')?.focus()
    else if (began.current) asking.current?.focus()
    began.current = painting
  }, [painting])
  const paint = async () => {
    if (painting || !words.trim()) return
    const turn = waited.current += 1
    setPainting(true)
    setWrong(null)
    const came = await onPaint(words, () => waited.current !== turn)
    if (waited.current !== turn) return
    setPainting(false)
    if (typeof came === 'string') return setWrong(came)
    setMade(came.image)
    onPut(came.change)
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
          <div>{first ? <Fitted host={host} image={first.image} recolor={recolor} /> : <PieceThumb playback={playback} atlasUrl={atlasUrl} layers={layers} size={SHOWN} recolor={recolor} />}</div>
        </figure>
        <figure>
          <figcaption>{copy.repaintMade}</figcaption>
          <div>
            {painting
              ? <span className="hint"><span className="spin" aria-hidden />{copy.repainting}</span>
              : made ? <Fitted key={made} host={host} image={made} /> : null}
          </div>
        </figure>
      </div>
      {asked && <p className="hint">{copy.askedBy(asked.who)}</p>}
      {chosen
        ? (
            <>
              <textarea ref={asking} data-first className="input words" rows={3} maxLength={1000} aria-label={copy.repaintWords} placeholder={copy.repaintExample} value={words} disabled={painting} onChange={event => setWords(event.target.value)} />
              {wrong && <p className="note" role="alert">{wrong}</p>}
              <div className="actions" ref={acts}>
                <p className="hint" role="status">{painting ? copy.repaintWait : made ? copy.redrawPut : tint === 'folds' ? copy.repaintTinted : tint === 'stays' ? copy.repaintTintStays : copy.repaintHow(saidOf(chosen).split(' · ')[0])}</p>
                {made && !painting && <Link onClick={() => { setMade(null); onPut(undefined) }}>{copy.repaintBack}</Link>}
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
function Fitted({ host, image, recolor }: { host: StudioHost, image: string, recolor?: Recolor }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let gone = false
    void host.imagePixels(image).then(({ width, height, pixels }) => {
      const context = canvas.current?.getContext('2d')
      if (gone || !context) return
      const whole = new ImageData(new Uint8ClampedArray(pixels), width, height)
      const { data } = whole
      if (recolor) {
        for (let at = 0; at < data.length; at += 4) {
          if (data[at + 3] > 0) data.set(recoloured([data[at], data[at + 1], data[at + 2]], recolor), at)
        }
      }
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
  }, [host, image, recolor])
  return <canvas ref={canvas} style={{ width: SHOWN, height: SHOWN }} aria-hidden />
}
