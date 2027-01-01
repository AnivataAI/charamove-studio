// Exports the version shown: as a figure package in one .chara file or a folder, or as a game engine bundle (myriad-figure-export)
// in a folder or a zip, with see-through PNG sequence frames recorded by the player when wanted, or as
// one see-through picture of her as she is held; or all of the figure as a project, to go on with elsewhere.

import type { Doing, ExportTarget } from './exporting'
import type { FrameChoice } from './frames'
import type { Copying, StudioHost } from './host'
import type { Held } from './looking'
import type { ExportReport } from './livliv/exportLivLiv'
import { FIGURE_FRAME_CLIPS } from '@charamove/player/workbench'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useRef, useState } from 'react'
import { useAlive } from './alive'
import { Button, Field, Segments } from './controls'
import { copy } from './copy'
import { CANCELLED, canvasOf, writeOut } from './exporting'
import { kindOf } from './generation'
import { ALL_FRAMES, CLIP_GROUPS, RATES, sizeOfFrames, WIDTHS } from './frames'
import { isAtRest } from './looking'
import { heldSaid } from './names'
import { CharacterTerms } from './CharacterTerms'
import { madeOf } from './livliv/made'
import { whyNotLivLiv } from './livliv/rights'
import { Sheet } from './Sheet'

/** What a LivLiv character may be without, in the order it is said. */
const PARTS = ['gestureArms', 'faces', 'drawing', 'standing', 'bodyTurn', 'edits'] as const

