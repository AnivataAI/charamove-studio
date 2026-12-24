// The figures opened on this computer, those on the site connected to, and the versions of the one open.

import type { Figure } from './host'
import type { SiteState } from './site'
import { useRef, useState } from 'react'
import { Button, IconButton, Link } from './controls'
import { copy } from './copy'
import { current, shownIndex } from './host'
import { portraitOf } from './portraits'
import { nameOf, placeOf, siteError, versionName } from './site'

export function Library({ figures, site, opened, hasDraft, busy, onOpen, onShow, onVersion, onRename, onAside, onSite, onRefresh }: {
  /** Those on this computer, the ones taken off the list too. */
  figures: Figure[]
  site: SiteState
  opened: Figure | null
  hasDraft: (figure: Figure) => boolean
  busy: boolean
  onOpen: () => void
  onShow: (figure: Figure) => void
  onVersion: (id: string) => void
  onRename: (figure: Figure, name: string) => void
  /** Takes a figure off the list, or puts it back. */
  onAside: (figure: Figure, aside: boolean) => void
  /** Opens the sheet to connect to a site or leave it. */
  onSite: () => void
  onRefresh: () => void
}) {
  /** The figure whose name or place in the list is being changed. */
  const [changing, setChanging] = useState<{ key: string, naming: boolean } | null>(null)
  const [asideShown, setAsideShown] = useState(false)
  const listed = figures.filter(figure => !figure.aside)
  const aside = figures.filter(figure => figure.aside)
  const row = (figure: Figure, ...said: (string | false)[]) => {
    const about = [...said, hasDraft(figure) && copy.hasDraft].filter(Boolean).join(' · ')
    const portrait = portraitOf(current(figure))
    const picture = <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden />
    const change = changing?.key === figure.key ? changing : null
    if (change?.naming) {
      return (
        <li key={figure.key}>
          <div className="row chosen">
            {picture}
            <NameInput value={figure.name} busy={busy} onDone={name => {
              setChanging(null)
              if (name !== null && name !== figure.name) onRename(figure, name)
            }} />
          </div>
        </li>
      )
    }
    const turnMore = () => setChanging(change ? null : { key: figure.key, naming: false })
    return (
      <li
        key={figure.key}
        className={figure.site ? undefined : 'own'}
        onContextMenu={figure.site || busy ? undefined : event => {
          event.preventDefault()
          turnMore()
        }}
      >
        <button type="button" className="row" aria-pressed={figure.key === opened?.key} disabled={busy} onClick={() => onShow(figure)}>
          {picture}
          <span className="name">
            {nameOf(figure)}
            {about && <small>{about}</small>}
          </span>
        </button>
        {!figure.site && <IconButton icon="more" name={copy.figureMore(nameOf(figure))} pressed={change !== null} disabled={busy} onClick={turnMore} />}
        {change && (
          <div className="about">
            <Link disabled={busy} onClick={() => setChanging({ key: figure.key, naming: true })}>{copy.figureRename}</Link>
            <Link disabled={busy} onClick={() => { setChanging(null); onAside(figure, true) }}>{copy.figureAside}</Link>
          </div>
        )}
      </li>
    )
  }
  return (
    <aside className="library" aria-label={copy.figures}>
      <header>
        <h2>{copy.figures}</h2>
        <Button tip={copy.openTip} command="open" tipAt="start" disabled={busy} onClick={onOpen}>{copy.open}</Button>
      </header>
      <div className="lists">
        {site.state !== 'none' && (
          <section aria-label={copy.site}>
            <header>
              <h3>{placeOf(site.state === 'there' ? site.shown.url : site.address)}</h3>
              {site.state === 'there' && <Link disabled={busy} onClick={onRefresh}>{copy.siteRefresh}</Link>}
              <Link disabled={busy} onClick={onSite}>{copy.siteManage}</Link>
            </header>
            {site.state === 'looking' && <p className="hint" role="status">{copy.siteLooking}</p>}
            {site.state === 'failed' && (
              <>
                <p className="hint" role="status">{siteError(site.why) ?? site.why}</p>
                {site.why === 'site-removed'
                  ? <Link disabled={busy} onClick={onSite}>{copy.siteReconnect}</Link>
                  : <Link disabled={busy} onClick={onRefresh}>{copy.siteAgain}</Link>}
              </>
            )}
            {site.state === 'there' && (site.shown.figures.length === 0
              ? <p className="hint">{copy.siteEmpty}</p>
              : <ul>{site.shown.figures.map(figure => row(figure, figure.name !== '' && copy.siteKinds[figure.site!.kind], figure.site!.worn && copy.siteWorn))}</ul>)}
          </section>
        )}
        <section aria-label={copy.here}>
          {site.state !== 'none' && <header><h3>{copy.here}</h3></header>}
          {listed.length === 0
            ? <p className="hint">{copy.figuresEmpty}</p>
            : <ul>{listed.map(figure => row(figure, copy.versionCount(figure.versions.length)))}</ul>}
          {aside.length > 0 && <Link expanded={asideShown} onClick={() => setAsideShown(!asideShown)}>{copy.figuresAside(aside.length)}</Link>}
          {aside.length > 0 && asideShown && (
            <>
              <p className="hint">{copy.figuresAsideHow}</p>
              <ul className="aside">
                {aside.map(figure => (
                  <li key={figure.key}>
                    <span title={figure.name}>{figure.name}</span>
                    <Link name={copy.setTo(figure.name, copy.figureBack)} disabled={busy} onClick={() => onAside(figure, false)}>{copy.figureBack}</Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
      {site.state === 'none' && (
        <section className="connect">
          <p className="hint">{copy.siteNone}</p>
          <Button wide disabled={busy} onClick={onSite}>{copy.siteConnectOpen}</Button>
        </section>
      )}
      {opened && (
        <section className="versions">
          <h2>{copy.versions(nameOf(opened))}</h2>
          <ul>
            {opened.versions.map((id, index) => (
              <li key={id}>
                {versionName(opened, index)}
                {index === shownIndex(opened) ? <span className="hint">{opened.site ? copy.versionWorn : copy.versionNow}</span> : <Link disabled={busy} onClick={() => onVersion(id)}>{copy.useVersion}</Link>}
              </li>
            )).reverse()}
          </ul>
        </section>
      )}
    </aside>
  )
}

/** A figure's name being written over: Return or leaving it takes it, Escape gives it up (null); it waits while the page is busy. */
function NameInput({ value, busy, onDone }: { value: string, busy: boolean, onDone: (name: string | null) => void }) {
  const givenUp = useRef(false)
  return (
    <input
      className="input"
      defaultValue={value}
      maxLength={64}
      aria-label={copy.figureName}
      autoFocus
      onFocus={event => event.currentTarget.select()}
      onKeyDown={event => {
        // Keys while a word is being chosen in an input method are the input method's.
        if (event.nativeEvent.isComposing || event.keyCode === 229) return
        if (event.key !== 'Escape' && event.key !== 'Enter') return
        // The tool in hand has uses of its own for these.
        event.nativeEvent.stopPropagation()
        if (busy) return
        givenUp.current = event.key === 'Escape'
        event.currentTarget.blur()
      }}
      onBlur={event => !busy && onDone(givenUp.current ? null : event.currentTarget.value.trim() || null)}
    />
  )
}
