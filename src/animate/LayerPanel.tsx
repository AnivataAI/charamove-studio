// How what is drawn lies over what is under it, at the right: how much of it there is, how its colours go with those,
// and where it is seen.

import type { Bench } from './bench'
import type { Blend, Film, Segment } from './document'
import { open } from '@tauri-apps/plugin-dialog'
import { Field, Link, Select, Slider } from '../controls'
import { copy } from '../copy'
import { words } from './copy'
import { callOf, everyone, idOf, wholeFilm } from './cast'
import { BLENDS, isByFigures, isByPicture, MASKS } from './document'
import { isPart } from '../scenes/parts'
import { ChangingSlider } from './Keyed'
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

export function LayerSettings({ bench, film, segment, onChange, onError }: { bench: Bench, film: Film, segment: Segment, onChange: (change: Partial<Segment>, key: string) => void, onError: (error: unknown) => void }) {
  const { blend, lights = 0 } = segment
  const mask = maskFor(film, segment)
  const pick = async () => {
    const path = await open({ title: words.mask, filters: [{ name: words.mask, extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
    if (typeof path !== 'string') return
    const { media } = await bench.addMedia(path, 'image')
    // Another film may have been opened meanwhile, or it was taken out.
    if (bench.film?.id === film.id && bench.film.segments.some(({ id }) => id === segment.id)) onChange({ mask: media }, 'mask')
  }
  return (
    <>
      <ChangingSlider bench={bench} film={film} segment={segment} of="opacity" name={words.opacity} min={0} max={100} onChange={onChange} />
      {isByPicture(segment) && !film.action && <Slider name={words.lightsHer} value={Math.round(lights * 100)} min={0} max={100} onChange={value => onChange({ lights: value / 100 }, 'lights')} />}
      {bench.unlitBy(segment) && <p className="hint">{words.unlit} <Link onClick={() => bench.lightAgain()}>{copy.siteAgain}</Link></p>}
      <OnlyFor film={film} segment={segment} onChange={onChange} />
      <Field name={words.blend} inline>
        <Select name={words.blend} value={blend ?? 'normal'} onChange={value => onChange({ blend: value === 'normal' ? undefined : value as Blend }, 'blend')}>
          {(['normal', ...BLENDS] as const).map(each => <option key={each} value={each}>{words.blends[each]}</option>)}
        </Select>
      </Field>
      <Field name={words.mask} inline>
        <Select name={words.mask} value={mask ?? 'none'} onChange={value => { if (value === PICK) pick().catch(onError); else onChange({ mask: value === 'none' ? undefined : value }, 'mask') }}>
          {/* What stands behind them is hidden by them as it is. */}
          {(segment.row === 'front' ? [...(maskFor(film, { ...segment, mask: undefined }) ? [] : ['none'] as const), ...MASKS.filter(each => !isPart(each) || each === mask || bench.has(each))] : ['none'] as const).map(each => <option key={each} value={each}>{words.masks[each]}</option>)}
          {mask !== undefined && !isByFigures(mask) && <option value={mask}>{film.media[mask]?.name}</option>}
          <option value={PICK}>{words.masks.picture}</option>
        </Select>
      </Field>
    </>
  )
}
