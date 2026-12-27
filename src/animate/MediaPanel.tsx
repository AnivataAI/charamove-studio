// The films, actions and dialogues there are, to open one or begin another. What the open one is made
// of is at the right (SourcePanel.tsx).

import type { Figure } from '../host'
import type { SiteState } from '../site'
import type { Bench, BenchState } from './bench'
import type { Film } from './document'
import type { ReadyAction } from './readyActions'
import { useRef, useState } from 'react'
import { Button, IconButton, Segments } from '../controls'
import { copy } from '../copy'
import { menuAt } from '../Menu'
import { words } from './copy'
import { DIALOGUE } from './lines'
import { BLANK } from './readyActions'

export interface Known {
  figures: readonly Figure[]
  site: SiteState
}

/** Films, actions for a game, or lines of dialogue for one. */
export type Kind = 'film' | 'action' | 'lines'
export const kindOf = ({ action }: Film): Kind => (action?.lines ? 'lines' : action ? 'action' : 'film')

/** A name for a new film that none of `films` has. */
export function untitled(films: BenchState['films']): string {
  let number = films.filter(({ action }) => !action).length + 1
  while (films.some(({ name }) => name === words.untitled(number))) number += 1
  return words.untitled(number)
}

export function MediaPanel({ bench, state, film, kind, onKind, onSave, onOpenFile, onAct, onError }: {
  bench: Bench
  state: BenchState
  film: Film | null
  /** Which of the three are listed. */
  kind: Kind
  onKind: (kind: Kind) => void
  onSave: (id: string) => void
  onOpenFile: () => void
  /** Begins an action from this one. */
  onAct: (action: ReadyAction) => void
  onError: (error: unknown) => void
}) {
  const [renaming, setRenaming] = useState(false)
  const kept = state.films.filter(({ action, lines }) => (lines ? 'lines' : action ? 'action' : 'film') === kind)
  // Lines just begun are written once something of them is changed; till then they are there as the others are.
  const begun = film?.action?.lines && kind === 'lines' && !kept.some(({ id }) => id === film.id) ? [{ id: film.id, name: film.name }] : []
  const listed = [...begun, ...kept]
  const openFilm = (id: string) => void bench.open(id).then(lost => { if (lost > 0) onError(words.lost(lost)) }, onError)
  const create = () => { if (kind !== 'film') onAct(kind === 'action' ? BLANK : DIALOGUE); else bench.create(untitled(state.films)).catch(onError) }
  return (
    <aside className="library film-media" aria-label={words.films} onContextMenu={event => menuAt(event, [{ name: words.newFilm, disabled: state.exporting !== null, run: create }, { name: words.openFilm, disabled: state.exporting !== null, run: onOpenFile }], event.currentTarget)}>
      <header>
        <h2>{words.films}</h2>
        <div className="actions">
          <Button quiet disabled={state.exporting !== null} onClick={onOpenFile}>{words.openFilm}</Button>
          <Button tipAt="start" disabled={state.exporting !== null} onClick={create}>{words.newFilm}</Button>
        </div>
      </header>
      <div className="lists">
        <Segments name={words.films} value={kind} choices={[{ value: 'film', name: words.filmsOnly }, { value: 'action', name: words.action }, { value: 'lines', name: words.lines }]} onPick={onKind} />
        {listed.length === 0
          ? <p className="hint">{kind === 'action' ? words.actionsEmpty : kind === 'lines' ? words.linesEmpty : words.filmsEmpty}</p>
          : (
              <ul className="films">
                {listed.map(({ id, name }) => (
                  <li key={id} onContextMenu={event => menuAt(event, [id === film?.id ? { name: copy.figureRename, run: () => setRenaming(true) } : { name: copy.menuOpen, disabled: state.exporting !== null, run: () => openFilm(id) }, { name: words.saveFilm, disabled: state.exporting !== null, run: () => onSave(id) }], event.currentTarget)}>
                    {id === film?.id && renaming
                      ? <FilmName value={film.name} onDone={name => {
                          setRenaming(false)
                          if (name && name !== film.name) bench.perform([{ do: 'film', set: { name } }], 'name')
                        }} />
                      : (
                          <button
                            type="button"
                            className="row"
                            aria-pressed={id === film?.id}
                            disabled={state.exporting !== null}
                            onClick={() => openFilm(id)}
                            onDoubleClick={() => { if (id === film?.id) setRenaming(true) }}
                          >
                            <span className="name">{id === film?.id ? film.name : name}</span>
                          </button>
                        )}
                    {id === film?.id && !renaming && <IconButton icon="rename" name={copy.figureRename} onClick={() => setRenaming(true)} />}
                  </li>
                ))}
              </ul>
            )}
      </div>
    </aside>
  )
}

function FilmName({ value, onDone }: { value: string, onDone: (name: string | null) => void }) {
  const givenUp = useRef(false)
  return (
    <input
      className="input"
      defaultValue={value}
      maxLength={200}
      aria-label={words.filmName}
      autoFocus
      onFocus={event => event.currentTarget.select()}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing || event.keyCode === 229 || (event.key !== 'Escape' && event.key !== 'Enter')) return
        event.nativeEvent.stopPropagation()
        givenUp.current = event.key === 'Escape'
        event.currentTarget.blur()
      }}
      onBlur={event => onDone(givenUp.current ? null : event.currentTarget.value.trim() || null)}
    />
  )
}
