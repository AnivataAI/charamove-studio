// The mouth alone, for a game that moves it by the cues of what is said (lines.ts): one picture of her for each of
// its shapes, all alike but for the mouth, to go from one to another.

import type { StudioHost } from '../host.ts'
import type { Film } from './document.ts'
import type { Beside } from './exportFrames.ts'
import type { Run } from './figureRun.ts'
import { breathe } from '../breathe.ts'
import { compose } from './compose.ts'
import { ExportFailed } from './exportFilm.ts'
import { framesOf, writeBeside } from './exportFrames.ts'
import { MOUTH_SHAPES } from './mouthShapes.ts'
import { likeThat, readyAction } from './readyActions.ts'

export async function exportMouths({ host, film, run, dir, name, beside, signal, onProgress }: {
  host: Pick<StudioHost, 'beginBundleFrames' | 'writeBundleFrameFile' | 'cleanupBundleFrames' | 'exportFrames'>
  film: Film
  /** Hers alone while it goes on. */
  run: Run
  dir: string
  name: string
  beside: Beside
  signal: AbortSignal
  onProgress: (share: number) => void
}): Promise<string> {
  const check = () => { if (signal.aborted) throw new ExportFailed('stopped') }
  check()
  const canvas = document.createElement('canvas')
  canvas.width = film.frame.width
  canvas.height = film.frame.height
  const context = canvas.getContext('2d')!
  const session = await host.beginBundleFrames(dir)
  try {
    run.fit(film.stand.size * film.frame.height)
    const shapes = ['rest', ...MOUTH_SHAPES]
    for (const [index, shape] of shapes.entries()) {
      const said = { ...likeThat(film, readyAction(`mouth-${shape}`)!), mouthSize: film.mouthSize }
      // By its last frame the mouth is all there.
      const time = (framesOf(said) - 1) / said.frame.fps
      run.setFilm(said)
      while (!run.go(time, 24)) {
        await breathe()
        check()
      }
      compose(context, said, time, run, null)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('the picture could not be made')
      check()
      await host.writeBundleFrameFile(session, `mouths/${shape}.png`, new Uint8Array(await blob.arrayBuffer()))
      onProgress((index + 1) / (shapes.length + 1))
    }
    await writeBeside(host, session, beside)
    check()
    const path = await host.exportFrames(session, dir, name)
    onProgress(1)
    return path
  } finally {
    await host.cleanupBundleFrames(session).catch(() => {})
  }
}
