// Reads the face in a video, picture by picture, off the page's own thread: a minute of it takes about as long.
// All of it is done here, with what the app brings along (MediaPipe's Face Landmarker), and nothing is sent anywhere.

import type { Face, Seen } from './face.ts'
import loader from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url'
import program from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url'
import model from '../../vendor/mediapipe/face_landmarker.task?url'
import { staysHere } from './elsewhere.ts'
import { SCORES } from './face.ts'
import { LONGEST_RECORDING, RECORDED_RATE } from './recording.ts'
import { Video } from './video.ts'

/** The video's size, to begin with; then each piece of it that was asked for. */
export type FaceAsked = { size: number } | { piece: number, bytes: ArrayBuffer | null }
export type FaceTold = { want: number, from: number, length: number } | { share: number } | { seen: Seen[], seconds: number } | { error: string }

/** What is looked at is this large at most, pixels along its longer side: a face in it is looked at smaller still. */
const LONGEST_SIDE = 800

const tell = (told: FaceTold) => self.postMessage(told)
const pieces = new Map<number, { resolve: (bytes: ArrayBuffer) => void, reject: (error: Error) => void }>()
let wanted = 0
const piece = (from: number, length: number) => new Promise<ArrayBuffer>((resolve, reject) => {
  wanted += 1
  pieces.set(wanted, { resolve, reject })
  tell({ want: wanted, from, length })
})

self.onmessage = ({ data }: MessageEvent<FaceAsked>) => {
  if ('size' in data) return void read(data.size).then(tell, error => tell({ error: error instanceof Error ? error.message : String(error) }))
  const asked = pieces.get(data.piece)
  pieces.delete(data.piece)
  if (data.bytes) asked?.resolve(data.bytes)
  else asked?.reject(new Error('media-missing'))
}

/** What finds a face; made before anything else could be, with the ways out shut first. */
async function finder() {
  staysHere(self as never)
  const { FaceLandmarker } = await import('@mediapipe/tasks-vision')
  const answer = await fetch(new URL(model, self.location.href))
  if (!answer.ok) throw new Error('face-reader')
  // Where it is reckoned decides nothing about how long it takes; the processor gives the same on every computer.
  return FaceLandmarker.createFromOptions(
    { wasmLoaderPath: new URL(loader, self.location.href).href, wasmBinaryPath: new URL(program, self.location.href).href },
    { baseOptions: { modelAssetBuffer: new Uint8Array(await answer.arrayBuffer()), delegate: 'CPU' }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true },
  )
}

async function read(size: number): Promise<FaceTold> {
  const video = await Video.open(size, piece).catch(error => { throw error instanceof Error && error.message === 'media-missing' ? error : new Error('not-a-video') })
  try {
    if (video.seconds > LONGEST_RECORDING) throw new Error('performance-long')
    const faces = await finder().catch(error => {
      console.error(error)
      throw new Error('face-reader')
    })
    const scale = Math.min(1, LONGEST_SIDE / Math.max(video.width, video.height))
    const [width, height] = [video.width, video.height].map(side => Math.max(1, Math.round(side * scale)))
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
    const seen: Seen[] = []
    let [stamp, told] = [-1, 0]
    for await (const frame of video.frames(0)) {
      try {
        // Of a video with more pictures a second than are kept, every so many.
        if (seen.length > 0 && frame.at - seen.at(-1)!.at < 0.9 / RECORDED_RATE) continue
        frame.draw(context as never, 0, 0, width, height)
        stamp = Math.max(stamp + 1, Math.round(frame.at * 1000))
        const { faceBlendshapes: [scores], facialTransformationMatrixes: [matrix] } = faces.detectForVideo(context.getImageData(0, 0, width, height), stamp)
        seen.push({ at: frame.at, face: scores && matrix ? { matrix: [...matrix.data], scores: scored(scores.categories) } : null })
      } finally {
        frame.close()
      }
      if (performance.now() - told > 100) {
        told = performance.now()
        tell({ share: Math.min(1, seen.at(-1)!.at / video.seconds) })
      }
    }
    return { seen, seconds: video.seconds }
  } finally {
    video.dispose()
  }
}

function scored(categories: readonly { categoryName: string, score: number }[]): Face['scores'] {
  const all = new Map(categories.map(({ categoryName, score }) => [categoryName, score]))
  return Object.fromEntries(SCORES.map(name => [name, all.get(name) ?? 0]))
}
