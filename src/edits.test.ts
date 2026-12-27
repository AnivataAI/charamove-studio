import type { Added, Assigned, Draft, Playback } from './edits.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { areaIds, carried, bodyReferences, cutOtherwise, defaultMount, draftFrom, hairRows, joinedLayers, mountTarget, moved, motionFor, mountsFor, newPieceId, pieceRows, previewFrom, recordFrom, rowOfLayer, sameDraft, sitsOnHead, sizedAs, splitKinds, withChange, withSplit } from './edits.ts'
import { touchedBetween } from './figureLog.ts'

/** A package split the old way, as the site's figures are today. */
const coarse: Playback = {
  version: 7,
  layers: [
    { name: 'back-hair', role: 'back-hair' },
    { name: 'handwear-L', role: 'handwear' },
    { name: 'topwear', role: 'topwear' },
    { name: 'neckwear', role: 'neckwear' },
    { name: 'face', role: 'face' },
    { name: 'recovered-earwear', role: 'earwear' },
    { name: 'recovered-earwear-2', role: 'earwear' },
    { name: 'headwear', role: 'headwear' },
    { name: 'headwear.clip', role: 'headwear' },
  ],
}

/** A package split piece by piece (version 9). */
const split: Playback = {
  version: 9,
  layers: [
    { name: 'skin', role: 'topwear', piece: 'skin' },
    { name: 'topwear:cardigan', role: 'topwear', piece: 'topwear:cardigan' },
    { name: 'topwear:cardigan.lining', role: 'topwear', piece: 'topwear:cardigan' },
    { name: 'topwear:bow', role: 'topwear', piece: 'topwear:bow' },
    { name: 'earwear:birdcage@l', role: 'earwear', piece: 'earwear:birdcage@l' },
  ],
  pieces: { pieces: [
    { id: 'skin', kind: 'body' },
    { id: 'topwear:cardigan', label: '开衫', kind: 'garment' },
    { id: 'topwear:bow', label: '领结', kind: 'accessory' },
    { id: 'earwear:birdcage@l', label: '鸟笼耳饰', kind: 'accessory' },
  ] },
}

test('an old split gives a row per worn layer; a garment holding skin is shown, not changed', () => {
  const rows = pieceRows(coarse)
  assert.deepEqual(rows.map(row => [row.target, row.ordinal, row.holdsSkin]), [
    ['topwear', undefined, true],
    ['neckwear', undefined, false],
    ['recovered-earwear', 1, false],
    ['recovered-earwear-2', 2, false],
    ['headwear', undefined, false],
  ])
  assert.deepEqual(rows.find(row => row.target === 'headwear')?.layers, ['headwear', 'headwear.clip'])
})

test('a piece split gives a row per piece, with its label; the body is not one', () => {
  const rows = pieceRows(split)
  assert.deepEqual(rows.map(row => [row.target, row.label, row.layers.length, row.holdsSkin]), [
    ['topwear:cardigan', '开衫', 2, false],
    ['topwear:bow', '领结', 1, false],
    ['earwear:birdcage@l', '鸟笼耳饰', 1, false],
  ])
  assert.equal(rowOfLayer(rows, 'topwear:cardigan.lining')?.target, 'topwear:cardigan')
})

