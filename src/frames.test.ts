import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALL_FRAMES, clipsOf, sizeOfFrames } from './frames.ts'

const clips = [
  { name: 'idle', loop: true, seconds: 3.4, set: {} },
  { name: 'blink', loop: false, seconds: 0.5, set: {} },
  { name: 'mouth-a', loop: false, seconds: 0.4, set: {} },
  { name: 'smile', loop: false, seconds: 0.8, set: {} },
  { name: 'look-ne', loop: false, seconds: 0.8, set: {} },
]

test('every clip is in a group, and only the groups chosen are recorded', () => {
  assert.deepEqual(clipsOf(clips, ALL_FRAMES), clips)
  assert.deepEqual(clipsOf(clips, { ...ALL_FRAMES, groups: ['face', 'look'] }).map(clip => clip.name), ['smile', 'look-ne'])
  assert.deepEqual(clipsOf(clips, { ...ALL_FRAMES, groups: [] }), [])
})

test('how much they come to', () => {
  const canvas = { width: 1000, height: 1500 }
  assert.equal(sizeOfFrames(clips, ALL_FRAMES, canvas).frames, 102 + 15 + 12 + 24 + 24)
  const small = sizeOfFrames(clips, { groups: ['idle'], width: '256', fps: '10' }, canvas)
  assert.deepEqual(small, { frames: 34, megabytes: 5 })
  // Not wider than the figure is painted.
  assert.equal(sizeOfFrames(clips, ALL_FRAMES, { width: 400, height: 400 }).megabytes, Math.round(177 * 400 * 400 * 1.5 / 1e6))
})
