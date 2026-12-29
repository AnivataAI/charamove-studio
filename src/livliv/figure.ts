// Makes a figure of ours of a LivLiv character's file: its turned head measured in LivLiv's own player, the figure made
// of that and its pictures (./making.ts), and what comes of it seen to be a figure the player takes.

import type { ModelDef, Puppet } from '@livliv-dev/player/runtime'
import type { About } from './about.ts'
import type { Lost } from './made.ts'
import type { Asked, Done } from './making.ts'
import type { Told } from './making.worker.ts'
import type { LivLivFile } from './read.ts'
import type { Moved } from './turns.ts'
import { isAnime25DPlayback } from '@myriad-you/figure-player'
import { GENERATION } from '../generation.ts'
import { pathsOf, poseKey, refuseLarge } from './making.ts'
import { modelOf } from './model.ts'
import { LivLivRefused, picturesOf } from './read.ts'
import { POSES } from './turns.ts'

/** What takes longer is not a character as they are drawn, milliseconds; they take some seconds. */
const LONGEST = 180_000

export interface FigureMade {
  manifest: Record<string, unknown>
  /** A PNG. */
  atlas: Uint8Array
  about: About
  lost: Lost
}

/** `hash`: the file's SHA-256, by which the figure tells what it was made from. The same file makes the same figure. */
export async function figureOf(file: LivLivFile, hash: string, signal?: AbortSignal): Promise<FigureMade> {
  const model = modelOf(file)
  refuseLarge(model)
  const poses = await posesOf(file, signal)
  signal?.throwIfAborted()
  const files = new Map(model.layers.flatMap(pathsOf).flatMap(path => (file.files.has(path) ? [[path, file.files.get(path)!] as const] : [])))
  const { playback, atlas, size, lost } = await madeOff({ model, files, poses }, signal)
  if (!isAnime25DPlayback(playback)) throw new Error('livliv-no-figure')
  return {
    manifest: { schemaVersion: 1, figureGeneration: GENERATION, sourceMasterAssetId: `livliv:${hash}`, textures: [{ id: 'atlas', url: '/atlas.png', ...size }], anime25dPlayback: playback },
    atlas,
    about: model.about,
    lost,
  }
}

/** Has it made off the page's own thread, until `signal` says that no one waits for it. */
async function madeOff(asked: Asked, signal?: AbortSignal): Promise<Done> {
  const worker = new Worker(new URL('./making.worker.ts', import.meta.url), { type: 'module' })
  let late: ReturnType<typeof setTimeout> | undefined
  let stop = () => {}
  try {
    return await new Promise((resolve, reject) => {
      stop = () => reject(signal!.reason)
      signal?.addEventListener('abort', stop)
      late = setTimeout(() => reject(new Error('livliv-figure-slow')), LONGEST)
      worker.onmessage = ({ data }: MessageEvent<Told>) => ('done' in data ? resolve(data.done) : reject(new Error(data.wrong)))
      worker.onerror = event => reject(new Error(event.message || 'livliv-no-figure'))
      worker.postMessage(asked)
    })
  } finally {
    clearTimeout(late)
    signal?.removeEventListener('abort', stop)
    worker.terminate()
  }
}

/** Where the character's meshes go as its head turns, in LivLiv's player. */
async function posesOf({ model, files, keyforms }: LivLivFile, signal?: AbortSignal): Promise<Map<string, Moved[]>> {
  const player = await import('@livliv-dev/player/runtime')
  const puppet: Puppet = new player.Puppet(document.createElement('canvas'))
  try {
    const named = new Set(model.layers.flatMap(picturesOf))
    await puppet.loadModel(model as ModelDef, path => {
      if (signal?.aborted) return Promise.reject(signal.reason)
      const picture = named.has(path) ? files.get(path) : undefined
      return picture ? player.loadBlob(picture).catch(error => { throw new LivLivRefused('broken', error) }) : Promise.reject(new LivLivRefused('broken'))
    }, { keyforms })
    // Held still: it is the turn alone that is looked at.
    puppet.physicsScale = 0
    return new Map(POSES.map(([angleX, angleY]) => {
      puppet.resetPhysics()
      Object.assign(puppet.params, { angleX, angleY, angleZ: 0, eyeLOpen: 1, eyeROpen: 1, eyeBallX: 0, eyeBallY: 0, browLY: 0, browRY: 0, mouthOpen: 0, smile: 0, vowel: 0, bodyX: 0, bodyZ: 0, breath: 0 })
      puppet.update(0)
      return [poseKey(angleX, angleY), puppet.meshes().map(({ id, rest, out, tri }) => ({ id, rest: Float32Array.from(rest), out: Float32Array.from(out), tri: Uint32Array.from(tri) }))]
    }))
  } finally {
    puppet.dispose()
    puppet.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
