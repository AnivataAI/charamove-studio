// The studio's one window: the figures on the left, the figure in the middle, its pieces on the
// right. Every change is previewed at once and saved as one edit record on the figure's base.

import type { Draft, Playback, PieceRow, Recolor } from './edits'
import type { Figure, Outcome, StudioHost } from './host'
import { open } from '@tauri-apps/plugin-dialog'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { copy } from './copy'
import { bodyReferences, draftFrom, JOINTS, moved, NO_SHIFT, pieceRows, previewFrom, recordFrom, rowOfLayer, sameDraft, withChange } from './edits'
import { FigureStage } from './FigureStage'
import type { BrushTool } from './Brush'
import { AddedPieces } from './AddedPieces'
import { BrushOverlay, BrushPanel, maskSize } from './Brush'
import { EngineExportPanel } from './EngineExport'
import { JointsOverlay, JointsPanel } from './Joints'
import { bodyOf, hasAnchors, placeMissing, skeletonOf } from './skeleton'
import { useAddedPreview } from './addedPreview'
import { MotionField, movesAs } from './MotionField'
import { PieceThumb } from './PieceThumb'
import { current, shownIndex } from './host'

/** A package as the page holds it. */
interface Loaded {
  id: string
  manifest: Record<string, unknown>
  playback: Playback
  atlasUrl: string
}

interface Open {
  figure: Figure
  shown: Loaded
  /**
   * The package its edits are made on; the shown one when it has none, and when it was edited
   * elsewhere on a package that is not here (then it is shown, not edited).
   */
  base: Loaded
  editable: boolean
}

export function rowName(row: PieceRow): string {
  const name = row.label ?? copy.roles[row.role]
  return row.ordinal === undefined ? name : `${name} ${row.ordinal}`
}

/** Where an unsaved draft of a figure is kept on this computer, by the package it is made on. */
function draftKey(figure: Figure, base: string): string {
  return `studio-draft:${figure.key}:${base}`
}

/** Joints a kept draft puts elsewhere, those that are joints at points. */
function keptJoints(joints: unknown): Pick<Draft, 'joints'> {
  if (typeof joints !== 'object' || joints === null) return {}
  const found = Object.entries(joints).filter(([name, point]) =>
    JOINTS.includes(name) && Array.isArray(point) && point.length === 2 && point.every(value => typeof value === 'number' && Number.isFinite(value)))
  return found.length > 0 ? { joints: Object.fromEntries(found) as Record<string, [number, number]> } : {}
}

/** Pixels a kept draft moves, those that read as an `assign` step's fields. */
function keptAssigned(assigned: unknown): Pick<Draft, 'assigned'> {
  if (!Array.isArray(assigned)) return {}
  const text = (value: unknown) => typeof value === 'string' && value.length > 0
  const found = assigned.filter(each => typeof each === 'object' && each !== null && text(each.target) && text(each.from) && text(each.mask) &&
    Number.isFinite(each.x) && Number.isFinite(each.y) && (each.label === undefined || typeof each.label === 'string') &&
    (each.mount === undefined || typeof each.mount === 'string'))
  return found.length > 0 ? { assigned: found } : {}
}

/** The draft left unsaved last time, kept only for pieces still there. */
function leftDraft(figure: Figure, base: string, rows: readonly PieceRow[]): Draft | null {
  try {
    const kept = JSON.parse(localStorage.getItem(draftKey(figure, base)) ?? 'null') as Draft | null
    if (!kept || typeof kept.changes !== 'object' || !Array.isArray(kept.unmatched)) return null
    const targets = new Set(rows.map(row => row.target))
    const draft: Draft = {
      changes: Object.fromEntries(Object.entries(kept.changes).filter(([target]) => targets.has(target))),
      ...(Array.isArray(kept.added) && kept.added.length > 0 ? { added: kept.added } : {}),
      ...keptAssigned(kept.assigned),
      ...keptJoints(kept.joints),
      unmatched: kept.unmatched,
    }
    // Whatever was kept must still make a record; a draft that does not is dropped.
    recordFrom(draft, rows, '')
    return draft
  } catch {
    return null
  }
}

