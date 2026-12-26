import type { Draft, Playback } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { around, changedBoxes, differencesBetween, layersAt, pointsAt } from './differences.ts'
import { draftFrom, pieceRows } from './edits.ts'
import { AT_REST } from './looking.ts'

const playback: Playback = {
  version: 9,
  layers: [
    { name: 'topwear:cardigan', role: 'topwear', piece: 'topwear:cardigan', x: 10, y: 100, w: 80, h: 60 },
    { name: 'topwear:bow', role: 'topwear', piece: 'topwear:bow', x: 40, y: 90, w: 20, h: 10 },
    { name: 'earwear:cage@l', role: 'earwear', piece: 'earwear:cage@l', x: 5, y: 40, w: 10, h: 20 },
    { name: 'arm-variant-wave-left', role: 'arm-variant', side: 'L', armVariant: { gesture: 'wave' }, x: 0, y: 20, w: 30, h: 50 },
  ],
  pieces: { pieces: ['topwear:cardigan', 'topwear:bow', 'earwear:cage@l'].map(id => ({ id, label: id, kind: 'accessory' })) },
}
const rows = pieceRows(playback)
const none: Draft = { changes: {}, unmatched: [] }
const red = { hue: 10, saturation: 0, lightness: 0 }
const star = { target: 'headwear:star', label: 'Star', image: 'one', width: 0, height: 0, x: 1, y: 2, mount: 'face', place: { above: 'topwear:bow' }, motion: null }
const said = (a: Draft, b: Draft) => differencesBetween(a, b, rows).map(({ aspect, target, a, b }) => [aspect, target, a.length, b.length])

test('what one version says and the other does not, in the order of the pieces', () => {
  assert.deepEqual(said(none, none), [])
  assert.deepEqual(said(none, { ...none, joints: { nose: [1, 2] }, changes: { 'earwear:cage@l': { recolor: red }, 'topwear:cardigan': { name: 'Coat', recolor: red } } }), [
    ['rename', 'topwear:cardigan', 0, 1],
    ['recolor', 'topwear:cardigan', 0, 1],
    ['recolor', 'earwear:cage@l', 0, 1],
    ['joint', 'nose', 0, 1],
  ])
  assert.deepEqual(said({ ...none, changes: { 'topwear:bow': { recolor: red } } }, { ...none, changes: { 'topwear:bow': { recolor: { ...red, hue: 20 } } } }), [['recolor', 'topwear:bow', 1, 1]])
})

test('of a piece taken off or added in one only that is said', () => {
  const bones = { 'topwear:bow': [[[0, 0], [0, 10]]] } as Draft['chains']
  assert.deepEqual(said({ ...none, chains: bones, changes: { 'topwear:bow': { recolor: red } } }, { ...none, changes: { 'topwear:bow': { removed: true } } }), [['remove', 'topwear:bow', 0, 1]])
  assert.deepEqual(said(none, { ...none, added: [star], chains: { 'headwear:star': [[[0, 0], [0, 10]]] } }), [['add', 'headwear:star', 0, 1]])
})

test('a piece added in both is told apart side by side', () => {
  assert.deepEqual(said({ ...none, added: [star] }, { ...none, added: [{ ...star, x: 5, mount: 'neck', width: 9 }] }), [['position', 'headwear:star', 1, 1], ['mount', 'headwear:star', 1, 1]])
})

test('a record read back from a package, its keys sorted, is no other', () => {
  const read = draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: '' }, steps: [{ hue: 10, lightness: 0, op: 'recolor', saturation: 0, target: 'topwear:bow' }] }, rows)
  assert.deepEqual(said({ ...none, changes: { 'topwear:bow': { recolor: red } } }, read), [])
})

test('where a difference is seen, a hand only while it is up', () => {
  const [bow] = differencesBetween(none, { ...none, changes: { 'topwear:bow': { recolor: red } } }, rows)
  assert.deepEqual(layersAt(bow, playback, rows, AT_REST), ['topwear:bow'])
  const [hand] = differencesBetween(none, { ...none, reaches: { 'wave@l': { out: 0.1, up: 0 } } }, rows)
  assert.deepEqual(layersAt(hand, playback, rows, AT_REST), [])
  assert.deepEqual(layersAt(hand, playback, rows, { gesture: 'wave', hand: 'both' }), ['arm-variant-wave-left'])
  assert.deepEqual(layersAt(hand, playback, rows, { gesture: 'wave', hand: 'R' }), [])
  const [joint] = differencesBetween({ ...none, joints: { nose: [1, 2] } }, { ...none, joints: { nose: [5, 9] } }, rows)
  assert.deepEqual([layersAt(joint, playback, rows, AT_REST), around(pointsAt(joint))], [[], { x: 1, y: 2, w: 4, h: 7 }])
})

test('two pictures are not alike where they are not, and what is near is one box', () => {
  const [width, height] = [80, 40]
  const a = new Uint8ClampedArray(width * height * 4)
  const b = a.slice()
  const put = (x: number, y: number) => b.set([255, 0, 0, 255], (y * width + x) * 4)
  assert.deepEqual(changedBoxes(a, b, width, height), [])
  // A colour under what is clear is not seen.
  b.set([255, 0, 0, 0], 0)
  assert.deepEqual(changedBoxes(a, b, width, height), [])
  put(3, 3)
  put(17, 3)
  put(70, 30)
  assert.deepEqual(changedBoxes(a, b, width, height), [{ x: 0, y: 0, w: 24, h: 8 }, { x: 64, y: 24, w: 8, h: 8 }])
})

test('a piece split off in both is told by its name, or by what was painted', () => {
  const pin = { target: 'objects:split-a', label: 'pin', from: 'topwear:bow', mask: 'm', x: 1, y: 2 }
  const told = (b: Draft) => differencesBetween({ ...none, assigned: [pin] }, b, rows).map(({ aspect, target }) => `${aspect} ${target}`)
  assert.deepEqual(told({ ...none, assigned: [pin], changes: { 'objects:split-a': { name: 'star' } } }), ['rename objects:split-a'])
  assert.deepEqual(told({ ...none, assigned: [{ ...pin, mask: 'n' }] }), ['assign objects:split-a'])
  assert.deepEqual(told(none), ['assign objects:split-a'])
})
