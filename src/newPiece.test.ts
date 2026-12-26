import type { Playback } from './edits.ts'
import type { Taken } from './host.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { figureDone } from './animate/figureSteps.ts'
import { carried } from './edits.ts'
import { pieceFromFigure, layersToAsk, withPiece } from './newPiece.ts'
import { finished } from './worn.ts'

/** A figure whose face, all there is to go by, is `at` from the left. */
const figure = (at: number, layers: object[] = [], parts: object[] = []) => ({
  version: 9,
  pixelCanvas: { width: 900, height: 1200 },
  anchors: { face: { x0: at, x1: at + 100, y0: 100, y1: 200 } },
  layers: [{ name: 'front-hair', role: 'front-hair', x: at, y: 50, w: 100, h: 100 }, { name: 'face', role: 'face', x: at, y: 100, w: 100, h: 100 }, { name: 'neck', role: 'neck', x: at, y: 200, w: 100, h: 50 }, { name: 'topwear', role: 'topwear', x: at, y: 250, w: 100, h: 200 }, ...layers],
  partProfile: { parts },
}) as unknown as Playback
const part = { motion: 'flutter', anchor: [150, 260], bone: 'torso', material: 'ribbon', stiffness: 0.3, weight: 0.2 } as const
const TAILS: [number, number][][] = [[[150, 260], [140, 280], [130, 300]], [[150, 260], [160, 300.2]]]
const bow = (more: Partial<Taken> = {}): Taken => ({ image: { hash: 'bow', width: 60, height: 60 }, x: 120, y: 250, role: 'objects', mount: 'torso', label: null, motion: { ...part, anchor: [150, 260] }, chains: TAILS, ...more })

test('a piece of another figure brings its bones to where it sits here', () => {
  const [from, here] = [figure(100), figure(100)]
  const came = pieceFromFigure(here, [], from, bow(), '蝴蝶结')!
  const [dx, dy] = [came.piece.x - 120, came.piece.y - 250]
  assert.deepEqual(came.chains, TAILS.map(joints => joints.map(([x, y]) => [Math.round((x + dx) * 2) / 2, Math.round((y + dy) * 2) / 2])))
  assert.deepEqual(came.piece.motion?.anchor, [150 + dx, 260 + dy])
  const draft = withPiece({ changes: {}, unmatched: [] }, came)
  assert.deepEqual([draft.added, draft.chains], [[came.piece], { [came.piece.target]: came.chains }])
  assert.deepEqual(pieceFromFigure(here, [], from, bow({ chains: null }), '蝴蝶结'), { piece: came.piece })
})

test('one said to be still swings by the bones it brings', () => {
  const here = figure(100)
  const motion = (more: Partial<Taken>) => pieceFromFigure(here, [], here, bow(more), '结')!.piece.motion
  assert.deepEqual(motion({ motion: { ...part, motion: 'rigid' } as never }), { ...part, motion: 'sway' })
  assert.deepEqual([motion({ motion: null })?.motion, motion({ motion: null })?.anchor], ['flutter', TAILS[0][0]])
  assert.equal(motion({ motion: null, chains: null }), null)
})

test('its bones go with a piece an AI makes smaller and puts elsewhere', () => {
  const here = figure(100)
  const adding = { playback: here, nameless: '', brought: new Map([[0, { taken: bow(), from: here, name: '蝴蝶结' }]]) }
  const asked = figureDone({ changes: {}, unmatched: [] }, [], ['front-hair', 'topwear'], [{ do: 'add', figure: 'other', piece: 'topwear:bow', x: 350, y: 580, width: 30 } as never], adding)
  const [piece] = asked.added!
  assert.deepEqual(asked.chains![piece.target][0], [[350, 560], [340, 580], [330, 600]])
  // As the page has it once the smaller picture is drawn.
  const drawn = { ...asked, added: [finished(null, piece, { shape: piece.asks!.shape, image: { hash: 'small', width: 30, height: 30 }, middle: [15, 15] })] }
  const [first] = carried(asked, drawn).chains![piece.target]
  // Its middle was at 150, 280: the root 20 above it is 10 above it at half the size.
  assert.deepEqual(first, [[350, 570], [345, 580], [340, 590]])
})

test('the player is asked for the bones only it knows', () => {
  const layer = (name: string, role: string) => ({ name, role, piece: name, x: 0, y: 0, w: 9, h: 9 })
  const swinging = (name: string, more = {}) => ({ layer: name, separate: true, box: [0, 0, 9, 9], ...part, ...more })
  const playback = figure(100, [layer('topwear:bow', 'topwear'), layer('topwear:pin', 'topwear'), layer('topwear:tie', 'topwear'), layer('earwear:ring', 'earwear'), ...['a', 'b'].map(name => ({ ...layer(`topwear:tail-${name}`, 'topwear'), piece: 'topwear:tail' }))], [
    swinging('topwear:bow'), swinging('topwear:pin', { motion: 'rigid' }), swinging('topwear:tie', { chains: [{ joints: TAILS[0] }] }), swinging('earwear:ring'),
    swinging('topwear:tail-a', { chains: [{ joints: TAILS[0] }] }), swinging('topwear:tail-b'),
  ])
  assert.deepEqual(['topwear:bow', 'topwear:pin', 'topwear:tie', 'earwear:ring', 'topwear', 'nothing', 'topwear:tail'].map(target => layersToAsk(playback, target)), [['topwear:bow'], [], [], [], [], [], ['topwear:tail-a', 'topwear:tail-b']])
})
