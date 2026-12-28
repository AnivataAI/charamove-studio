// How what is drawn lies over what is under it, at the right: how much of it there is, how its colours go with those,
// and where it is seen.

import type { Bench } from './bench'
import type { Blend, Film, Segment } from './document'
import { useEffect, useSyncExternalStore } from 'react'
import { open } from '@tauri-apps/plugin-dialog'
import { Field, IconButton, Link, Select, Slider } from '../controls'
import { copy } from '../copy'
import { words } from './copy'
import { callOf, everyone, idOf, wholeFilm } from './cast'
import { BLENDS, isByFigures, isByPicture, MASKS } from './document'
import { isPart } from '../scenes/parts'
import { OUTLINING, outlinesOf } from './CoverOutlines'
import { ChangingSlider, seenHere } from './Keyed'
import { onPlacing, place, placing } from './placing'
import { joins, maskFor } from './sides'

/** Chosen, it asks for a picture. */
const PICK = '…'

/** Whom one before them is for, where there are several. */
export function OnlyFor({ film, segment, onChange }: { film: Film, segment: Segment, onChange: (change: Partial<Segment>, key: string) => void }) {
  const { row, only = 'all' } = segment
  const all = wholeFilm(film)
  const cast = everyone(all)
  if (row !== 'front' || joins(film, segment) || (cast.length < 2 && only === 'all')) return null
  return (
    <Field name={words.only} inline>
      <Select name={words.only} value={only} onChange={value => onChange({ only: value === 'all' ? undefined : value }, 'only')}>
        <option value="all">{words.onlyAll}</option>
        {cast.map(who => <option key={idOf(who)} value={idOf(who)}>{callOf(all, who)}</option>)}
      </Select>
    </Field>
  )
}

/** What of a backdrop stands before the figures. */
function CoverSettings({ bench, film, segment, onChange, onPick }: { bench: Bench, film: Film, segment: Segment, onChange: (change: Partial<Segment>, key: string) => void, onPick: () => void }) {
  const { covers } = segment
  const picked = useSyncExternalStore(onPlacing, placing)
  const drawing = picked?.segment === segment.id && picked.key === OUTLINING
  useEffect(() => () => { if (placing()?.segment === segment.id) place(null) }, [bench, segment.id])
  const draw = () => {
    if (drawing) return place(null)
    seenHere(bench, film, segment)
    place({ segment: segment.id, key: OUTLINING })
  }
  const { contact = 0 } = segment
  const is = drawing || typeof covers === 'object' ? 'drawn' : covers ?? 'none'
  return (
    <>
      <Field name={words.covers} inline>
        <Select name={words.covers} value={is} onChange={value => {
          if (value === PICK) return onPick()
          if (value === 'drawn') return draw()
          place(null)
          onChange({ covers: value === 'none' ? undefined : value }, 'covers')
        }}>
          {(['none', 'all', 'drawn'] as const).map(each => <option key={each} value={each}>{words.coversAs[each]}</option>)}
          {typeof covers === 'string' && covers !== 'all' && <option value={covers}>{film.media[covers]?.name}</option>}
          <option value={PICK}>{words.coversAs.picture}</option>
        </Select>
        {is === 'drawn' && <IconButton icon="aim" name={words.coversDraw} tip={words.coversDraw} pressed={drawing} onClick={draw} />}
      </Field>
      {drawing ? <p className="hint">{words.coversHow}</p> : outlinesOf(segment).length > 0 && <p className="hint"><Link name={copy.setTo(words.covers, words.coversClear)} onClick={() => onChange({ covers: undefined }, 'covers')}>{words.coversClear}</Link></p>}
      {covers !== undefined && <Slider name={words.contact} value={Math.round(contact * 100)} min={0} max={100} onChange={value => onChange({ contact: value / 100 }, 'contact')} />}
    </>
  )
}

export function LayerSettings({ bench, film, segment, onChange, onError }: { bench: Bench, film: Film, segment: Segment, onChange: (change: Partial<Segment>, key: string) => void, onError: (error: unknown) => void }) {
  const { blend, lights = 0 } = segment
  const mask = maskFor(film, segment)
  const pick = async (what: 'mask' | 'covers') => {
    const path = await open({ title: words[what], filters: [{ name: words[what], extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
    if (typeof path !== 'string') return
    const { media } = await bench.addMedia(path, 'image')
    // Another film may have been opened meanwhile, or it was taken out.
    if (bench.film?.id === film.id && bench.film.segments.some(({ id }) => id === segment.id)) onChange({ [what]: media }, what)
  }
  return (
    <>
      <ChangingSlider bench={bench} film={film} segment={segment} of="opacity" name={words.opacity} min={0} max={100} onChange={onChange} />
      <ChangingSlider bench={bench} film={film} segment={segment} of="dim" name={words.dim} min={0} max={100} onChange={onChange} />
      {segment.row === 'backdrop' && segment.kind !== 'text' && !film.action && <CoverSettings bench={bench} film={film} segment={segment} onChange={onChange} onPick={() => { pick('covers').catch(onError) }} />}
      {isByPicture(segment) && !film.action && <Slider name={words.lightsHer} value={Math.round(lights * 100)} min={0} max={100} onChange={value => onChange({ lights: value / 100 }, 'lights')} />}
      {bench.unlitBy(segment) && <p className="hint">{words.unlit} <Link onClick={() => bench.lightAgain()}>{copy.siteAgain}</Link></p>}
      <OnlyFor film={film} segment={segment} onChange={onChange} />
      <Field name={words.blend} inline>
        <Select name={words.blend} value={blend ?? 'normal'} onChange={value => onChange({ blend: value === 'normal' ? undefined : value as Blend }, 'blend')}>
          {(['normal', ...BLENDS] as const).map(each => <option key={each} value={each}>{words.blends[each]}</option>)}
        </Select>
      </Field>
      <Field name={words.mask} inline>
        <Select name={words.mask} value={mask ?? 'none'} onChange={value => { if (value === PICK) pick('mask').catch(onError); else onChange({ mask: value === 'none' ? undefined : value }, 'mask') }}>
          {/* What stands behind them is hidden by them as it is. */}
          {(segment.row === 'front' ? [...(maskFor(film, { ...segment, mask: undefined }) ? [] : ['none'] as const), ...MASKS.filter(each => !isPart(each) || each === mask || bench.has(each))] : ['none'] as const).map(each => <option key={each} value={each}>{words.masks[each]}</option>)}
          {mask !== undefined && !isByFigures(mask) && <option value={mask}>{film.media[mask]?.name}</option>}
          <option value={PICK}>{words.masks.picture}</option>
        </Select>
      </Field>
    </>
  )
}
