import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Draft, EditRecord, Playback } from './edits.ts'
import { armRows, draftFrom, groundOf, hairRows, pieceRows, previewFrom, recordFrom, sameDraft, withChange } from './edits.ts'

const model = { upper: 50, fore: 40, rest: { shoulder: [5, 0, 0], elbow: [0, 50, 0], wrist: [0, 90, 0] }, raised: { shoulder: [0, 0, 0], elbow: [30, 40, 0], wrist: [30, 0, -1] } }
const arm = (gesture: string) => ({ name: `arm-variant-${gesture}-left`, role: 'arm-variant', side: 'L', x: 10, y: 100, w: 80, h: 90, armVariant: { gesture, model } })
const playback = {
  version: 9,
  layers: [
    { name: 'front-hair', role: 'front-hair', x: 0, y: 0, w: 100, h: 100 },
    { name: 'neckwear:ribbon', role: 'neckwear', piece: 'neckwear:ribbon', x: 40, y: 80, w: 20, h: 30 },
    { name: 'headwear:star', role: 'headwear', piece: 'headwear:star', x: 10, y: 0, w: 20, h: 20 },
    arm('wave'), arm('chin'),
  ],
  pieces: { pieces: [{ id: 'neckwear:ribbon', label: 'リボン' }, { id: 'headwear:star', label: '星' }] },
} as unknown as Playback
const rows = [...hairRows(playback), ...pieceRows(playback), ...armRows(playback)]
const chain: [number, number][] = [[50, 80], [48, 95], [46, 110]]
const draft: Draft = {
  changes: { 'headwear:star': { recolor: { hue: 20, saturation: 0, lightness: 0 } } },
  chains: { 'neckwear:ribbon': [chain] },
  hair: { 'front-hair': [{ x: 20, rootY: 10, tipY: 90 }] },
  anchors: { neckPivot: [50, 70], lidL: [12, 40] },
  arms: Object.fromEntries(['wave', 'chin'].map(gesture => [`arm-variant-${gesture}-left`, { shoulder: [18, 103], elbow: gesture === 'wave' ? [44, 141] : [40, 140], wrist: [40, 100] }])),
  turns: { 'front-hair:2 plus': { x: 6, y: -2, wide: 0.9, high: 1 } },
  unmatched: [],
}
const steps = recordFrom(draft, rows, 'one').steps

test('what is put by hand of how she moves is in the record, after everything that changes what is drawn', () => {
  assert.deepEqual(steps, [
    { op: 'recolor', target: 'headwear:star', hue: 20, saturation: 0, lightness: 0 },
    { op: 'chain', target: 'neckwear:ribbon', chains: [chain] },
    { op: 'strands', target: 'front-hair', strands: [{ x: 20, rootY: 10, tipY: 90 }] },
    { op: 'arm', target: 'wave', side: 'L', pose: 'rest', joint: 'shoulder', x: 18, y: 103 },
    { op: 'arm', target: 'wave', side: 'L', pose: 'raised', joint: 'elbow', x: 44, y: 141 },
    { op: 'anchor', target: 'lidL', y: 40 },
    { op: 'anchor', target: 'neckPivot', x: 50, y: 70 },
    { op: 'turn', target: 'front-hair:2', way: 'plus', x: 6, y: -2, wide: 0.9, high: 1 },
  ])
})

test('a saved record is the same draft again', () => {
  const read = draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'one' }, steps }, rows)
  assert.deepEqual(read.unmatched, [])
  assert.ok(sameDraft(read, draft, rows))
  assert.deepEqual([read.chains, read.hair, read.arms, read.turns], [draft.chains, draft.hair, draft.arms, draft.turns])
})

test('a joint put back leaves no step', () => {
  const arms = { 'arm-variant-wave-left': { shoulder: [15, 100], elbow: [40, 140], wrist: [40, 100] } } as Draft['arms']
  assert.deepEqual(recordFrom({ changes: {}, arms, unmatched: [] }, rows, 'one').steps, [])
})

test('a piece made still, or taken off, does not swing by bones it had put', () => {
  for (const change of [{ removed: true }, { motion: null }]) {
    const now = { ...draft, changes: { 'neckwear:ribbon': change } }
    assert.ok(!recordFrom(now, rows, 'one').steps.some(step => step.op === 'chain'))
    assert.deepEqual(previewFrom(now, rows, null).chains, {})
  }
  assert.deepEqual(previewFrom(draft, rows, null).chains, { 'neckwear:ribbon': [chain] })
})

