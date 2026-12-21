// The figures opened on this computer, those on the site connected to, and the versions of the one open.

import type { Figure } from './host'
import type { SiteState } from './site'
import { Button, Link } from './controls'
import { copy } from './copy'
import { current, shownIndex } from './host'
import { portraitOf } from './portraits'
import { nameOf, placeOf, siteError, versionName } from './site'

export function Library({ figures, site, opened, hasDraft, busy, onOpen, onShow, onVersion, onSite, onRefresh }: {
  figures: Figure[]
  site: SiteState
  opened: Figure | null
  hasDraft: (figure: Figure) => boolean
  busy: boolean
  onOpen: () => void
  onShow: (figure: Figure) => void
  onVersion: (id: string) => void
  /** Opens the sheet to connect to a site or leave it. */
  onSite: () => void
  onRefresh: () => void
}) {
  const row = (figure: Figure, ...said: (string | false)[]) => {
    const about = [...said, hasDraft(figure) && copy.hasDraft].filter(Boolean).join(' · ')
    const portrait = portraitOf(current(figure))
    return (
      <li key={figure.key}>
        <button type="button" className="row" aria-pressed={figure.key === opened?.key} disabled={busy} onClick={() => onShow(figure)}>
          <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden />
          <span className="name">
            {nameOf(figure)}
            {about && <small>{about}</small>}
          </span>
        </button>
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
          {figures.length === 0
            ? <p className="hint">{copy.figuresEmpty}</p>
            : <ul>{figures.map(figure => row(figure, copy.versionCount(figure.versions.length)))}</ul>}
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
