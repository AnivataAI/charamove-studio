// What is changed of the character: how it moves, what it wears at first and how what hangs on it swings; or its layers.

import type { Edited, Shade, Swing } from './changes'
import type { Opened } from './write'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useRef, useState } from 'react'
import { words } from '../../animate/copy'
import { Terms } from '../../CharacterTerms'
import { Button, Field, IconButton, Segments, Select, Slider } from '../../controls'
import { copy } from '../../copy'
import { Icon } from '../../Icon'
import { ToggleChoices } from '../ToggleChoices'
import { FEEL_MOST, FEELS, mostFelt, nextToggles, statesOf, togglesOf } from '../toggles'
import { changed, DEEPEST, hiddenIn, put, settled, SWINGS } from './changes'
import { said } from './copy'
import { layerName, LayerList } from './LayerList'

type Edit = (next: (edited: Edited) => Edited) => void
const PERCENT = 100
const PLAIN: Shade = { hue: 0, saturation: 0, lightness: 0 }

export function AdjustPanel({ opened, edited, busy, layer, onLayer, onEdit, onPicture, onWrong }: {
  opened: Opened
  edited: Edited
  /** It is being written: what is changed now would not be in it. */
  busy: boolean
  layer: string | null
  onLayer: (id: string) => void
  onEdit: Edit
  /** Reads the picture at a path, for a layer. */
  onPicture: (path: string) => Promise<Uint8Array>
  onWrong: (error: unknown) => void
}) {
  const [tab, setTab] = useState<'moves' | 'layers'>('moves')
  // One clicked on the stage is shown where it can be changed.
  useEffect(() => { if (layer) setTab('layers') }, [layer])
  const body = useRef<HTMLDivElement>(null)
  const edit = useRef(onEdit)
  edit.current = onEdit
  // A slider says `change` once it is let go of, wherever the pointer is then: up to there it is one step.
  useEffect(() => {
    const let_go = () => edit.current(settled)
    const box = body.current!
    box.addEventListener('change', let_go)
    return () => box.removeEventListener('change', let_go)
  }, [])
  const part = { opened, edited, onEdit }
  return (
    <aside className="panel" aria-label={said.moves}>
      <header>
        <Segments name={said.moves} value={tab} choices={[{ value: 'moves', name: said.moves }, { value: 'layers', name: said.layers }]} onPick={setTab} />
      </header>
      <div ref={body} className="panel-body" inert={busy}>
        {opened.rights.keep && <p className="note" role="status">{copy.livliv.errors[opened.rights.keep]}</p>}
        {tab === 'moves' ? <Moves {...part} /> : <Layers {...part} layer={layer} onLayer={onLayer} onPicture={onPicture} onWrong={onWrong} />}
        <Terms about={opened.file.about} compact />
      </div>
    </aside>
  )
}