test('steps of what is not changed here are kept as they are', () => {
  const others = [
    { op: 'chain', target: 'neckwear:ribbon', chains: null },
    { op: 'chain', target: 'neckwear:gone', chains: [chain] },
    { op: 'arm', target: 'wave', side: 'L', pose: 'rest', joint: 'elbow', x: 1, y: 2 },
    { op: 'arm', target: 'point', side: 'L', pose: 'rest', joint: 'shoulder', x: 1, y: 2 },
    { op: 'anchor', target: 'neckTop', y: 9 },
  ] as EditRecord['steps']
  const read = draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'one' }, steps: others }, rows)
  assert.deepEqual(recordFrom(read, rows, 'one').steps, others)
})

test('two turns of one part add up', () => {
  const turn = { op: 'turn', target: 'face', way: 'up', x: 3, y: 1, wide: 1.5, high: 1 } as const
  const read = draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'one' }, steps: [turn, { ...turn, wide: 2 }] }, rows)
  assert.deepEqual(read.turns, { 'face up': { x: 6, y: 2, wide: 3, high: 1 } })
})

test('a layer is drawn over on her as she is, whatever moves by hand', () => {
  assert.deepEqual(groundOf(draft, rows, 'one').steps, [])
})

const readOf = (steps: unknown[]) => draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'one' }, steps } as EditRecord, rows)
const written = (draft: Draft) => recordFrom(draft, rows, 'one').steps

test('a step kept as it was does not undo what the draft says of the same since', () => {
  const kept = [{ op: 'chain', target: 'neckwear:ribbon', chains: null }, { op: 'strands', target: 'front-hair', strands: [] }]
  const read = readOf(kept)
  assert.deepEqual(written(read), kept)
  assert.deepEqual(written({ ...read, chains: draft.chains, hair: draft.hair }), steps.filter(({ op }) => op === 'chain' || op === 'strands'))
})

test('turns that make more together than one step may stay two', () => {
  const turn = { op: 'turn', target: 'front-hair:2', way: 'plus', x: 1, y: 0, high: 1 }
  assert.deepEqual(written(readOf([{ ...turn, wide: 2 }, { ...turn, wide: 1.5 }])), [{ ...turn, x: 2, wide: 3 }])
  const far = [{ ...turn, wide: 3 }, { ...turn, wide: 2 }]
  assert.deepEqual(written(readOf(far)), far)
})

test('bones put in a piece made still before them are not lost', () => {
  const both = [{ op: 'motion', target: 'neckwear:ribbon', motion: null }, { op: 'chain', target: 'neckwear:ribbon', chains: [chain] }]
  assert.deepEqual(written(readOf(both)), both)
})

test('bones a record takes away again are not brought back', () => {
  const [put, bind] = [steps.find(({ op }) => op === 'chain'), steps.find(({ op }) => op === 'strands')]
  const read = readOf([put, { op: 'chain', target: 'neckwear:ribbon', chains: null }, bind, { op: 'strands', target: 'front-hair', strands: [] }])
  assert.deepEqual([read.chains, read.hair], [undefined, undefined])
  assert.deepEqual(written(read), [{ op: 'chain', target: 'neckwear:ribbon', chains: null }, { op: 'strands', target: 'front-hair', strands: [] }])
})

test('a kept step of a whole role comes before the bones put in one of its layers', () => {
  const whole = { op: 'chain', target: 'neckwear', chains: null }
  assert.deepEqual(written({ ...readOf([whole]), chains: draft.chains }), [whole, { op: 'chain', target: 'neckwear:ribbon', chains: [chain] }])
})

test('turns that go further together than there is room stay two', () => {
  const far = [1, 2].map(() => ({ op: 'turn', target: 'front-hair:2', way: 'plus', x: 10000, y: 0, wide: 1, high: 1 }))
  assert.deepEqual(written(readOf(far)), far)
})

const bonedPart = { name: 'ribbon', layer: 'neckwear:ribbon', separate: true, box: [40, 80, 60, 110], anchor: [50, 80], bone: 'chest', motion: 'sway', material: 'ribbon', stiffness: 0.3, weight: 0.3, chains: [{ joints: chain }] }
const bonedRows = (motion: string) => pieceRows({ ...playback, partProfile: { parts: [{ ...bonedPart, motion }] } } as unknown as Playback)
const goes = (motion: string) => ({ motion: { motion, anchor: [50, 80], bone: 'chest', material: 'solid', stiffness: 0.9, weight: 0.5 } }) as Draft['changes'][string]

test('a piece the package gives bones goes with the body once it is told to, and swings by them again when it is not', () => {
  const rows = bonedRows('sway')
  const still = withChange({ changes: {}, unmatched: [] }, 'neckwear:ribbon', goes('rigid'))
  const steps = recordFrom(still, rows, 'one').steps
  assert.deepEqual(steps.map(({ op }) => op), ['motion', 'chain'])
  assert.deepEqual(steps[1], { op: 'chain', target: 'neckwear:ribbon', chains: null })
  const read = draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'one' }, steps }, rows)
  assert.deepEqual(read.unmatched, [])
  assert.deepEqual(recordFrom(withChange(read, 'neckwear:ribbon', goes('dangle')), rows, 'one').steps.map(({ op }) => op), ['motion'])
  assert.deepEqual(recordFrom(withChange(read, 'neckwear:ribbon', undefined), rows, 'one').steps, [])
})

