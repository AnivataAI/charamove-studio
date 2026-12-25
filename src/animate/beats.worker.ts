// Looks for a piece of music's beats off the page's own thread: it takes seconds.

import { findBeats } from './beats.ts'

self.onmessage = ({ data: { samples, rate } }: MessageEvent<{ samples: Float32Array, rate: number }>) => {
  self.postMessage(findBeats(samples, rate))
}