export function ExportSheet({ host, name, target, held, version, editable, dirty, onSave, onProject, onExported, onError, onClose }: {
  host: StudioHost
  /** The figure's. */
  name: string
  target: ExportTarget
  /** How she is held on the stage, for a picture. */
  held: Held
  /** What the version `target` is called. */
  version: string
  /** Whether what she was made on is here, to be changed further. */
  editable: boolean
  dirty: boolean
  /** Saves first, and gives what was saved; null when it could not be (told already). */
  onSave: () => Promise<ExportTarget | null>
  /** Writes her as a project into `dir`, with what is unsaved; gives where. */
  onProject: (dir: string, how: Copying) => Promise<string>
  /** `savedFirst`: what saving said is kept beside it; `left`: what of her is not in it, in words. */
  onExported: (path: string, savedFirst: boolean, left?: string[]) => void
  onError: (error: unknown, savedFirst: boolean) => void
  onClose: () => void
}) {
  const [what, setWhat] = useState<'package' | 'project' | 'engine' | 'picture' | 'livliv'>('package')
  const [folder, setFolder] = useState(false)
  const [zip, setZip] = useState(false)
  const [withFrames, setWithFrames] = useState(false)
  const [frames, setFrames] = useState<FrameChoice>(ALL_FRAMES)
  /** What is being done, said while it is. */
  const [doing, setDoing] = useState<string | null>(null)
  /** Frames are being recorded: the one part long enough to want to stop, and that can be. */
  const [recording, setRecording] = useState(false)
  const alive = useAlive()
  /** Stops the project being written. */
  const stopping = useRef<AbortController | null>(null)
  useEffect(() => () => stopping.current?.abort(), [])

  const say = (now: Doing) => {
    if (!alive.current) return
    setRecording(typeof now === 'object')
    setDoing(now === 'packing' ? copy.exportPacking : now === 'drawing' ? copy.exportDrawing : copy.exportRecording(now.recorded))
  }

  const run = async (saveFirst: boolean) => {
    try {
      // Where to first: closing that window leaves everything as it was, unsaved too.
      const dir = await open({ directory: true, title: copy.exportHint })
      if (!alive.current || typeof dir !== 'string') return
      if (what === 'project') {
        const { signal } = stopping.current = new AbortController()
        setRecording(true)
        setDoing(copy.exportProjectSaving(0))
        const path = await onProject(dir, { signal, onShare: share => { if (alive.current) setDoing(copy.exportProjectSaving(share)) } })
        if (!alive.current) return
        onExported(path, false)
        return onClose()
      }
      setDoing(saveFirst ? copy.saving : copy.exportPacking)
      const exported = saveFirst ? await onSave() : target
      if (!exported) return onClose()
      if (!alive.current) return
      let left: string[] = []
      const wanted = what === 'package'
        ? { what, folder }
        : what === 'picture'
          ? { what, held }
          : what === 'livliv'
            ? { what, onReport: ({ lost }: ExportReport) => { left = PARTS.flatMap(part => (lost[part] ? [copy.exportLivLivParts[part]] : [])) } }
            : { what, zip, frames: withFrames ? frames : null }
      const path = await writeOut(host, exported, name, dir, wanted, { gone: () => !alive.current, onDoing: say })
      if (!alive.current) return
      onExported(path, saveFirst, left)
      onClose()
    } catch (error) {
      if ((error instanceof Error && error.message === CANCELLED) || !alive.current) return
      onError(error instanceof Error && error.message === 'livliv-market-locked' ? new Error(copy.exportLivLivMarket) : error, saveFirst)
      onClose()
    } finally {
      if (alive.current) setDoing(null)
    }
  }

  const much = sizeOfFrames(FIGURE_FRAME_CLIPS, frames, canvasOf(target.playback))
  const made = madeOf(target.playback)
  const refused = what === 'livliv' ? whyNotLivLiv(target.playback) : null
  /** What it was made on stays here. */
  const edited = dirty || target.playback.editBase !== undefined
  const { generation, format } = kindOf(target.manifest)
  const nothing = refused !== null || (what === 'engine' && withFrames && frames.groups.length === 0)

  if (doing !== null) {
    return (
      <Sheet title={copy.exportTitle(name)} held onClose={onClose}>
        <div className="field" aria-live="polite">
          <div className="title"><span>{doing}</span></div>
          <div className="progress"><i /></div>
          {recording && what !== 'project' && <p className="hint">{copy.exportKeepOpen}</p>}
        </div>
        {recording && <div className="actions"><Button onClick={onClose}>{copy.cancel}</Button></div>}
      </Sheet>
    )
  }
  return (
    <Sheet title={copy.exportTitle(name)} onClose={onClose} onEnter={nothing ? undefined : () => run(false)}>
      <div className="export-what">
        <Segments name={copy.exportWhat} value={what} choices={[{ value: 'package', name: copy.exportPackage }, { value: 'project', name: copy.exportProject }, { value: 'engine', name: copy.exportEngine }, { value: 'livliv', name: copy.exportLivLiv }, { value: 'picture', name: copy.exportPicture }]} onPick={setWhat} />
        <p className="hint">{what === 'package' ? (folder ? copy.exportPackageFolderHow : copy.exportPackageHow) : what === 'project' ? (editable ? copy.exportProjectHow : copy.exportProjectSeen) : what === 'engine' ? copy.exportEngineHow : what === 'livliv' ? copy.exportLivLivHow : copy.exportPictureHow(isAtRest(held) ? null : heldSaid(held))}</p>
        {what === 'livliv' && refused && <p className="note" role="alert">{refused === 'livliv-market-locked' ? copy.exportLivLivMarket : copy.livliv.errors[refused]}</p>}
        {what === 'package' && (
          <Field name={copy.exportFormat}>
            <Segments name={copy.exportFormat} value={folder ? 'folder' : 'file'} choices={[{ value: 'file', name: copy.exportOneFile }, { value: 'folder', name: copy.exportFolder }]} onPick={value => setFolder(value === 'folder')} />
            {edited && <p className="hint">{copy.exportPackageEdited}</p>}
            <p className="hint">{copy.exportPackageKind(generation, format)}</p>
          </Field>
        )}
        {what === 'engine' && (
          <>
            <Field name={copy.exportFormat}>
              <Segments name={copy.exportFormat} value={zip ? 'zip' : 'folder'} choices={[{ value: 'folder', name: copy.exportFolder }, { value: 'zip', name: copy.exportZip }]} onPick={value => setZip(value === 'zip')} />
            </Field>
            <label className="labelled">
              <input type="checkbox" className="check" checked={withFrames} onChange={event => setWithFrames(event.target.checked)} />
              <span>{copy.exportFrames}<span className="hint" style={{ display: 'block', marginTop: 2 }}>{copy.exportFramesHow}</span></span>
            </label>
            {withFrames && (
              <div className="frames">
                <Field name={copy.framesWhich}>
                  <div className="frames-which">
                    {CLIP_GROUPS.map(group => (
                      <label key={group} className="labelled">
                        <input
                          type="checkbox"
                          className="check"
                          checked={frames.groups.includes(group)}
                          onChange={event => setFrames({ ...frames, groups: CLIP_GROUPS.filter(each => (each === group ? event.target.checked : frames.groups.includes(each))) })}
                        />
                        <span>{copy.frameGroups[group]}</span>
                      </label>
                    ))}
                  </div>
                </Field>
                <Field name={copy.framesWidth}>
                  <Segments name={copy.framesWidth} value={frames.width} choices={WIDTHS.map(value => ({ value, name: value }))} onPick={width => setFrames({ ...frames, width })} />
                </Field>
                <Field name={copy.framesRate}>
                  <Segments name={copy.framesRate} value={frames.fps} choices={RATES.map(value => ({ value, name: value }))} onPick={fps => setFrames({ ...frames, fps })} />
                </Field>
                <p className="hint" aria-live="polite">{nothing ? copy.framesNone : copy.framesMuch(much.frames, much.megabytes)}</p>
              </div>
            )}
          </>
        )}
      </div>
      {made && <CharacterTerms about={made.about} whole={made.terms} />}
      {dirty && what !== 'project' && <p className="note">{copy.exportUnsaved(version)}</p>}
      <div className="actions">
        <Button quiet onClick={onClose}>{copy.cancel}</Button>
        {dirty && what !== 'project' && <Button disabled={nothing} onClick={() => run(true)}>{copy.exportSaveFirst}</Button>}
        <Button main enter disabled={nothing} onClick={() => run(false)}>{copy.exportChoose}</Button>
      </div>
    </Sheet>
  )
}
