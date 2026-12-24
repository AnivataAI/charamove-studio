// Exports the version shown: as a figure package, or as a game engine bundle (myriad-figure-export)
// in a folder or a zip, with see-through PNG sequence frames recorded by the player when wanted, or as
// one see-through picture of her as she is held.

import type { Playback } from './edits'
import type { FrameChoice } from './frames'
import type { StudioHost } from './host'
import type { Held } from './looking'
import { FIGURE_FRAME_CLIPS, recordFigureFrames } from '@myriad-you/figure-player/workbench'
import { open } from '@tauri-apps/plugin-dialog'
import { useState } from 'react'
import { useAlive } from './alive'
import { Button, Field, Segments } from './controls'
import { copy } from './copy'
import { ALL_FRAMES, CLIP_GROUPS, clipsOf, RATES, sizeOfFrames, WIDTHS } from './frames'
import { isAtRest } from './looking'
import { Sheet } from './Sheet'
import { drawStill } from './still'

const CANCELLED = 'export-cancelled'

function canvasOf(playback: Playback): { width: number, height: number } {
  return (playback as unknown as { pixelCanvas: { width: number, height: number } }).pixelCanvas
}

/** What is not as she stands, said: "Tilt left, Smile". */
function poseSaid({ pose, headYaw, gesture, hand, face, mouth, wind, light }: Held): string {
  return [
    pose !== 'rest' ? copy.poses[pose] : headYaw !== 0 ? copy.turn : null,
    gesture !== 'rest' ? `${copy.gestures[gesture]}${hand === 'both' ? '' : ` ${copy.hands[hand]}`}` : null,
    face !== 'rest' ? copy.faces[face] : null,
    mouth !== 'rest' ? `${copy.mouthName} ${mouth.toUpperCase()}` : null,
    wind ? copy.wind : null,
    light !== 'off' ? copy.lit(copy.lights[light]) : null,
  ].filter(Boolean).join(copy.comma)
}

/** The package exported. */
export interface ExportTarget {
  id: string
  manifest: Record<string, unknown>
  playback: Playback
  atlasUrl: string
}

export function ExportSheet({ host, name, target, held, version, dirty, onSave, onExported, onError, onClose }: {
  host: StudioHost
  /** The figure's. */
  name: string
  target: ExportTarget
  /** How she is held on the stage, for a picture. */
  held: Held
  /** What the version `target` is called. */
  version: string
  dirty: boolean
  /** Saves first, and gives what was saved; null when it could not be (told already). */
  onSave: () => Promise<ExportTarget | null>
  /** `savedFirst`: what saving said is kept beside it. */
  onExported: (path: string, savedFirst: boolean) => void
  onError: (error: unknown, savedFirst: boolean) => void
  onClose: () => void
}) {
  const [what, setWhat] = useState<'package' | 'engine' | 'picture'>('package')
  const [zip, setZip] = useState(false)
  const [withFrames, setWithFrames] = useState(false)
  const [frames, setFrames] = useState<FrameChoice>(ALL_FRAMES)
  /** What is being done, said while it is. */
  const [doing, setDoing] = useState<string | null>(null)
  /** Frames are being recorded: the one part long enough to want to stop, and that can be. */
  const [recording, setRecording] = useState(false)
  const alive = useAlive()

  /** Records the frames into a kept folder; gives its name, or null when the sheet was closed meanwhile. */
  const record = async ({ manifest, playback, atlasUrl }: ExportTarget, session: string) => {
    const rig = Array.isArray(manifest.bones) && Array.isArray(manifest.parts) ? manifest : undefined
    let saved = 0
    const canvas = canvasOf(playback)
    const index = await recordFigureFrames(playback as never, atlasUrl, rig as never, {
      clips: clipsOf(FIGURE_FRAME_CLIPS, frames),
      fps: Number(frames.fps),
      width: Math.min(Number(frames.width), canvas.width),
      onFrame: async (path, png) => {
        if (!alive.current) throw new Error(CANCELLED)
        await host.writeBundleFrameFile(session, path, png)
        saved += 1
        if (alive.current) setDoing(copy.exportRecording(saved))
      },
    })
    if (!alive.current) throw new Error(CANCELLED)
    await host.writeBundleFrameFile(session, 'index.json', new TextEncoder().encode(`${JSON.stringify(index, null, 2)}\n`))
    if (!alive.current) throw new Error(CANCELLED)
  }

  const run = async (saveFirst: boolean) => {
    let session: string | undefined
    try {
      // Where to first: closing that window leaves everything as it was, unsaved too.
      const dir = await open({ directory: true })
      if (!alive.current || typeof dir !== 'string') return
      setDoing(saveFirst ? copy.saving : copy.exportPacking)
      const exported = saveFirst ? await onSave() : target
      if (!exported) return onClose()
      if (!alive.current) return
      let path: string
      if (what === 'package') {
        setDoing(copy.exportPacking)
        path = await host.exportPackage(exported.id, dir, name)
      } else if (what === 'picture') {
        setDoing(copy.exportDrawing)
        const png = await drawStill(exported.manifest, exported.atlasUrl, held)
        if (!alive.current) return
        path = await host.exportPicture(dir, name, png)
      } else {
        if (withFrames) {
          setDoing(copy.exportRecording(0))
          setRecording(true)
          session = await host.beginBundleFrames()
          await record(exported, session)
          setRecording(false)
        }
        setDoing(copy.exportPacking)
        const frames = session
        // From here the shell has them: it clears them away itself.
        session = undefined
        path = await host.exportEngineBundle(exported.id, dir, name, zip, frames)
      }
      if (!alive.current) return
      onExported(path, saveFirst)
      onClose()
    } catch (error) {
      if ((error instanceof Error && error.message === CANCELLED) || !alive.current) return
      onError(error, saveFirst)
      onClose()
    } finally {
      if (session) await host.cleanupBundleFrames(session).catch(() => {})
      if (alive.current) setDoing(null)
    }
  }

  const much = sizeOfFrames(FIGURE_FRAME_CLIPS, frames, canvasOf(target.playback))
  const nothing = what === 'engine' && withFrames && frames.groups.length === 0

  if (doing !== null) {
    return (
      <Sheet title={copy.exportTitle(name)} held onClose={onClose}>
        <div className="field" aria-live="polite">
          <div className="title"><span>{doing}</span></div>
          <div className="progress"><i /></div>
          {recording && <p className="hint">{copy.exportKeepOpen}</p>}
        </div>
        {recording && <div className="actions"><Button onClick={onClose}>{copy.cancel}</Button></div>}
      </Sheet>
    )
  }
  return (
    <Sheet title={copy.exportTitle(name)} onClose={onClose} onEnter={nothing ? undefined : () => run(false)}>
      <div className="export-what">
        <Segments name={copy.exportWhat} value={what} choices={[{ value: 'package', name: copy.exportPackage }, { value: 'engine', name: copy.exportEngine }, { value: 'picture', name: copy.exportPicture }]} onPick={setWhat} />
        <p className="hint">{what === 'package' ? copy.exportPackageHow : what === 'engine' ? copy.exportEngineHow : copy.exportPictureHow(isAtRest(held) ? null : poseSaid(held))}</p>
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
      {dirty && <p className="note">{copy.exportUnsaved(version)}</p>}
      <div className="actions">
        <Button quiet onClick={onClose}>{copy.cancel}</Button>
        {dirty && <Button disabled={nothing} onClick={() => run(true)}>{copy.exportSaveFirst}</Button>}
        <Button main enter disabled={nothing} onClick={() => run(false)}>{copy.exportChoose}</Button>
      </div>
    </Sheet>
  )
}
