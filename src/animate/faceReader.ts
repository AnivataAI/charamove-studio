// The page's side of reading a face in a video (face.worker.ts).

import type { FaceAsked, FaceTold } from './face.worker.ts'
import type { Seen } from './face.ts'

/**
 * What was seen in a video of `size` bytes, had a piece at a time by `read`; throws `cut` once `signal` is aborted.
 * `onShare` is told how much of it is done.
 */
export function readFace(size: number, read: (from: number, length: number) => Promise<ArrayBuffer>, { signal, onShare }: { signal: AbortSignal, onShare: (share: number) => void }): Promise<{ seen: Seen[], seconds: number }> {
  if (signal.aborted) return Promise.reject(new Error('cut'))
  const worker = new Worker(new URL('./face.worker.ts', import.meta.url), { type: 'module' })
  const stop = new AbortController()
  return new Promise<{ seen: Seen[], seconds: number }>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('cut')), { once: true, signal: stop.signal })
    worker.onerror = event => {
      event.preventDefault()
      reject(new Error('face-reader'))
    }
    worker.onmessage = ({ data }: MessageEvent<FaceTold>) => {
      if ('share' in data) return onShare(data.share)
      if ('error' in data) return reject(new Error(data.error))
      if ('seen' in data) return resolve(data)
      const { want, from, length } = data
      const answer = (told: FaceAsked, moved: Transferable[] = []) => { if (!stop.signal.aborted) worker.postMessage(told, moved) }
      read(from, length).then(bytes => answer({ piece: want, bytes }, [bytes]), () => answer({ piece: want, bytes: null }))
    }
    worker.postMessage({ size } satisfies FaceAsked)
  }).finally(() => {
    stop.abort()
    // Whatever it is at: what reads the faces cannot be asked to stop.
    worker.terminate()
  })
}
