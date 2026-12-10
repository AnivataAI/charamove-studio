// Exports the currently shown figure package as a game engine bundle (myriad-figure-export), as
// a folder or zip, optionally recording transparent PNG sequence frames via the WebGL player.

import type { Playback } from './edits'
import type { Figure, StudioHost } from './host'
import { recordFigureFrames } from '@myriad-you/figure-player/workbench'
import { open } from '@tauri-apps/plugin-dialog'
import { useEffect, useRef, useState } from 'react'
import { copy } from './copy'

const CANCELLED = 'engine-export-cancelled'

interface Props {
  host: StudioHost
  figure: Figure
  shownId: string
  manifest: Record<string, unknown>
  playback: Playback
  atlasUrl: string
  dirty: boolean
  busy: boolean
  onBusy: (busy: boolean) => void
  onExported: (path: string) => void
  onError: (error: unknown) => void
  onClose: () => void
}

export function EngineExportPanel({
  host,
  figure,
  shownId,
  manifest,
  playback,
  atlasUrl,
  dirty,
  busy,
  onBusy,
  onExported,
  onError,
  onClose,
}: Props) {
  const [zip, setZip] = useState(false)
  const [includeFrames, setIncludeFrames] = useState(false)
  const [working, setWorking] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const alive = useRef(true)
  useEffect(() => () => { alive.current = false }, [])

  const runExport = async () => {
    setWorking(true)
    onBusy(true)
    let session: string | undefined
    try {
      const dir = await open({ directory: true })
      if (!alive.current || typeof dir !== 'string') return
      setProgress(includeFrames ? copy.engineExportRecording(0) : copy.engineExportPacking)
      if (includeFrames) {
        session = await host.beginBundleFrames()
        if (!alive.current) return
        const rigManifest = Array.isArray(manifest.bones) && Array.isArray(manifest.parts) ? manifest : undefined
        let saved = 0
        const index = await recordFigureFrames(playback as never, atlasUrl, rigManifest as never, {
          onFrame: async (path, png) => {
            if (!alive.current) throw new Error(CANCELLED)
            await host.writeBundleFrameFile(session!, path, png)
            saved += 1
            if (alive.current) setProgress(copy.engineExportRecording(saved))
          },
        })
        if (!alive.current) return
        setProgress(copy.engineExportPacking)
        await host.writeBundleFrameFile(session, 'index.json', new TextEncoder().encode(`${JSON.stringify(index, null, 2)}\n`))
        if (!alive.current) return
      }
      const out = await host.exportEngineBundle(shownId, dir, figure.name, zip, session)
      session = undefined
      if (alive.current) {
        onExported(out)
        onClose()
      }
    } catch (error) {
      if (error instanceof Error && error.message === CANCELLED) return
      if (alive.current) onError(error)
    } finally {
      if (session) await host.cleanupBundleFrames(session).catch(() => {})
      onBusy(false)
      if (alive.current) {
        setWorking(false)
        setProgress(null)
      }
    }
  }

  return (
    <section className="engine-export">
      <h3>{copy.engineExportTitle}</h3>
      <p className="hint">{copy.engineExportHow}</p>
      {dirty && <p className="hint">{copy.engineExportUnsaved}</p>}
      <div className="row" role="radiogroup" aria-label={copy.engineExportFormat}>
        <span>{copy.engineExportFormat}</span>
        <label>
          <input type="radio" name="engine-export-format" checked={!zip} disabled={working} onChange={() => setZip(false)} />
          {copy.engineExportFolder}
        </label>
        <label>
          <input type="radio" name="engine-export-format" checked={zip} disabled={working} onChange={() => setZip(true)} />
          {copy.engineExportZip}
        </label>
      </div>
      <label className="row">
        <input type="checkbox" checked={includeFrames} disabled={working} onChange={event => setIncludeFrames(event.target.checked)} />
        {copy.engineExportFrames}
      </label>
      {progress && <p className="hint" aria-live="polite">{progress}</p>}
      <div className="row">
        <button type="button" className="primary" disabled={busy || working} onClick={runExport}>{copy.engineExportChoose}</button>
        <button type="button" disabled={working} onClick={onClose}>{copy.engineExportCancel}</button>
      </div>
    </section>
  )
}