test('a draft is one whole record: places, then what is off, then colours, then what fit nothing', () => {
  const rows = pieceRows(split)
  let draft = draftFrom(undefined, rows)
  draft = withChange(draft, 'earwear:birdcage@l', { removed: true })
  draft = withChange(draft, 'topwear:bow', { recolor: { hue: 120, saturation: 0, lightness: -10 }, order: { above: 'front-hair' } })
  draft = withChange(draft, 'topwear:bow', { ...draft.changes['topwear:bow'], motion: null })
  draft = { ...draft, unmatched: [{ op: 'remove', target: 'headwear:gone' }] }
  const record = recordFrom(draft, rows, 'portrait')
  assert.deepEqual(record, {
    recordVersion: 1,
    basis: { sourceMasterAssetId: 'portrait' },
    steps: [
      { op: 'order', target: 'topwear:bow', above: 'front-hair' },
      { op: 'motion', target: 'topwear:bow', motion: null },
      { op: 'remove', target: 'earwear:birdcage@l' },
      { op: 'recolor', target: 'topwear:bow', hue: 120, saturation: 0, lightness: -10 },
      { op: 'remove', target: 'headwear:gone' },
    ],
  })

  // Read back, as the package stores it (keys sorted), it is the same draft and the same record.
  const stored = JSON.parse(JSON.stringify(record, (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
    : value))
  const { boneless, ...bow } = draft.changes['topwear:bow']
  assert.equal(boneless, true)
  assert.deepEqual(draftFrom(stored, rows), { ...draft, changes: { ...draft.changes, 'topwear:bow': bow } })
  assert.ok(sameDraft(draftFrom(stored, rows), draft, rows))
  // Nor does one who looks at who changed what see another change in it.
  assert.deepEqual(touchedBetween(draft, draftFrom(stored, rows)), [])
  assert.ok(!sameDraft(draftFrom(undefined, rows), draft, rows))
})

test('a change undone leaves nothing behind; a colour of no shift is no step', () => {
  const rows = pieceRows(coarse)
  let draft = withChange(draftFrom(undefined, rows), 'neckwear', { recolor: { hue: 0, saturation: 0, lightness: 0 } })
  assert.deepEqual(draft.changes, {})
  draft = withChange(draft, 'neckwear', { removed: true })
  draft = withChange(draft, 'neckwear', { removed: false })
  assert.deepEqual(recordFrom(draft, rows, 'p').steps, [])
})

test('the preview hides what is off, shifts what is recoloured and marks the chosen piece', () => {
  const rows = pieceRows(split)
  let draft = withChange(draftFrom(undefined, rows), 'topwear:cardigan', { recolor: { hue: 30, saturation: 10, lightness: 0 } })
  draft = withChange(draft, 'earwear:birdcage@l', { removed: true, recolor: { hue: 90, saturation: 0, lightness: 0 } })
  assert.deepEqual(previewFrom(draft, rows, 'topwear:bow'), {
    hidden: ['earwear:birdcage@l'],
    recolor: [{ layers: ['topwear:cardigan', 'topwear:cardigan.lining'], piece: 'topwear:cardigan', hue: 30, saturation: 10, lightness: 0 }],
    selected: ['topwear:bow'],
    chains: {},
  })
})

test('on an old split, a layer named for its role is the whole class, as the edit program reads it', () => {
  const rows = pieceRows({ version: 7, layers: [
    { name: 'earwear', role: 'earwear' },
    { name: 'recovered-earwear', role: 'earwear' },
    { name: 'neckwear', role: 'neckwear' },
  ] })
  assert.deepEqual(rows.map(row => [row.target, row.layers, row.ordinal]), [
    ['earwear', ['earwear', 'recovered-earwear'], undefined],
    ['neckwear', ['neckwear'], undefined],
  ])
})

test('a v9 layer with a coarse piece name merges with unsplit remnants of the same role', () => {
  const rows = pieceRows({ version: 9, layers: [
    { name: 'earwear.a', role: 'earwear', piece: 'earwear' },
    { name: 'recovered-earwear', role: 'earwear' },
  ] })
  assert.deepEqual(rows.map(row => [row.target, row.layers]), [
    ['earwear', ['earwear.a', 'recovered-earwear']],
  ])
})

const sway = { motion: 'sway' as const, anchor: [1, 2] as [number, number], bone: 'head', material: 'cloth', stiffness: 0.5, weight: 0.5 }

test('how a piece moves reads back as the change it was; one that names nothing here can be cleared', () => {
  const rows = pieceRows(split)
  const stored = { recordVersion: 1 as const, basis: { sourceMasterAssetId: 'p' }, steps: [
    { op: 'motion' as const, target: 'topwear:bow', motion: sway },
    { op: 'remove' as const, target: 'earwear:birdcage@l' },
  ] }
  const draft = draftFrom(stored, rows)
  assert.deepEqual(draft.changes['topwear:bow'], { motion: sway })
  assert.deepEqual(draft.unmatched, [])
  assert.deepEqual(recordFrom(draft, rows, 'p'), stored)
  assert.ok(sameDraft(draft, draftFrom(JSON.parse(JSON.stringify(recordFrom(draft, rows, 'p'))), rows), rows))
  const gone = { op: 'motion' as const, target: 'headwear:gone', motion: null }
  assert.deepEqual(draftFrom({ ...stored, steps: [gone] }, rows).unmatched, [gone])
})

test('picking a motion keeps the part\'s own anchor and bone; a new one hangs from the top middle', () => {
  const rows = pieceRows({
    version: 7,
    layers: [
      { name: 'recovered-earwear', role: 'earwear', x: 100, y: 200, w: 40, h: 80 },
      { name: 'neckwear', role: 'neckwear', x: 10, y: 20, w: 30, h: 10 },
    ],
    partProfile: { parts: [{ layer: 'recovered-earwear', motion: 'dangle', anchor: [120, 205], bone: 'head', material: 'metal', stiffness: 0.7, weight: 0.6 }] },
  })
  const [ear, neck] = rows
  assert.equal(ear.motion?.motion, 'dangle')
  assert.deepEqual(motionFor(ear, 'dangle'), ear.motion, 'the same kind keeps its springs')
  assert.deepEqual(motionFor(ear, 'flutter'), { motion: 'flutter', anchor: [120, 205], bone: 'head', material: 'metal', stiffness: 0.2, weight: 0.25 })
  assert.deepEqual(motionFor(neck, 'sway'), { motion: 'sway', anchor: [25, 20], bone: 'chest', material: 'cloth', stiffness: 0.5, weight: 0.5 })
  assert.equal(motionFor(ear, 'dangle', { ...ear.motion!, stiffness: 0.3 }).stiffness, 0.3, 'the draft\'s springs stay')
})

test('pieces of one kind without labels are numbered', () => {
  const rows = pieceRows({ version: 9, layers: [
    { name: 'earwear:a', role: 'earwear', piece: 'earwear:a' },
    { name: 'earwear:b', role: 'earwear', piece: 'earwear:b' },
  ], pieces: { pieces: [{ id: 'earwear:a', kind: 'accessory' }, { id: 'earwear:b', kind: 'accessory' }] } })
  assert.deepEqual(rows.map(row => row.ordinal), [1, 2])
})

test('moving parts that hang from different places are not given one motion', () => {
  const part = { motion: 'dangle' as const, bone: 'head', material: 'metal', stiffness: 0.7, weight: 0.6 }
  const [both] = pieceRows({ version: 7, layers: [
    { name: 'earwear', role: 'earwear', x: 0, y: 0, w: 10, h: 10 },
    { name: 'recovered-earwear', role: 'earwear', x: 50, y: 0, w: 10, h: 10 },
  ], partProfile: { parts: [{ ...part, layer: 'earwear', anchor: [5, 0] }, { ...part, layer: 'recovered-earwear', anchor: [55, 0] }] } })
  assert.equal(both.mixedParts, true)
  assert.deepEqual(both.hangsFrom, [5, 0], 'a new part hangs from the first layer, as the edit program makes it')
})

test('an added piece is one add step, first; read back it is the same piece', () => {
  const rows = pieceRows(coarse)
  const pin = { target: 'headwear:added-a', label: '珍珠发夹', image: 'f'.repeat(64), width: 20, height: 10, x: 5, y: 6, mount: 'front-hair', place: { above: 'front-hair' }, motion: null }
  const draft = withChange({ changes: {}, added: [pin], unmatched: [] }, 'neckwear', { removed: true })
  const record = recordFrom(draft, rows, 'p')
  assert.deepEqual(record.steps, [
    { op: 'add', target: 'headwear:added-a', label: '珍珠发夹', image: 'f'.repeat(64), x: 5, y: 6, mount: 'front-hair', above: 'front-hair' },
    { op: 'remove', target: 'neckwear' },
  ])
  const back = draftFrom(record, rows)
  assert.deepEqual(back.added, [{ ...pin, width: 0, height: 0 }], 'the picture\'s size is not in the step')
  assert.ok(sameDraft(back, draft, rows))
})

test('the colour of an added piece is a step after it, and read back it is that piece’s', () => {
  const rows = pieceRows(coarse)
  const pin = { target: 'headwear:added-a', label: '夹', image: 'f'.repeat(64), width: 20, height: 10, x: 5, y: 6, mount: 'front-hair', place: { above: 'front-hair' }, motion: null }
  const recolor = { hue: 40, saturation: -10, lightness: 5, tint: { color: '#aabbcc', strength: 60 } }
  const draft: Draft = { changes: {}, added: [{ ...pin, recolor }, { ...pin, target: 'headwear:added-b' }], unmatched: [] }
  const record = recordFrom(draft, rows, 'm')
  assert.deepEqual(record.steps.map(({ op, target }) => [op, target]), [['add', 'headwear:added-a'], ['add', 'headwear:added-b'], ['recolor', 'headwear:added-a']])
  const back = draftFrom(record, rows)
  assert.deepEqual([back.added!.map(piece => piece.recolor), back.unmatched, back.changes], [[recolor, undefined], [], {}])
  assert.deepEqual(previewFrom(back, rows, null).recolor, [{ layers: ['headwear:added-a'], piece: 'headwear:added-a', ...recolor }])
})

test('mounts follow the class and the layers the figure has; new ids are free and carry the side', () => {
  const playback = { version: 7, layers: [
    { name: 'front-hair', role: 'front-hair' }, { name: 'face', role: 'face' },
    { name: 'ears-L', role: 'ears', side: 'L' }, { name: 'neck', role: 'neck' }, { name: 'topwear', role: 'topwear' },
  ] }
  assert.deepEqual(mountsFor('earwear', playback), ['front-hair', 'face', 'ears@l'])
  assert.deepEqual(mountsFor('neckwear', playback), ['neck', 'torso', 'waist'])
  assert.equal(defaultMount('objects', playback), 'torso')
  assert.equal(mountTarget('torso', playback), 'topwear')
  assert.equal(mountTarget('ears@l', playback), 'ears')
  assert.equal(mountTarget('topwear:bow', playback), 'topwear:bow')
  assert.equal(mountTarget('torso', split), 'topwear:bow', 'split into pieces, the topmost piece: a role names no layer that is one')
  assert.equal(mountTarget('torso', { version: 9, layers: [{ name: 'a', role: 'topwear', piece: 'topwear:a', z: 5 }, { name: 'b', role: 'topwear', z: 2 }] }), 'topwear:a', 'by z, not by order')
  assert.equal(newPieceId('earwear', 'ears@l', playback), 'earwear:added-a@l')
  const first = { target: 'headwear:added-a', label: '', image: '', width: 0, height: 0, x: 0, y: 0, mount: 'face', place: { above: 'face' }, motion: null }
  assert.equal(newPieceId('headwear', 'face', playback, [first]), 'headwear:added-b')
  const many: typeof first[] = []
  for (let n = 0; n < 40; n += 1) many.push({ ...first, target: newPieceId('headwear', 'face', playback, many) })
  assert.ok(many.every(piece => !/-(l|r)$/.test(piece.target)), 'no slug ends as a side')
  assert.equal(new Set(many.map(piece => piece.target)).size, 40)
  const swinging = { ...first, x: 10, y: 20, motion: { motion: 'sway' as const, anchor: [15, 20] as [number, number], bone: 'head', material: 'cloth', stiffness: 0.5, weight: 0.5 } }
  assert.deepEqual(moved(swinging, 5, -30).motion?.anchor, [20, -10], 'the anchor moves with the piece')
  assert.equal(moved(swinging, 1e9, 0).x, 16384)
})

test('a piece can be placed against the front hair, in one layer or cut into locks', () => {
  assert.deepEqual(bodyReferences(coarse), ['back-hair', 'face'])
  const locks: Playback = { version: 9, layers: [{ name: 'front-hair-1', role: 'front-hair' }, { name: 'front-hair-2', role: 'front-hair' }, { name: 'neck', role: 'neck' }] }
  assert.deepEqual(bodyReferences(locks), ['front-hair', 'neck'])
})

test('where a taken piece sat is read from what it is worn on, then from its class', () => {
  assert.equal(sitsOnHead('objects', 'front-hair'), true, 'a pin added as an object, worn on the fringe')
  assert.equal(sitsOnHead('objects', 'ears@l'), true)
  assert.equal(sitsOnHead('objects', 'torso'), false)
  assert.equal(sitsOnHead('objects', 'headwear:crown'), true, 'worn on another piece')
  assert.equal(sitsOnHead('objects', 'eyewear:glasses'), true)
  assert.equal(sitsOnHead('objects', 'topwear:bow@r'), false)
  assert.equal(sitsOnHead('headwear', null), true)
  assert.equal(sitsOnHead('topwear', null), false)
})

test('a dye goes with the colour change, only when it does something', () => {
  const rows = pieceRows(coarse)
  const target = rows[0].target
  const dyed = (tint: { color: string, strength: number } | undefined) => withChange(draftFrom(undefined, rows), target, { recolor: { hue: 0, saturation: 0, lightness: 0, tint } })
  const tint = { color: '#e6a0b4', strength: 80 }
  const steps = recordFrom(dyed(tint), rows, 'm').steps
  assert.deepEqual(steps, [{ op: 'recolor', target, hue: 0, saturation: 0, lightness: 0, tint }])
  assert.deepEqual(previewFrom(dyed(tint), rows, null).recolor, [{ layers: rows[0].layers, piece: target, hue: 0, saturation: 0, lightness: 0, tint }])
  assert.deepEqual(draftFrom({ recordVersion: 1, basis: { sourceMasterAssetId: 'm' }, steps }, rows), dyed(tint))
  assert.deepEqual(dyed({ ...tint, strength: 0 }).changes, {})
  // No dye: the field is left out, not undefined (the player takes it as it is given).
  const shifted = withChange(draftFrom(undefined, rows), target, { recolor: { hue: 5, saturation: 0, lightness: 0, tint: undefined } })
  assert.equal('tint' in previewFrom(shifted, rows, null).recolor[0], false)
})

test('of pieces taken off together, one drawn only inside another goes first, whatever order they are drawn in', () => {
  const layers = ['hat', 'ribbon', 'pin'].map(name => ({ name: `headwear:${name}`, role: 'headwear', piece: `headwear:${name}` }))
  const [hat, ribbon, pin] = layers.map(layer => layer.name)
  // A pin on a ribbon on a hat.
  const clips = [{ layers: [ribbon], inside: [hat] }, { layers: [pin], inside: [ribbon] }]
  const taken = (version: number, off: string[], drawing = { clips }) =>
    recordFrom({ changes: Object.fromEntries(off.map(target => [target, { removed: true }])), unmatched: [] }, pieceRows({ version, layers, drawing }), 'p').steps.map(step => 'target' in step && step.target)
  assert.deepEqual(taken(10, [hat, ribbon, pin]), [pin, ribbon, hat])
  assert.deepEqual(taken(10, [ribbon, hat]), [ribbon, hat])
  // Before version 10 the field means nothing.
  assert.deepEqual(taken(9, [hat, ribbon, pin]), [hat, ribbon, pin])
  // Each inside the other's: both are written once (neither can go first, so both are passed over when applied).
  assert.deepEqual(taken(10, [hat, ribbon], { clips: [{ layers: [ribbon], inside: [hat] }, { layers: [hat], inside: [ribbon] }] }).sort(), [hat, ribbon])
})

test('a draft read back has the sizes already learnt of its added pictures', () => {
  const piece = { target: 'earwear:a', label: 'A', image: 'one', width: 0, height: 0, x: 1, y: 2, mount: 'face', place: { above: 'face' }, motion: null }
  const known = { changes: {}, unmatched: [], added: [{ ...piece, target: 'earwear:b', width: 30, height: 40 }] }
  const sized = sizedAs({ changes: {}, unmatched: [], added: [piece, { ...piece, image: 'other' }] }, known)
  assert.deepEqual(sized.added!.map(({ width, height }) => [width, height]), [[30, 40], [0, 0]])
})

test('her hair is a row for the front and one for the back, its pictures drawn over and read back', () => {
  const playback: Playback = { version: 10, layers: [{ name: 'back-hair', role: 'back-hair' }, { name: 'front-hair-1', role: 'front-hair' }, { name: 'face', role: 'face' }, { name: 'front-hair-2', role: 'front-hair' }] }
  const rows = hairRows(playback)
  assert.deepEqual(rows.map(({ target, layers }) => [target, layers]), [['front-hair', ['front-hair-1', 'front-hair-2']], ['back-hair', ['back-hair']]])
  const draft = withChange(draftFrom(undefined, rows), 'front-hair', { redrawn: { 'front-hair-2': { of: 'a', image: 'b' } } })
  const record = recordFrom(draft, rows, 'm')
  assert.deepEqual(record.steps, [{ op: 'replace', target: 'front-hair-2', of: 'a', image: 'b' }])
  assert.deepEqual(draftFrom(record, rows), draft)
  const off = { op: 'remove' as const, target: 'front-hair' }
  assert.deepEqual(draftFrom({ ...record, steps: [off] }, rows), { changes: {}, unmatched: [off] })
  assert.deepEqual(hairRows({ version: 10, layers: [{ name: 'face', role: 'face' }] }), [])
})

test('the bones of a new piece go with it: moved, sized, renamed, and dropped', () => {
  const piece: Added = { target: 'headwear:added-a', label: '', image: 'one', width: 10, height: 20, x: 100, y: 50, mount: 'front-hair', place: { above: 'front-hair' }, motion: null }
  const before: Draft = { changes: {}, unmatched: [], added: [piece], chains: { 'headwear:added-a': [[[100, 50], [105, 70]]], other: [[[1, 1], [2, 2]]] } }
  const other = { other: before.chains!.other }
  const after = (next: Added[]) => carried(before, { ...before, added: next }).chains
  assert.deepEqual(after([{ ...piece, x: 110, y: 45 }]), { ...other, 'headwear:added-a': [[[110, 45], [115, 65]]] })
  // Drawn twice as large, turned a quarter and mirrored, about its middle (105, 60).
  const shape = { image: 'one', width: 10, height: 20, scale: 100, turn: 0, flip: false }
  assert.deepEqual(after([{ ...piece, image: 'two', width: 20, height: 40, x: 95, y: 40, shape: { ...shape, scale: 200, middle: [10, 20] } }]), { ...other, 'headwear:added-a': [[[95, 40], [105, 80]]] })
  assert.deepEqual(after([{ ...piece, image: 'two', width: 20, height: 10, x: 95, y: 55, shape: { ...shape, turn: 90, middle: [10, 5] } }]), { ...other, 'headwear:added-a': [[[115, 55], [95, 60]]] })
  assert.deepEqual(after([{ ...piece, image: 'two', shape: { ...shape, flip: true, middle: [5, 10] } }]), { ...other, 'headwear:added-a': [[[110, 50], [105, 70]]] })
  assert.deepEqual(after([{ ...piece, target: 'headwear:added-b@l' }]), { ...other, 'headwear:added-b@l': [[[100, 50], [105, 70]]] })
  assert.deepEqual(after([]), other)
  // Nothing of the pieces changed: the same draft.
  const same = { ...before, joints: { nose: [1, 1] as [number, number] } }
  assert.deepEqual(carried(before, same), same)
})

/** `split` with a brooch cut out of the cardigan, as the edit program leaves it. */
const cutOut: Playback = {
  version: 9,
  layers: [...split.layers, { name: 'objects:split-a', role: 'objects', piece: 'objects:split-a' }, { name: 'objects:split-a.brush', role: 'objects', piece: 'objects:split-a' }],
  pieces: { pieces: [...split.pieces!.pieces!, { id: 'objects:split-a', label: '胸针', kind: 'accessory' }] },
}
const brooch = { target: 'objects:split-a', label: '胸针', from: 'topwear:cardigan', mask: 'm', x: 10, y: 20, mount: 'torso' }

test('what was split off is a row, whether or not the package has it cut out', () => {
  const told = withSplit(pieceRows(split), [brooch])
  const there = withSplit(pieceRows(cutOut), [brooch])
  for (const rows of [told, there]) {
    const row = rows.find(({ target }) => target === 'objects:split-a')!
    assert.deepEqual([row.label, row.role, row.holdsSkin, row.split, row.layers[0]], ['胸针', 'objects', false, true, 'objects:split-a'])
    assert.equal(rows.filter(({ split }) => split).length, 1)
  }
  assert.equal(withSplit(told, [brooch]).length, told.length)
})

test('its colour, its place and its being taken off are kept in the record, on the bare base too, and read back', () => {
  const draft: Draft = { changes: { 'objects:split-a': { recolor: { hue: 40, saturation: 0, lightness: 0 }, order: { above: 'topwear:bow' }, name: '星星' } }, assigned: [brooch], unmatched: [] }
  const bare = recordFrom(draft, pieceRows(split), 'm')
  assert.deepEqual(bare.steps.map(step => step.op), ['assign', 'order', 'recolor'])
  assert.deepEqual(bare.steps, recordFrom(draft, withSplit(pieceRows(cutOut), [brooch]), 'm').steps)
  assert.equal(bare.steps[0].op === 'assign' && bare.steps[0].label, '星星', 'renamed where it is made')
  const read = draftFrom(bare, pieceRows(split))
  assert.deepEqual([read.unmatched, read.changes['objects:split-a'].recolor?.hue], [[], 40])
  assert.ok(sameDraft(read, draft, pieceRows(split)))
  const off = recordFrom({ ...draft, changes: { 'objects:split-a': { removed: true } } }, pieceRows(split), 'm')
  assert.deepEqual(off.steps.map(step => step.op), ['assign', 'remove'])
  assert.ok(draftFrom(off, pieceRows(split)).changes['objects:split-a'].removed)
  // A layer more was moved into is drawn over by the name the edit program gives it.
  const joined: Draft = { changes: { 'topwear:bow': { redrawn: { 'topwear:bow.brush': { of: 'a', image: 'b' } } } }, assigned: [{ target: 'topwear:bow', from: 'topwear:cardigan', mask: 'n', x: 1, y: 1 }], unmatched: [] }
  assert.deepEqual(draftFrom(recordFrom(joined, pieceRows(split), 'm'), pieceRows(split)).changes, joined.changes)
})

test('put back, it takes along what was changed of it and what was cut out of it', () => {
  const inner = { ...brooch, target: 'objects:split-b', from: 'objects:split-a' }
  const draft: Draft = { changes: { 'objects:split-a': { removed: true }, 'topwear:bow': { order: { above: 'objects:split-a' }, recolor: { hue: 5, saturation: 0, lightness: 0 } } }, assigned: [brooch, inner], unmatched: [] }
  const back = carried(draft, { ...draft, assigned: [inner] })
  assert.deepEqual([back.assigned, JSON.parse(JSON.stringify(back.changes))], [undefined, { 'topwear:bow': { recolor: { hue: 5, saturation: 0, lightness: 0 } } }])
  assert.deepEqual(carried(draft, { ...draft, assigned: [brooch] }).changes, draft.changes)
  // The same areas as another object, such as those read back from a save, are not taken for others.
  const again = structuredClone(draft)
  assert.deepEqual(carried(draft, again), again)
})

test('on a package without pieces, what is split off is of no kind that is changed as a whole', () => {
  assert.deepEqual(splitKinds(split), ['headwear', 'earwear', 'neckwear', 'objects'])
  assert.deepEqual(splitKinds(coarse), ['earwear', 'objects'])
})

const BONES: [number, number][][] = [[[1, 2], [3, 4]]]
const into = (mask: string): Assigned => ({ target: 'topwear:bow', from: 'topwear:cardigan', mask, x: 1, y: 1 })

test('areas left take the names of those put back, and all that is of them with it', () => {
  const [a, b] = [into('a'), into('b')]
  // Cut out of what the second moved, which is drawn over and has bones.
  const inner = { ...brooch, from: 'topwear:bow.brush-b' }
  const draft: Draft = {
    changes: { 'topwear:bow': { redrawn: { 'topwear:bow.brush': { of: '1', image: 'one' }, 'topwear:bow.brush-b': { of: '2', image: 'two' } } }, 'objects:split-a': { removed: true } },
    chains: { 'topwear:bow.brush': BONES, 'topwear:bow.brush-b': [...BONES, ...BONES] },
    assigned: [a, b, inner],
    unmatched: [],
  }
  const back = carried(draft, { ...draft, assigned: [b, inner] })
  assert.deepEqual(back.assigned, [b, { ...inner, from: 'topwear:bow.brush' }])
  assert.deepEqual(back.changes['topwear:bow'].redrawn, { 'topwear:bow.brush': { of: '2', image: 'two' } })
  assert.deepEqual([back.chains, back.changes['objects:split-a']], [{ 'topwear:bow.brush': [...BONES, ...BONES] }, { removed: true }])
  // Without the second, what was cut out of it goes too, and the first stays as it was.
  const first = carried(draft, { ...draft, assigned: [a, inner] })
  assert.deepEqual([first.assigned, Object.keys(first.changes), first.chains], [[a], ['topwear:bow'], { 'topwear:bow.brush': BONES }])
  // Back to what was saved, whatever that has: nothing of it is taken for what went.
  for (const before of [back, first, { ...draft, assigned: [a, b, inner, into('c')] }]) assert.deepEqual(carried(before, structuredClone(draft)), draft)
  const kept: Draft = { changes: { 'objects:split-a': { recolor: { hue: 9, saturation: 0, lightness: 0 } } }, assigned: [a, { ...brooch, from: 'topwear:bow.brush' }], unmatched: [] }
  assert.deepEqual(JSON.parse(JSON.stringify(carried({ ...kept, assigned: [...kept.assigned!, b] }, kept))), kept)
})

test('bones of what was moved into a piece are read back as they were saved', () => {
  const draft: Draft = { changes: {}, chains: { 'topwear:bow': BONES, 'topwear:bow.brush': BONES }, assigned: [into('a')], unmatched: [] }
  const read = draftFrom(recordFrom(draft, pieceRows(split), 'm'), pieceRows(split))
  assert.deepEqual([read.unmatched, read.chains], [[], draft.chains])
  assert.ok(sameDraft(read, draft, pieceRows(split)))
})

test('what is split off holds no skin, and hangs from where it is once that is known', () => {
  const neck: Playback = { version: 8, layers: [{ name: 'topwear', role: 'topwear' }, { name: 'neckwear:split-a', role: 'neckwear', x: 4, y: 5, w: 10, h: 3 }] }
  const area = { ...brooch, target: 'neckwear:split-a', from: 'topwear' }
  const [row] = withSplit(pieceRows(neck).map(row => ({ ...row, holdsSkin: true })), [area]).filter(({ split }) => split)
  assert.equal(row.holdsSkin, false)
  const motion = motionFor(withSplit([], [area])[0], 'sway')
  const step = recordFrom({ changes: { 'neckwear:split-a': { motion } }, assigned: [area], unmatched: [] }, pieceRows(neck), 'm').steps[1]
  assert.deepEqual(step.op === 'motion' && step.motion?.anchor, [9, 5])
})

test('a piece changed in what is saved is not shown on one other parts of it are split off', () => {
  const rows = pieceRows(split)
  const saved: Draft = { changes: { 'topwear:cardigan': { recolor: { hue: 9, saturation: 0, lightness: 0 } } }, unmatched: [] }
  assert.equal(cutOtherwise(saved, { ...saved, assigned: [brooch] }, rows), true)
  assert.equal(cutOtherwise(saved, { ...saved, assigned: [{ ...brooch, from: 'topwear:bow' }] }, rows), false)
  const cut = { ...saved, assigned: [brooch], changes: { 'objects:split-a': { removed: true } } } as Draft
  assert.deepEqual([cutOtherwise(cut, structuredClone(cut), rows), cutOtherwise(cut, { ...cut, assigned: undefined }, rows)], [false, true])
})

test('what was cut out of a layer moved into a piece is the same area whatever that layer is called', () => {
  const [a, b] = [into('a'), into('b')]
  const c: Assigned = { target: 'headwear:star', from: 'topwear:bow.brush-b', mask: 'c', x: 2, y: 2 }
  const saved: Draft = {
    changes: { 'headwear:star': { redrawn: { 'headwear:star.brush': { of: '1', image: 'one' } } } },
    chains: { 'headwear:star.brush': BONES },
    assigned: [a, b, c],
    unmatched: [],
  }
  const back = carried(saved, { ...saved, assigned: [b, c] })
  assert.deepEqual([back.assigned, back.changes, back.chains], [[b, { ...c, from: 'topwear:bow.brush' }], saved.changes, saved.chains])
  assert.deepEqual(carried(saved, back), back)
  assert.deepEqual(carried(back, saved), saved)
  // The first put in its place again, as an AI's change is taken back.
  assert.deepEqual(carried(back, { ...back, assigned: [a, ...back.assigned!] }).assigned, saved.assigned)
})

test('whatever areas are put back in whatever order, going back to what was saved gives just that', () => {
  let seed = 7
  const any = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const pieces = ['topwear:bow', 'topwear:cardigan', 'headwear:star']
  const plain = (draft: Draft) => JSON.parse(JSON.stringify(draft)) as Draft
  for (let round = 0; round < 1500; round += 1) {
    const assigned: Assigned[] = []
    for (let n = 0; n < 2 + any(5); n += 1) {
      const made = [...joinedLayers(assigned).values(), ...assigned.flatMap(({ target, label }) => (label ? [target] : []))]
      const from = made.length > 0 && any(2) ? made[any(made.length)] : pieces[any(3)]
      assigned.push({ from, mask: `m${any(20)}`, x: n, y: 0, ...(any(3) === 0 ? { target: `objects:split-${n}`, label: 'x' } : { target: pieces[any(3)] }) })
    }
    const saved: Draft = { changes: {}, chains: {}, assigned, unmatched: [] }
    // Each layer has bones that say which area it is of.
    for (const [area, layer] of joinedLayers(assigned)) saved.chains![layer] = [[[area.x, 0], [1, 1]]]
    if (Object.keys(saved.chains!).length === 0) delete saved.chains
    let draft = saved
    for (let n = 0; n < 1 + any(3) && draft.assigned; n += 1) {
      const without = draft.assigned.filter((_, index) => index !== any(draft.assigned!.length))
      const next = carried(draft, { ...draft, assigned: without.length > 0 ? without : undefined })
      assert.deepEqual(plain(carried(draft, next)), plain(next), 'carried twice is carried once')
      // Every layer left has the bones it had, and no other has any.
      const bones = [...joinedLayers(next.assigned)].map(([area, layer]) => [layer, [[[area.x, 0], [1, 1]]]])
      assert.deepEqual(next.chains ?? {}, Object.fromEntries(bones))
      draft = next
    }
    assert.deepEqual(plain(carried(draft, saved)), plain(saved))
    assert.ok([...areaIds(draft.assigned).values()].every(id => [...areaIds(saved.assigned).values()].includes(id)))
  }
})