async function load(host: StudioHost, id: string): Promise<Loaded> {
  const [manifest, atlas] = await Promise.allSettled([host.manifest(id), host.atlasUrl(id)])
  if (manifest.status === 'rejected') {
    if (atlas.status === 'fulfilled') URL.revokeObjectURL(atlas.value)
    throw manifest.reason
  }
  if (atlas.status === 'rejected') throw atlas.reason
  return { id, manifest: manifest.value, playback: manifest.value.anime25dPlayback as Playback, atlasUrl: atlas.value }
}

export function App({ host }: { host: StudioHost }) {
  const [figures, setFigures] = useState<Figure[]>([])
  const [opened, setOpened] = useState<Open | null>(null)
  const [draft, setDraft] = useState<Draft>({ changes: {}, unmatched: [] })
  const [showing, setShowing] = useState<'saved' | 'draft' | 'trial'>('saved')
  /** The package a trial made, while it is shown. */
  const [trial, setTrial] = useState<Loaded | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [headYaw, setHeadYaw] = useState(0)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [trying, setTrying] = useState(false)
  const [notes, setNotes] = useState<string[]>([])
  /** The ownership brush, while it is out. */
  const [brushTool, setBrushTool] = useState<BrushTool | null>(null)
  const brushMask = useRef<HTMLCanvasElement>(null)
  const [painted, setPainted] = useState(0)
  /** Whether the skeleton's joints are shown to be put right. */
  const [jointsOpen, setJointsOpen] = useState(false)
  const [engineExportOpen, setEngineExportOpen] = useState(false)
  const [exportBusy, setExportBusy] = useState(false)
  /** A picture or a piece of another figure is being fetched for this one: nothing else until it is in. */
  const [fetching, setFetching] = useState(false)
  const uiBusy = busy || exportBusy || fetching

  const fail = useCallback((error: unknown) => setNotes([copy.failed(error instanceof Error ? error.message : String(error))]), [])

  useEffect(() => { host.figures().then(setFigures, fail) }, [host, fail])

  useEffect(() => () => { if (trial) URL.revokeObjectURL(trial.atlasUrl) }, [trial])

  // Every opening loads its own atlases; they go when another is opened or the window closes.
  useEffect(() => () => {
    for (const url of new Set([opened?.shown.atlasUrl, opened?.base.atlasUrl])) if (url) URL.revokeObjectURL(url)
  }, [opened])

  const rows = useMemo(() => (opened ? pieceRows(opened.base.playback) : []), [opened])
  const skeleton = useMemo(() => (opened ? skeletonOf(opened.base.playback) : {}), [opened])

  /** Puts joint `name` at `point`, or back where the package has it (null). */
  const putJoint = useCallback((name: string, point: [number, number] | null) => {
    edits.current += 1
    setTrial(null)
    setDraft(draft => {
      const joints = { ...draft.joints }
      if (point) joints[name] = point
      else delete joints[name]
      return { ...draft, joints: Object.keys(joints).length > 0 ? joints : undefined }
    })
  }, [])
  const savedRecord = opened?.shown.playback.editRecord

  /** Shows `figure`; `resume`: with the draft left unsaved on it, when it is opened (not when its version changes). */
  const show = useCallback(async (figure: Figure, resume = false) => {
    const id = current(figure)
    const baseId = await host.editBase(id)
    const shown = await load(host, id)
    let base = shown
    if (baseId !== null && baseId !== id) {
      try {
        base = await load(host, baseId)
      } catch (error) {
        URL.revokeObjectURL(shown.atlasUrl)
        throw error
      }
    }
    setOpened({ figure, shown, base, editable: baseId !== null })
    setTrial(null)
    setBrushTool(null)
    setPainted(0)
    setJointsOpen(false)
    setEngineExportOpen(false)
    const baseRows = pieceRows(base.playback)
    const saved = draftFrom(shown.playback.editRecord, baseRows)
    let left = resume && baseId !== null ? leftDraft(figure, base.id, baseRows) : null
    let unsaved = false
    try {
      unsaved = left !== null && !sameDraft(left, saved, baseRows)
    } catch {
      left = null
    }
    setDraft(unsaved && left ? left : saved)
    setShowing(unsaved ? 'draft' : 'saved')
    setNotes(unsaved ? [copy.draftLeft] : [])
  }, [host])

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }, [fail])

  const openPackage = () => run(async () => {
    const path = await open({ directory: true, title: copy.openHint })
    if (typeof path !== 'string') return
    const figure = await host.importPackage(path)
    setFigures(await host.figures())
    setNotes([])
    await show(figure, true)
  })

  /** Counts the draft's changes, so a trial finished after another change is dropped. */
  const edits = useRef(0)

  const change = (target: string, next: Draft['changes'][string] | undefined) => {
    edits.current += 1
    setDraft(draft => withChange(draft, target, next))
    setShowing('draft')
    setTrial(null)
  }

  const sourceMasterAssetId = opened?.base.manifest.sourceMasterAssetId
  const record = opened && typeof sourceMasterAssetId === 'string' ? recordFrom(draft, rows, sourceMasterAssetId) : null
  const dirty = record !== null && !sameDraft(draftFrom(savedRecord, rows), draft, rows)

  // An unsaved draft stays on this computer until it is saved or discarded.
  useEffect(() => {
    if (!opened?.editable) return
    const key = draftKey(opened.figure, opened.base.id)
    try {
      if (dirty) localStorage.setItem(key, JSON.stringify(draft))
      else localStorage.removeItem(key)
    } catch {
      // Storage full or off: the draft lives only while the window is open.
    }
  }, [opened, draft, dirty])

  const save = () => run(async () => {
    if (!opened || !record) return
    setSaving(true)
    const saved = await host.save(opened.figure.key, record).finally(() => setSaving(false))
    setFigures(await host.figures())
    await show(saved.figure)
    setNotes(skips(saved.outcomes, record.steps.map(step => step.target)))
  })

  const tryIt = () => run(async () => {
    if (!opened || !record) return
    const made = edits.current
    setTrying(true)
    try {
      const tried = await host.tryEdits(opened.figure.key, record)
      const loaded = await load(host, tried.id)
      if (made !== edits.current) {
        URL.revokeObjectURL(loaded.atlasUrl)
        return
      }
      setTrial(loaded)
      setShowing('trial')
      setNotes(skips(tried.outcomes, record.steps.map(step => step.target)))
    } finally {
      setTrying(false)
    }
  })

  const useVersion = (id: string) => run(async () => {
    if (!opened) return
    await show(await host.useVersion(opened.figure.key, id))
    setFigures(await host.figures())
  })

  const skips = (outcomes: Outcome[], targets: string[]) => outcomes.flatMap((outcome, index) => {
    if (outcome.status !== 'skipped') return []
    const row = rows.find(row => row.target === targets[index])
    return [copy.skipped(row ? rowName(row) : targets[index], copy.reasons[outcome.reason] ?? outcome.reason)]
  })

  const discard = () => {
    if (!opened) return
    setDraft(draftFrom(savedRecord, rows))
    setShowing('saved')
    setTrial(null)
    setNotes([])
  }

  const stepBack = () => run(async () => {
    if (!opened) return
    await show(await host.stepBack(opened.figure.key))
    setFigures(await host.figures())
  })

  const exportPackage = () => run(async () => {
    if (!opened) return
    const dir = await open({ directory: true })
    if (typeof dir !== 'string') return
    setNotes([copy.exported(await host.exportPackage(opened.shown.id, dir, opened.figure.name))])
  })

  const stagePackage = opened ? (showing === 'trial' && trial ? trial : showing === 'draft' ? opened.base : opened.shown) : null
  const additions = useAddedPreview(host, draft.added, fail)
  const preview = useMemo(() => {
    const drafted = previewFrom(draft, rows, selected)
    return showing === 'draft' ? { ...drafted, added: additions } : { selected: drafted.selected }
  }, [draft, rows, selected, showing, additions])
  const pickable = useCallback((layer: string) => rowOfLayer(rows, layer) !== undefined, [rows])

  const chosen = rows.find(row => row.target === selected) ?? null
  const references = chosen && opened
    ? [
        ...rows.filter(row => row.target !== chosen.target).map(row => ({ target: row.target, name: rowName(row) })),
        ...bodyReferences(opened.base.playback).map(name => ({ target: name, name: copy.hair[name] ?? name })),
      ]
    : []

  return (
    <div className="studio">
      <aside className="figures">
        <button type="button" className="primary" disabled={uiBusy} onClick={openPackage}>{copy.open}</button>
        {figures.length === 0 && <p className="hint">{copy.empty}</p>}
        <ul>
          {figures.map(figure => (
            <li key={figure.key}>
              <button
                type="button"
                className={figure.key === opened?.figure.key ? 'figure chosen' : 'figure'}
                disabled={uiBusy}
                onClick={() => run(() => show(figure, true))}
              >
                {figure.name}
                <span className="versions">{figure.versions.length > 1 ? `v${shownIndex(figure) + 1}/${figure.versions.length}` : ''}</span>
              </button>
              {figure.key === opened?.figure.key && opened.figure.versions.length > 1 && (
                <ol className="version-list" aria-label={copy.versions}>
                  {opened.figure.versions.map((id, index) => {
                    const now = index === shownIndex(opened.figure)
                    return (
                      <li key={`${index}-${id}`}>
                        <button type="button" className="link" disabled={uiBusy || now} title={now ? undefined : copy.useVersion} onClick={() => useVersion(id)}>
                          {copy.versionLabel(index + 1)}{now ? ` · ${copy.versionNow}` : ''}
                        </button>
                      </li>
                    )
                  }).reverse()}
                </ol>
              )}
            </li>
          ))}
        </ul>
      </aside>

      <main className="stage">
        {stagePackage && (
          <FigureStage
            key={stagePackage.id}
            manifest={stagePackage.manifest}
            atlasUrl={stagePackage.atlasUrl}
            preview={preview}
            headYaw={headYaw}
            pickable={pickable}
            onPick={layer => setSelected(layer === null ? null : rowOfLayer(rows, layer)?.target ?? null)}
            onMoveAddition={showing === 'draft' && opened?.editable && !uiBusy ? (target, x, y) => {
              edits.current += 1
              setTrial(null)
              setDraft(draft => ({
                ...draft,
                added: draft.added?.map(piece => (piece.target === target ? moved(piece, x - piece.x, y - piece.y) : piece)),
              }))
            } : undefined}
            onError={fail}
            // Not taken away while a piece is fetched: what is painted lives in it.
            overlay={brushTool && opened && showing === 'draft' && !busy && !exportBusy
              ? <BrushOverlay mask={brushMask} size={maskSize(opened.base.playback)} tool={brushTool} onPainted={() => setPainted(count => count + 1)} />
              : jointsOpen && opened && showing === 'draft' && !uiBusy
                ? <JointsOverlay size={maskSize(opened.base.playback).exact} at={{ ...skeleton, ...draft.joints }} moved={new Set(Object.keys(draft.joints ?? {}))} onMove={putJoint} />
                : undefined}
          />
        )}
        {opened && (
          <div className="stage-bar">
            <label>
              {copy.turn}
              <input type="range" min={-1} max={1} step={0.01} value={headYaw} disabled={brushTool !== null || jointsOpen || uiBusy} onChange={event => setHeadYaw(Number(event.target.value))} />
            </label>
            <span className="hint">{showing === 'trial' ? copy.showingTrial : showing === 'draft' ? copy.showingDraft : copy.showingSaved}</span>
          </div>
        )}
      </main>

      <aside className="pieces">
        {opened && (
          <>
            <h2>{copy.pieces}</h2>
            {rows.length === 0 && <p className="hint">{copy.noPieces}</p>}
            <ul className="piece-list">
              {rows.map(row => {
                const changed = draft.changes[row.target]
                return (
                  <li key={row.target}>
                    <button
                      type="button"
                      disabled={uiBusy}
                      className={row.target === selected ? 'piece chosen' : 'piece'}
                      onClick={() => setSelected(row.target === selected ? null : row.target)}
                    >
                      <PieceThumb playback={opened.base.playback} atlasUrl={opened.base.atlasUrl} layers={row.layers} recolor={changed?.recolor} removed={changed?.removed} />
                      <span className="piece-text">
                        <span className={changed?.removed ? 'name gone' : 'name'}>{rowName(row)}</span>
                        <span className="sub">{movesAs(row, changed?.motion)}</span>
                      </span>
                      {changed?.order && <span className="badge">↕</span>}
                    </button>
                  </li>
                )
              })}
            </ul>

            {!opened.editable && <p className="hint">{copy.editedElsewhere}</p>}

            {chosen && opened.editable && !saving && !trying && !exportBusy && <PieceEditor row={chosen} change={draft.changes[chosen.target]} references={references} onChange={next => change(chosen.target, next)} />}

            {opened.editable && !saving && !trying && !exportBusy && (
              <AddedPieces
                key={`${opened.figure.key} ${opened.base.id}`}
                host={host}
                playback={opened.base.playback}
                figures={figures}
                added={draft.added ?? []}
                references={rows.map(row => ({ target: row.target, name: rowName(row) }))}
                busy={uiBusy}
                onBusy={setFetching}
                onChange={added => {
                  edits.current += 1
                  setDraft(draft => ({ ...draft, added: added.length > 0 ? added : undefined }))
                  setShowing('draft')
                  setTrial(null)
                }}
                onSize={(target, width, height) => setDraft(draft => ({
                  ...draft,
                  added: draft.added?.map(piece => (piece.target === target ? { ...piece, width, height } : piece)),
                }))}
                onError={fail}
              />
            )}

            {opened.editable && !saving && !trying && !exportBusy && (brushTool
              ? (
                  <BrushPanel
                    host={host}
                    playback={opened.base.playback}
                    atlasUrl={opened.base.atlasUrl}
                    rows={rows}
                    taken={[...(draft.added ?? []), ...(draft.assigned ?? [])]}
                    mask={brushMask}
                    painted={painted}
                    tool={brushTool}
                    onTool={setBrushTool}
                    onDone={assigned => {
                      edits.current += 1
                      setDraft(draft => ({ ...draft, assigned: [...(draft.assigned ?? []), assigned] }))
                      setBrushTool(null)
                      setPainted(0)
                      setShowing('draft')
                      setTrial(null)
                    }}
                    onCancel={() => { setBrushTool(null); setPainted(0) }}
                    onError={fail}
                  />
                )
              : (
                  <button
                    type="button"
                    disabled={uiBusy}
                    onClick={() => {
                      // The mask is painted on the figure at rest, as the step places it.
                      setHeadYaw(0)
                      setJointsOpen(false)
                      setBrushTool({ radius: 12, erase: false })
                      setShowing('draft')
                      setTrial(null)
                    }}
                  >
                    {copy.brushStart}
                  </button>
                ))}

            {opened.editable && !saving && !trying && !exportBusy && !brushTool && hasAnchors(opened.base.playback) && (jointsOpen
              ? (
                  <JointsPanel
                    found={skeleton}
                    moved={draft.joints ?? {}}
                    onPlace={name => putJoint(name, placeMissing(name, { ...skeleton, ...draft.joints }, bodyOf(opened.base.playback, maskSize(opened.base.playback).exact)))}
                    onRestore={name => putJoint(name, null)}
                    onClose={() => setJointsOpen(false)}
                  />
                )
              : (
                  <button
                    type="button"
                    disabled={uiBusy}
                    onClick={() => {
                      // The joints are where the figure is at rest.
                      setHeadYaw(0)
                      setJointsOpen(true)
                      setShowing('draft')
                      setTrial(null)
                    }}
                  >
                    {copy.jointsStart(Object.keys(draft.joints ?? {}).length)}
                  </button>
                ))}

            {(draft.assigned ?? []).length > 0 && (
              <section className="added">
                <h3>{copy.assignedTitle}</h3>
                <ul className="assigned">
                  {draft.assigned!.map((assigned, index) => (
                    <li key={`${assigned.target}:${assigned.mask}`} className="row">
                      <span>{assigned.label ?? joinedName(rows, assigned.target)}</span>
                      <button
                        type="button"
                        className="link"
                        disabled={uiBusy}
                        onClick={() => {
                          edits.current += 1
                          setDraft(draft => {
                            const left = (draft.assigned ?? []).filter((_, other) => other !== index)
                            return { ...draft, assigned: left.length > 0 ? left : undefined }
                          })
                          setShowing('draft')
                          setTrial(null)
                        }}
                      >
                        {copy.dropAdded}
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="hint">{copy.assignedLater}</p>
              </section>
            )}

            {draft.unmatched.length > 0 && opened.editable && (
              <p className="hint">
                {copy.unmatched(draft.unmatched.length)}
                <button type="button" className="link" disabled={uiBusy} onClick={() => { setDraft({ ...draft, unmatched: [] }); setShowing('draft') }}>{copy.clearUnmatched}</button>
              </p>
            )}

            <div className="actions">
              <button type="button" className="primary" disabled={uiBusy || !dirty || brushTool !== null} onClick={save}>{saving ? copy.saving : copy.save}</button>
              <button type="button" disabled={uiBusy || !dirty || showing === 'trial' || brushTool !== null} onClick={tryIt}>{trying ? copy.trying : copy.tryIt}</button>
              <button type="button" disabled={uiBusy || !dirty || brushTool !== null} onClick={discard}>{copy.discard}</button>
              <button type="button" disabled={uiBusy || shownIndex(opened.figure) === 0 || brushTool !== null} onClick={stepBack}>{copy.stepBack}</button>
              <button type="button" disabled={uiBusy || brushTool !== null} onClick={exportPackage}>{copy.exportPackage}</button>
              <button type="button" disabled={uiBusy || engineExportOpen || brushTool !== null} onClick={() => setEngineExportOpen(true)}>{copy.engineExport}</button>
            </div>
            {engineExportOpen && (
              <EngineExportPanel
                host={host}
                figure={opened.figure}
                shownId={opened.shown.id}
                manifest={opened.shown.manifest}
                playback={opened.shown.playback}
                atlasUrl={opened.shown.atlasUrl}
                dirty={dirty}
                busy={uiBusy}
                onBusy={setExportBusy}
                onExported={path => setNotes([copy.exported(path)])}
                onError={fail}
                onClose={() => setEngineExportOpen(false)}
              />
            )}
          </>
        )}
        {notes.map(note => <p key={note} className="note">{note}</p>)}
      </aside>
    </div>
  )
}

function PieceEditor({ row, change, references, onChange }: {
  row: PieceRow
  change: Draft['changes'][string] | undefined
  references: { target: string, name: string }[]
  onChange: (next: Draft['changes'][string] | undefined) => void
}) {
  if (row.holdsSkin) return <p className="hint">{copy.holdsSkin}</p>
  const recolor = change?.recolor ?? NO_SHIFT
  const setColor = (key: keyof Recolor, value: number) => onChange({ ...change, recolor: { ...recolor, [key]: value } })
  const order = change?.order
  const place = order === undefined ? '' : 'above' in order ? `above:${order.above}` : `below:${order.below}`
  return (
    <div className="piece-editor">
      <h3>{rowName(row)}</h3>
      <button type="button" onClick={() => onChange({ ...change, removed: !change?.removed })}>
        {change?.removed ? copy.restore : copy.remove}
      </button>
      {!change?.removed && (
        <>
          <fieldset>
            <legend>{copy.color}</legend>
            <Slider label={copy.hue} min={-180} max={180} value={recolor.hue} onChange={value => setColor('hue', value)} />
            <Slider label={copy.saturation} min={-100} max={100} value={recolor.saturation} onChange={value => setColor('saturation', value)} />
            <Slider label={copy.lightness} min={-100} max={100} value={recolor.lightness} onChange={value => setColor('lightness', value)} />
            <button type="button" className="link" onClick={() => onChange({ ...change, recolor: undefined })}>{copy.resetColor}</button>
          </fieldset>
          <fieldset>
            <legend>{copy.place}</legend>
            <select
              value={place}
              onChange={event => {
                const [side, target] = [event.target.value.slice(0, 5), event.target.value.slice(6)]
                onChange({ ...change, order: event.target.value === '' ? undefined : side === 'above' ? { above: target } : { below: target } })
              }}
            >
              <option value="">{copy.placeNone}</option>
              {references.map(reference => (
                <optgroup key={reference.target} label={reference.name}>
                  <option value={`above:${reference.target}`}>{copy.above(reference.name)}</option>
                  <option value={`below:${reference.target}`}>{copy.below(reference.name)}</option>
                </optgroup>
              ))}
            </select>
            {order && <p className="hint">{copy.placeLater}</p>}
          </fieldset>
          <MotionField row={row} motion={change?.motion} onChange={motion => onChange({ ...change, motion })} />
        </>
      )}
    </div>
  )
}

function Slider({ label, min, max, value, onChange }: { label: string, min: number, max: number, value: number, onChange: (value: number) => void }) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={1} value={value} onChange={event => onChange(Number(event.target.value))} />
      <output>{value}</output>
    </label>
  )
}

/** The name of the piece pixels were moved into. */
function joinedName(rows: readonly PieceRow[], target: string): string {
  const row = rows.find(each => each.target === target)
  return row ? rowName(row) : target
}