test('a part said to be still that the package gives bones is shown swinging, as it does', () => {
  assert.equal(bonedRows('rigid').find(({ target }) => target === 'neckwear:ribbon')!.motion!.motion, 'sway')
})

const pairOf = (parts: object[] = []) => pieceRows({ version: 7, layers: ['earwear.l', 'earwear.r'].map(name => ({ name, role: 'earwear', x: 0, y: 0, w: 10, h: 20 })), partProfile: { parts } } as unknown as Playback)
const chainOf = (target: string, chains: typeof chain[] | null = [chain]) => ({ op: 'chain', target, chains })
const motionOf = (target: string, motion: Draft['changes'][string]['motion']) => ({ op: 'motion', target, motion })
const readOn = (rows: ReturnType<typeof pieceRows>, steps: object[]) => draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'one' }, steps } as EditRecord, rows)
const stepsOn = (rows: ReturnType<typeof pieceRows>, draft: Draft) => recordFrom(draft, rows, 'one').steps as object[]

test('bones kept from a record do not swing a piece made still since, and are there again when that is taken back', () => {
  const rows = pairOf()
  for (const kept of [[chainOf('earwear')], [motionOf('earwear', null), chainOf('earwear.l')]]) {
    const read = readOn(rows, kept)
    assert.deepEqual(stepsOn(rows, read), kept)
    const swings = withChange(read, 'earwear', goes('sway'))
    for (const still of [null, goes('rigid').motion]) assert.deepEqual(stepsOn(rows, withChange(swings, 'earwear', { motion: still })), [motionOf('earwear', still)])
    // One made still another way than it was.
    assert.deepEqual(stepsOn(rows, withChange(read, 'earwear', goes('rigid'))), [motionOf('earwear', goes('rigid').motion)])
    assert.deepEqual(stepsOn(rows, withChange(withChange(read, 'earwear', { motion: null }), 'earwear', undefined)), kept.filter(({ op }) => op === 'chain'))
  }
})

test('a record that says otherwise of the bones the package gives is written as it was read', () => {
  const rigid = motionOf('neckwear:ribbon', goes('rigid').motion)
  const other = [[60, 80], [60, 100]] as typeof chain
  for (const steps of [
    [rigid],
    [rigid, chainOf('neckwear:ribbon', [other])],
    [rigid, chainOf('neckwear:ribbon', null), chainOf('neckwear:ribbon', [other])],
    [chainOf('neckwear:ribbon', null)],
  ]) assert.deepEqual(stepsOn(bonedRows('sway'), readOn(bonedRows('sway'), steps)), steps)
  const both = pairOf(['earwear.l', 'earwear.r'].map(layer => ({ ...bonedPart, layer })))
  const whole = [motionOf('earwear', goes('rigid').motion), chainOf('earwear', null)]
  assert.deepEqual(stepsOn(both, readOn(both, whole)), whole)
  // And with another change made to it, it is not taken for made still by hand.
  const read = readOn(bonedRows('sway'), [rigid])
  const named = withChange(read, 'neckwear:ribbon', { ...read.changes['neckwear:ribbon'], name: 'x' })
  assert.deepEqual(stepsOn(bonedRows('sway'), named), [rigid, { op: 'rename', target: 'neckwear:ribbon', label: 'x' }])
})

test('bones kept of a piece added go when it is made still', () => {
  const add = { op: 'add', target: 'neckwear:new', label: 'n', image: 'i', x: 0, y: 0, mount: 'topwear', above: 'topwear' }
  const read = readOn(rows, [add, chainOf('neckwear:new')])
  assert.deepEqual(read.unmatched, [chainOf('neckwear:new')])
  const still = { ...read, added: [{ ...read.added![0], motion: goes('rigid').motion!, boneless: true as const }] }
  assert.deepEqual(stepsOn(rows, still), [{ ...add, motion: goes('rigid').motion }])
})

test('the layers a piece swings in, and those it has bones in, are told', () => {
  const [row] = pairOf([{ ...bonedPart, layer: 'earwear.l' }, { ...bonedPart, layer: 'earwear.r', motion: 'rigid', chains: undefined }])
  assert.deepEqual([row.boned, row.swinging], [['earwear.l'], ['earwear.l']])
  // A shoe takes no bones, whatever its part says.
  const [shoe] = pieceRows({ version: 7, layers: [{ name: 'footwear', role: 'footwear' }], partProfile: { parts: [{ ...bonedPart, layer: 'footwear', motion: 'rigid' }] } } as unknown as Playback)
  assert.deepEqual([shoe.boned, shoe.motion!.motion], [undefined, 'rigid'])
})
