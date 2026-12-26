// The versions of the figure open, beside the bar at the stage's foot: a button that opens the list of
// them, newest first, each with what it changed; any of them can be shown again or held against another.

import type { Draft, PieceRow } from './edits'
import type { Figure, StudioHost } from './host'
import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Link, Tip } from './controls'
import { copy, language } from './copy'
import { summaryOf } from './differenceWords'
import { draftFrom } from './edits'
import { shownIndex } from './host'
import { Icon } from './Icon'
import { menuAt } from './Menu'
import { portraitOf } from './portraits'
import { versionName } from './site'
import { piecesOf, readVersion } from './versionRead'

/** One to be held against another: a version, or the draft with its changes not saved. */
export type Side = string | 'draft'

/** What is said of a version when it changed nothing that can be told, or cannot be read. */
const NOTHING = ''

export function VersionList({ host, figure, base, rows, saved, draft, dirty, busy, open, onOpen, onUse, onCompare, beside }: {
  host: StudioHost
  figure: Figure
  /** The package the figure open is changed on, and its pieces as they are called there. */
  base: string
  rows: readonly PieceRow[]
  saved: Draft
  draft: Draft
  dirty: boolean
  busy: boolean
  open: boolean
  onOpen: (open: boolean) => void
  onUse: (id: string) => void
  onCompare: (a: Side, b: Side) => void
  /** Beside its button, in the same bar. */
  beside?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const told = useRef(onOpen)
  told.current = onOpen
  useEffect(() => {
    if (!open) return
    const press = (event: Event) => { if (event.target instanceof Node && !box.current?.contains(event.target)) told.current(false) }
    window.addEventListener('pointerdown', press, true)
    return () => window.removeEventListener('pointerdown', press, true)
  }, [open])

  const { versions } = figure
  /** What each version changed, by its id. */
  const [changed, setChanged] = useState<Record<string, string>>({})
  const [times, setTimes] = useState<(number | null)[]>([])
  useEffect(() => {
    if (!open) return
    let current = true
    setTimes([])
    if (!figure.site) host.versionTimes(figure.key).then(times => { if (current) setTimes(times) }, () => {})
    void (async () => {
      setChanged({})
      for (let index = versions.length - 1; index > 0 && current; index -= 1) {
        const said = await changesOf(host, figure.key, versions[index - 1], versions[index])
        if (current) setChanged(all => ({ ...all, [versions[index]]: said }))
      }
    })()
    return () => { current = false }
  }, [host, open, figure.key, figure.site, versions, language])

  const at = shownIndex(figure)
  const row = (id: string, name: string, tag: string | null, about: string | undefined, time: string | null, does: { use?: () => void, compare?: () => void }) => {
    const portrait = portraitOf(id)
    return (
      <li key={id} onContextMenu={event => menuAt(event, busy ? [] : [does.use && { name: copy.useVersion, run: does.use }, does.compare && { name: copy.versionCompare, run: does.compare }], event.currentTarget)}>
        <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden />
        <div>
          <span className="head"><b>{name}</b>{tag && <span className="tag">{tag}</span>}{time && <small>{time}</small>}</span>
          {about && <p title={about}>{about}</p>}
        </div>
        {does.compare && <Link name={copy.setTo(name, copy.versionCompare)} disabled={busy} onClick={does.compare}>{copy.versionCompare}</Link>}
        {does.use && <Link name={copy.setTo(name, copy.useVersion)} disabled={busy} onClick={does.use}>{copy.useVersion}</Link>}
      </li>
    )
  }
  const shown = versions[at]
  const compare = (a: Side, b: Side) => () => { onOpen(false); onCompare(a, b) }
  const timeOf = (time: number | null | undefined) => (time ? new Date(time).toLocaleString(language, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : null)
  return (
    <div className="history" ref={box} onKeyDown={event => { if (open && event.key === 'Escape') { event.stopPropagation(); onOpen(false); opener.current?.focus() } }}>
      {open && (
        <section className="float version-list" aria-label={copy.history}>
          <header><h2>{copy.history}</h2>{versions.length > 1 && <span className="hint">{copy.historySince}</span>}</header>
          <ul>
            {dirty && row('draft', copy.versionUnsaved, null, summaryOf(saved, draft, rows) || undefined, null, { compare: compare(shown, 'draft') })}
            {versions.map((id, index) => row(
              id,
              versionName(figure, index),
              index === at ? (figure.site ? copy.versionWorn : copy.versionNow) : null,
              index === 0 ? copy.versionFirst : changed[id],
              figure.site ? null : timeOf(times[index]),
              {
                compare: versions.length > 1 ? (index === at ? (index > 0 ? compare(versions[index - 1], id) : compare(id, versions[1])) : index < at ? compare(id, shown) : compare(shown, id)) : undefined,
                use: index === at ? undefined : () => onUse(id),
              },
            )).reverse()}
          </ul>
        </section>
      )}
      <div className="float look-bar">
        <button ref={opener} type="button" className="look" aria-expanded={open} onClick={() => onOpen(!open)}>
          <Icon name="history" />
          <em>{copy.history}</em>
          <Tip text={copy.historyTip} at="above" />
        </button>
        {beside}
      </div>
    </div>
  )
}

/** What version `id` of figure `key` changed against `before`, said; nothing when either is not here or was made on another package. */
async function changesOf(host: StudioHost, key: string, before: string, id: string): Promise<string> {
  try {
    const [was, now] = [await readVersion(host, key, before, false), await readVersion(host, key, id, false)]
    if (was.base !== now.base) return NOTHING
    const rows = await piecesOf(host, key, now.base)
    if (!rows) return NOTHING
    return summaryOf(draftFrom(was.record, rows), draftFrom(now.record, rows), rows) || copy.versionSame
  } catch {
    return NOTHING
  }
}