function Moves({ opened: { file: { model } }, edited: { now }, onEdit }: { opened: Opened, edited: Edited, onEdit: Edit }) {
  // Hair is under its own word above.
  const chains = (model.rig?.chains ?? []).flatMap(({ id }) => {
    const of = model.layers.filter(({ bones }) => bones?.includes(id))
    if (of.length === 0 || of.some(({ group }) => group.startsWith('hair'))) return []
    return [{ id, name: of[0].bones!.length > 1 ? `${layerName(of[0], model)} ${of[0].bones!.indexOf(id) + 1}` : layerName(of[0], model) }]
  })
  const [picked, setPicked] = useState('')
  const chain = chains.find(({ id }) => id === picked)?.id ?? chains[0]?.id
  const slots = togglesOf(model)
  const most = mostFelt(model.tuning)
  const swing = (name: Swing, percent: number) => onEdit(edited => {
    const { swings } = edited.now
    const of = put(swings[chain] ?? {}, name, percent / PERCENT, 1)
    return changed(edited, { swings: Object.keys(of).length > 0 ? { ...swings, [chain]: of } : put(swings, chain, undefined as never, undefined as never) }, `swing ${chain} ${name}`)
  })
  return (
    <>
      <Field name={words.livlivFeel}>
        {FEELS.filter(name => most[name] > 0).map(name => (
          <Slider key={name} name={words.livlivFeels[name]} value={Math.round(Math.min(now.feel[name] ?? 1, most[name]) * PERCENT)} min={0} max={Math.round(most[name] * PERCENT)} middle={PERCENT}
            onChange={percent => onEdit(edited => changed(edited, { feel: put(edited.now.feel, name, percent / PERCENT, 1) }, `feel ${name}`))} />
        ))}
      </Field>
      {slots.length > 0 && (
        <Field name={said.worn}>
          <ToggleChoices slots={slots} states={statesOf(slots, now.worn)} onSet={patch => onEdit(edited => changed(edited, { worn: nextToggles(slots, edited.now.worn, patch) ?? {} }))} />
        </Field>
      )}
      {chain && (
        <Field name={said.swing}>
          {chains.length > 1 && <Select name={said.swingOf} value={chain} onChange={setPicked}>{chains.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</Select>}
          {SWINGS.map(name => (
            <Slider key={name} name={said.swings[name]} value={Math.round((now.swings[chain]?.[name] ?? 1) * PERCENT)} min={0} max={FEEL_MOST * PERCENT} middle onChange={percent => swing(name, percent)} />
          ))}
        </Field>
      )}
    </>
  )
}

function Layers({ opened, edited: { now }, layer, onLayer, onEdit, onPicture, onWrong }: { opened: Opened, edited: Edited, layer: string | null, onLayer: (id: string) => void, onEdit: Edit, onPicture: (path: string) => Promise<Uint8Array>, onWrong: (error: unknown) => void }) {
  const { file: { model }, rights } = opened
  const ids = now.order ?? model.layers.map(({ id }) => id)
  const chosen = model.layers.find(({ id }) => id === layer)
  const hide = (id: string) => onEdit(edited => {
    const { hidden } = edited.now
    return changed(edited, { hidden: hidden.includes(id) ? hidden.filter(each => each !== id) : [...hidden, id] })
  })
  const move = (by: 1 | -1) => onEdit(edited => {
    const next = [...ids]
    const at = next.indexOf(layer!)
    if (next[at + by] === undefined) return edited
    ;[next[at], next[at + by]] = [next[at + by], next[at]]
    return changed(edited, { order: next.every((id, index) => id === model.layers[index].id) ? null : next })
  })
  const shade = (more: Partial<Shade>) => onEdit(edited => {
    const next = { ...PLAIN, ...edited.now.shades[layer!], ...more }
    return changed(edited, { shades: Object.values(next).some(Boolean) ? { ...edited.now.shades, [layer!]: next } : put(edited.now.shades, layer!, PLAIN, PLAIN) }, `shade ${layer}`)
  })
  const replace = async () => {
    const path = await open({ filters: [{ name: 'PNG', extensions: ['png'] }] })
    if (typeof path !== 'string') return
    const picture = await onPicture(path)
    onEdit(edited => changed(edited, { pictures: { ...edited.now.pictures, [layer!]: picture } }))
  }
  const { hue, saturation, lightness } = now.shades[layer ?? ''] ?? PLAIN
  return (
    <>
      <LayerList opened={opened} now={now} gone={hiddenIn(model, now.hidden)} chosen={layer} onChoose={onLayer} onHide={hide} />
      {chosen && (
        <Field
          name={layerName(chosen, model)}
          aside={(
            <span className="layer-order">
              <IconButton icon="before" name={said.forward} disabled={ids.at(-1) === layer} onClick={() => move(1)} />
              <IconButton icon="after" name={said.backward} disabled={ids[0] === layer} onClick={() => move(-1)} />
            </span>
          )}
        >
          <Slider name={said.depth} value={Math.round((now.depths[chosen.id] ?? chosen.depth ?? 0) * PERCENT)} min={-DEEPEST * PERCENT} max={DEEPEST * PERCENT} middle
            onChange={value => onEdit(edited => changed(edited, { depths: put(edited.now.depths, chosen.id, value / PERCENT, chosen.depth ?? 0) }, `depth ${chosen.id}`))} />
          {rights.pixels
            ? rights.pixels !== rights.keep && <p className="hint layer-locked"><Icon name="lock" size={14} />{copy.livliv.errors[rights.pixels]}</p>
            : (
                <>
                  <Slider name={copy.hue} value={hue} min={-180} max={180} middle onChange={hue => shade({ hue })} />
                  <Slider name={copy.saturation} value={saturation} min={-100} max={100} middle onChange={saturation => shade({ saturation })} />
                  <Slider name={copy.lightness} value={lightness} min={-100} max={100} middle onChange={lightness => shade({ lightness })} />
                  <Button tip={said.replaceHow} tipAt="above" onClick={() => void replace().catch(onWrong)}>{said.replace}</Button>
                </>
              )}
        </Field>
      )}
    </>
  )
}
