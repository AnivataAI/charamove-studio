// The layers of the character, the one in front first, each with its picture. Those that are only seen for a moment (a
// shut eye, a face of its own) are folded under the others.

import type { LayerDef } from '@livliv-dev/player/runtime'
import type { Changes } from './changes'
import type { Opened } from './write'
import { useEffect, useRef, useState } from 'react'
import { IconButton, Link } from '../../controls'
import { language } from '../../copy'
import { drawnBox } from '../picture'
import { faceName, nameIn } from '../toggles'
import { said } from './copy'

/** The side of a layer's small picture, device pixels. */
const THUMB = 72

/** Seen only while an eye is shut or a face is asked for. */
const isBrief = ({ role = '', show }: LayerDef) => show !== undefined || /^(?:expr|expr_brows|hole|lid_[LR])$/.test(role)

/** What a layer is called: as its file says, as LivLiv's own are known, or by its id. */
export function layerName(layer: LayerDef, { expressions = [] }: Opened['file']['model']): string {
  const own = (layer as { label?: Parameters<typeof nameIn>[1] }).label
  if (own) return nameIn(layer.id, own, language)
  if (layer.role === 'expr' || layer.role === 'expr_brows') {
    const face = layer.param ?? 'smile'
    const name = faceName(face, expressions.find(({ id }) => id === face)?.labels, language)
    return layer.role === 'expr' ? name : said.browsOf(name)
  }
  const side = /_([LR])(?=_|$)/.exec(layer.id)?.[1]
  const [, stem, nth] = /^(.*?)(?:_(\d+))?$/.exec(layer.id.replace(/_[LR](?=_|$)/, ''))!
  const name = said.layerNames[stem]
  if (!name) return layer.id.replaceAll('_', ' ')
  return side ? said.onSide(name, side as 'L' | 'R') : nth ? `${name} ${Number(nth) + 1}` : name
}

/** `picture` in small, cut to what is drawn of it: much of a layer is often clear. */
function smallOf(picture: ImageBitmap): Promise<Blob> {
  const drawn = (of: CanvasImageSource, [x, y, w, h]: readonly number[], most: number) => {
    const share = Math.min(1, most / Math.max(w, h))
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(w * share)), Math.max(1, Math.round(h * share)))
    const context = canvas.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(of, x, y, w, h, 0, 0, canvas.width, canvas.height)
    return { canvas, context }
  }
  const { canvas: { width, height }, context } = drawn(picture, [0, 0, picture.width, picture.height], THUMB * 4)
  const box = drawnBox({ width, height, data: context.getImageData(0, 0, width, height).data }) ?? [0, 0, width, height]
  const [x, y] = [picture.width / width, picture.height / height]
  return drawn(picture, [box[0] * x, box[1] * y, (box[2] - box[0]) * x, (box[3] - box[1]) * y], THUMB).canvas.convertToBlob()
}

/** The small pictures of the layers, by id: made one after another, and anew where a picture was replaced. */
function useThumbs({ file: { model, files } }: Opened, pictures: Changes['pictures']): ReadonlyMap<string, string> {
  const [thumbs, setThumbs] = useState<ReadonlyMap<string, string>>(new Map())
  const made = useRef(new Map<string, { of: Blob | Uint8Array, url: string }>())
  useEffect(() => () => { for (const { url } of made.current.values()) URL.revokeObjectURL(url) }, [])
  useEffect(() => {
    let gone = false
    const each = async () => {
      for (const { id, texture } of model.layers) {
        const of = pictures[id] ?? files.get(texture)
        if (!of || made.current.get(id)?.of === of) continue
        const picture = await createImageBitmap(of instanceof Blob ? of : new Blob([of as Uint8Array<ArrayBuffer>]))
        const url = URL.createObjectURL(await smallOf(picture))
        picture.close()
        if (gone) return URL.revokeObjectURL(url)
        const had = made.current.get(id)
        if (had) URL.revokeObjectURL(had.url)
        made.current.set(id, { of, url })
        setThumbs(new Map([...made.current].map(([id, { url }]) => [id, url])))
      }
    }
    each().catch(console.error)
    return () => { gone = true }
  }, [model, files, pictures])
  return thumbs
}

export function LayerList({ opened, now, gone, chosen, onChoose, onHide }: {
  opened: Opened
  now: Changes
  /** Those that are taken out, with what goes with them. */
  gone: ReadonlySet<string>
  chosen: string | null
  onChoose: (id: string) => void
  onHide: (id: string) => void
}) {
  const { model } = opened.file
  const thumbs = useThumbs(opened, now.pictures)
  const [all, setAll] = useState(false)
  const row = useRef<HTMLLIElement>(null)
  useEffect(() => { row.current?.scrollIntoView({ block: 'nearest' }) }, [chosen])
  const layers = new Map(model.layers.map(layer => [layer.id, layer]))
  const listed = (now.order ?? [...layers.keys()]).toReversed().map(id => layers.get(id)!)
  const brief = listed.filter(isBrief)
  const open = all || brief.some(({ id }) => id === chosen)
  return (
    <div className="layer-list">
      <ul>
        {[...listed.filter(layer => !isBrief(layer)), ...(open ? brief : [])].map(layer => {
          const { id } = layer
          const name = layerName(layer, model)
          const thumb = thumbs.get(id)
          return (
            <li key={id} ref={id === chosen ? row : undefined} data-gone={gone.has(id) || undefined}>
              <button type="button" className="row" aria-pressed={id === chosen} onClick={() => onChoose(id)}>
                <span className="thumb" style={thumb ? { backgroundImage: `url(${thumb})` } : undefined} aria-hidden />
                <span className="name">{name}</span>
              </button>
              {/* Without its face nothing is a character. */}
              {id !== 'face' && <IconButton icon={now.hidden.includes(id) ? 'unseen' : 'gaze'} name={now.hidden.includes(id) ? said.show : said.hide} tipAt="end" onClick={() => onHide(id)} />}
            </li>
          )
        })}
      </ul>
      {brief.length > 0 && <Link expanded={open} onClick={() => setAll(!open)}>{said.briefOnes(brief.length)}</Link>}
    </div>
  )
}
