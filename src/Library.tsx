// The figures opened on this computer, and the versions of the one open.

import type { Figure } from './host'
import { Button, Link } from './controls'
import { copy } from './copy'
import { current, shownIndex } from './host'
import { portraitOf } from './portraits'

export function Library({ figures, opened, hasDraft, busy, onOpen, onShow, onVersion }: {
  figures: Figure[]
  opened: Figure | null
  hasDraft: (figure: Figure) => boolean
  busy: boolean
  onOpen: () => void
  onShow: (figure: Figure) => void
  onVersion: (id: string) => void
}) {
  return (
    <aside className="library" aria-label={copy.figures}>
      <header>
        <h2>{copy.figures}</h2>
        <Button tip={copy.openTip} command="open" tipAt="start" disabled={busy} onClick={onOpen}>{copy.open}</Button>
      </header>
      {figures.length === 0
        ? <p className="hint" style={{ padding: '0 4px' }}>{copy.figuresEmpty}</p>
        : (
            <ul>
              {figures.map(figure => {
                const portrait = portraitOf(current(figure))
                return (
                  <li key={figure.key}>
                    <button type="button" className="row" aria-pressed={figure.key === opened?.key} disabled={busy} onClick={() => onShow(figure)}>
                      <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden />
                      <span className="name">
                        {figure.name}
                        <small>{copy.versionCount(figure.versions.length)}{hasDraft(figure) ? copy.hasDraft : ''}</small>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
      {opened && (
        <section className="versions">
          <h2>{copy.versions(opened.name)}</h2>
          <ul>
            {opened.versions.map((id, index) => (
              <li key={id}>
                {copy.versionLabel(index + 1)}
                {index === shownIndex(opened) ? <span className="hint">{copy.versionNow}</span> : <Link disabled={busy} onClick={() => onVersion(id)}>{copy.useVersion}</Link>}
              </li>
            )).reverse()}
          </ul>
        </section>
      )}
    </aside>
  )
}
