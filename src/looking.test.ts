import assert from 'node:assert/strict'
import test from 'node:test'
import { FIGURE_LIGHT_PRESETS } from '@myriad-you/figure-player'
import { AT_REST, canGesture, driverOf, gesturesOf, handFor, heldWith, isAtRest, isPosed, lightOf, LIGHTS, POSES, tourOf } from './looking.ts'

const arm = (side: string, gesture: string) => ({ name: `${gesture}-${side}`, role: 'arm-variant', side, armVariant: { gesture } })
const drawn = gesturesOf({ layers: [{ name: 'hand', role: 'handwear', side: 'L' }, arm('L', 'wave'), arm('R', 'wave'), arm('R', 'chin'), arm('R', 'unheard-of')] })
const none = gesturesOf({ layers: [{ name: 'hand', role: 'handwear', side: 'L' }] })

test('a figure can make the gestures each hand was drawn with', () => {
  assert.deepEqual(drawn, { L: ['wave'], R: ['wave', 'chin'] })
  assert.deepEqual(none, { L: [], R: [] })
  assert.equal(canGesture(drawn, 'chin', 'L'), false)
  assert.equal(canGesture(drawn, 'chin', 'R'), true)
  assert.equal(canGesture(drawn, 'chin', 'both'), false)
  assert.equal(canGesture(drawn, 'wave', 'both'), true)
  assert.equal(handFor(drawn, 'wave', 'L'), 'L')
  assert.equal(handFor(drawn, 'chin', 'L'), 'R')
  assert.equal(handFor(drawn, 'point', 'both'), null)
  assert.equal(canGesture(none, 'rest', 'L'), true)
})

test('a gesture raises the chosen hand, or both', () => {
  const up = (held: Partial<typeof AT_REST>) => Object.entries(driverOf({ ...AT_REST, ...held })).filter(([name]) => name.startsWith('hand'))
  assert.deepEqual(up({}), [])
  assert.deepEqual(up({ gesture: 'wave', hand: 'L' }), [['handWaveL', 1]])
  assert.deepEqual(up({ gesture: 'chin' }), [['handChinL', 1], ['handChinR', 1]])
})

test('a pose moves the head as its name says and nothing else, one side the mirror of the other', () => {
  const moved = (pose: (typeof POSES)[number]) => Object.entries(driverOf({ ...AT_REST, pose })).filter(([, value]) => typeof value === 'number' && value !== 0)
  assert.deepEqual(moved('turn-left'), [['headYaw', -1]])
  assert.deepEqual(moved('pitch-up'), [['headPitch', 1]])
  assert.deepEqual(moved('pitch-down'), [['headPitch', -1]])
  assert.deepEqual(moved('tilt-left'), [['headRoll', -1]])
  assert.deepEqual(moved('up-left'), [['headYaw', -1], ['headPitch', 1]])
  assert.deepEqual(moved('down-left'), [['headYaw', -1], ['headPitch', -1]])
  for (const pose of POSES.filter(pose => pose.endsWith('left'))) {
    assert.deepEqual(moved(pose.replace('left', 'right') as typeof pose), moved(pose).map(([name, value]) => [name, name === 'headPitch' ? value : -Number(value)]), pose)
  }
})

test('a gesture kept from another figure is not held by one without it', () => {
  const held = { ...AT_REST, gesture: 'chin' as const, hand: 'R' as const, wind: true }
  assert.equal(heldWith(held, drawn), held)
  assert.deepEqual(heldWith(held, none), { ...AT_REST, hand: 'R', wind: true })
  assert.equal(isPosed(held), true)
  assert.equal(isPosed(heldWith(held, none)), false)
})

test('going through all takes in only the gestures there are', () => {
  assert.deepEqual(tourOf(drawn).filter(held => held.gesture !== 'rest').map(held => [held.gesture, held.hand]), [['wave', 'both'], ['chin', 'R']])
  assert.equal(tourOf(drawn).length, tourOf(none).length + 2)
})

test('she is unlit until asked, and lit she is not at rest', () => {
  assert.equal(lightOf(AT_REST), null)
  assert.equal(isAtRest(AT_REST), true)
  assert.equal(isAtRest({ ...AT_REST, light: 'site' }), false)
  assert.equal(isPosed({ ...AT_REST, light: 'site' }), false)
  for (const light of LIGHTS.slice(1)) assert.ok(lightOf({ ...AT_REST, light })?.rim, light)
  assert.equal(lightOf({ ...AT_REST, light: 'sunset' }), FIGURE_LIGHT_PRESETS.sunset)
})
