import type { Anime25DDebugSnapshot } from '@myriad-you/figure-player'
import type { Playing } from './playing.ts'
import { Anime25DBasicDriving } from '@myriad-you/figure-player'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deviationOf, milliseconds, playingNow } from './playing.ts'

const cost = { samples: 1, frameCpuMs: 1.234, deformMs: 0.5, uploadSubmitMs: 0.25, deformedVertices: 1200.4, skippedVertices: 300, uploadedBytes: 20480, savedUploadBytes: 1024, drawCalls: 40.2 }
const playing = (samples: number): Playing => ({ deviation: () => 0.126, debugSnapshot: () => ({
  layerCount: 81,
  hairLayerCount: 6,
  strandCount: 24,
  eyeOpenLayers: 6,
  eyeCloseLayers: 2,
  mouthOpenLayers: 1,
  mouthWideLayers: 2,
  mouthRoundLayers: 3,
  mouthNarrowLayers: 4,
  mouthCloseLayers: 1,
  canvas: { width: 1152, height: 1536 },
  motionEnvelope: { highCollar: false, armMotion: true, pitchLimit: 0.8, torsoLimit: 1, armLimit: 0.456 },
  frameCost: { ...cost, samples },
}) as unknown as Anime25DDebugSnapshot })

test('what is played: the open mouths together, how far she may go in percent, a frame in whole numbers', () => {
  const now = playingNow(playing(1))
  assert.deepEqual(now.mouth, { open: 10, close: 1 })
  assert.deepEqual(now.range, { pitch: 80, torso: 100, sleeve: 46 })
  assert.equal(now.deviation, 13)
  assert.deepEqual(now.cost, { frame: 1.234, deform: 0.5, upload: 0.25, vertices: 1200, skipped: 300, kilobytes: 20, saved: 1, draws: 40 })
})

test('looking all the way down is held back where she may not go so far, and only there', () => {
  const held = (limit: number, headPitch: number) => {
    const all = { startsAt: 1, limit: 1 }
    const driving = new Anime25DBasicDriving(() => 0.5)
    driving.bind({ standing: false, headRidesBody: 0 }, { highCollar: false, armMotion: true, pitch: { startsAt: limit * 0.7, limit }, torso: all, rigidArm: all, headTurn: all, headTilt: all })
    driving.set({ headPitch, idleSway: false })
    driving.step(1 / 60, 0)
    return deviationOf(driving)
  }
  assert.ok(held(0.8, 1) > 0.1)
  assert.equal(held(0.8, 0), 0)
  assert.equal(held(1, 0.5), 0)
})

test('no frame measured yet is told from one that cost nothing', () => {
  assert.equal(playingNow(playing(0)).cost, null)
})

test('what the clock cannot tell is not said to take no time', () => {
  assert.deepEqual([3.42, 0.11, 0].map(milliseconds), ['3.4 ms', '0.1 ms', '< 1 ms'])
})
