import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Draft, Playback } from '../edits.ts'
import type { FigureStep } from './figureSteps.ts'
import { armRows, hairRows, pieceRows, withChange, withSplit } from '../edits.ts'
import { FigureLog, touchedBetween } from '../figureLog.ts'
import { gridStep } from './figureSheet.ts'
import { boundTold } from './boneSteps.ts'
import { Refused } from './commands.ts'
import { figureDone } from './figureSteps.ts'

const model = { upper: 50, fore: 40, rest: { shoulder: [5, 0, 0], elbow: [0, 50, 0], wrist: [0, 90, 0] }, raised: { shoulder: [0, 0, 0], elbow: [30, 40, 0], wrist: [30, 0, -1] } }
const playback = {
  version: 9,
  pixelCanvas: { width: 200, height: 300 },
  anchors: { bodyPivot: { x: 50, y: 200 }, neckPivot: { x: 50, y: 70 }, neckBottom: 80, eyeL: { x0: 40, x1: 46, y0: 28, y1: 34, icx: 43, icy: 31, closeY: 33 }, eyeR: { x0: 54, x1: 60, y0: 28, y1: 34, icx: 57, icy: 31, closeY: 33 }, skeleton: { joints: { shoulderL: { x: 30, y: 90 }, shoulderR: { x: 70, y: 90 }, nose: { x: 50, y: 40 } } } },
  layers: [
    { name: 'front-hair', role: 'front-hair', x: 0, y: 0, w: 100, h: 100, strands: [{ x: 20, rootY: 10, tipY: 90 }] },
    { name: 'neckwear:ribbon', role: 'neckwear', piece: 'neckwear:ribbon', x: 40, y: 80, w: 20, h: 30 },
    { name: 'headwear:star', role: 'headwear', piece: 'headwear:star', x: 10, y: 0, w: 20, h: 20 },
    { name: 'arm-variant-wave-left', role: 'arm-variant', side: 'L', x: 10, y: 100, w: 80, h: 90, armVariant: { gesture: 'wave', model } },
  ],
  pieces: { pieces: [{ id: 'neckwear:ribbon', label: 'リボン' }, { id: 'headwear:star', label: '星' }] },
} as unknown as Playback
const rows = [...hairRows(playback), ...pieceRows(playback), ...armRows(playback)]
const NOTHING: Draft = { changes: {}, unmatched: [] }
const cut = { cut: { from: 'front-hair', mask: 'm', x: 1, y: 2 } }
const drawn = { over: [{ layer: 'headwear:star', drawn: { of: 'was', image: 'new' } }] }
const ADDING = { playback, brought: new Map<number, any>([[0, cut], [1, cut]]), nameless: '新部件' }
const from = (draft: Draft, ...steps: FigureStep[]) => figureDone(draft, rows, [], steps, ADDING)
const done = (...steps: FigureStep[]) => from(NOTHING, ...steps)
const refused = (what: RegExp, ...steps: FigureStep[]) => assert.throws(() => done(...steps), (error: Error) => error instanceof Refused && what.test(error.message), String(what))
const ribbon: [number, number][] = [[50, 80], [48, 95], [46, 110]]

test('her joints and points are put, and those missing all at once', () => {
  assert.deepEqual(done({ do: 'joint', joint: 'nose', x: 52, y: 41 }).joints, { nose: [52, 41] })
  const { joints } = done({ do: 'joint', joint: 'missing' })
  assert.ok(joints!.elbowL && !joints!.nose, 'those found are left')
  assert.deepEqual(done({ do: 'joint', joint: 'neckBottom', y: 85 }).anchors!.neckBottom![1], 85)
  assert.deepEqual(from(done({ do: 'joint', joint: 'nose', x: 52, y: 41 }, { do: 'joint', joint: 'neckBottom', y: 85 }), { do: 'reset', what: 'joints', joint: 'nose' }).joints, undefined)
  refused(/joint must be missing, or one of/, { do: 'joint', joint: 'tail', x: 1, y: 1 })
  refused(/needs x and y/, { do: 'joint', joint: 'nose', x: 1 })
  refused(/takes y alone/, { do: 'joint', joint: 'neckBottom', x: 1, y: 85 })
  refused(/far off her canvas/, { do: 'joint', joint: 'nose', x: 9000, y: 1 })
  refused(/takes no piece/, { do: 'joint', piece: 'headwear:star', joint: 'nose', x: 1, y: 1 })
})

test('a piece swings by the chains it is given, also one that was made still', () => {
  assert.deepEqual(done({ do: 'bones', piece: 'neckwear:ribbon', chains: [ribbon] }).chains, { 'neckwear:ribbon': [ribbon] })
  const freed = done({ do: 'motion', piece: 'neckwear:ribbon', motion: 'sway' }, { do: 'motion', piece: 'neckwear:ribbon', motion: 'none' }, { do: 'bones', piece: 'neckwear:ribbon', chains: [ribbon] })
  assert.equal(freed.changes['neckwear:ribbon']?.motion, undefined)
  assert.equal(from(freed, { do: 'reset', what: 'bones', piece: 'neckwear:ribbon' }).chains, undefined)
  refused(/swings by no bones/, { do: 'bones', piece: 'front-hair', chains: [ribbon] })
  refused(/chains must be 1 to 8/, { do: 'bones', piece: 'neckwear:ribbon' })
  refused(/2 to 16 joints/, { do: 'bones', piece: 'neckwear:ribbon', chains: [[[1, 1]]] })
  refused(/layer must be one of/, { do: 'bones', piece: 'neckwear:ribbon', layer: 'front-hair', chains: [ribbon] })
  refused(/taken off: put_on/, { do: 'take_off', piece: 'neckwear:ribbon' }, { do: 'bones', piece: 'neckwear:ribbon', chains: [ribbon] })
})

test('her hair takes strands that run left to right', () => {
  assert.deepEqual(done({ do: 'strands', layer: 'front-hair', strands: [{ x: 60, root: 5, tip: 80 }, { x: 20, root: 5, tip: 70 }] }).hair, { 'front-hair': [{ x: 20, rootY: 5, tipY: 70 }, { x: 60, rootY: 5, tipY: 80 }] })
  refused(/layer must be one of front-hair/, { do: 'strands', layer: 'neckwear:ribbon', strands: [{ x: 1, root: 1, tip: 9 }] })
  refused(/below its root/, { do: 'strands', layer: 'front-hair', strands: [{ x: 1, root: 9, tip: 1 }] })
  refused(/2 pixels apart/, { do: 'strands', layer: 'front-hair', strands: [{ x: 1, root: 1, tip: 9 }, { x: 2, root: 1, tip: 9 }] })
})

test('a raised arm’s joints are put where the arm can still be made', () => {
  const put = done({ do: 'arm', gesture: 'wave', side: 'L', joint: 'elbow', x: 44, y: 141 })
  assert.deepEqual(put.arms!['arm-variant-wave-left'].elbow.map(Math.round), [44, 141])
  assert.equal(from(put, { do: 'reset', what: 'arms', gesture: 'wave', side: 'L' }).arms, undefined)
  refused(/one of wave L/, { do: 'arm', gesture: 'chin', side: 'L', joint: 'elbow', x: 1, y: 1 })
  refused(/joint must be one of/, { do: 'arm', gesture: 'wave', side: 'L', joint: 'nose', x: 1, y: 1 })
  refused(/no such arm/, { do: 'reset', what: 'arms', gesture: 'wave', side: 'R' })
})

test('what is marked becomes a piece of its own, which can be given bones and dropped', () => {
  const split = done({ do: 'split', name: '发夹', worn_on: 'front-hair' })
  const [piece] = split.assigned!
  assert.deepEqual([piece.label, piece.mount, piece.from, piece.mask], ['发夹', 'front-hair', 'front-hair', 'm'])
  const boned = from(split, { do: 'bones', piece: piece.target, chains: [ribbon] })
  assert.deepEqual(boned.chains, { [piece.target]: [ribbon] })
  const dropped = from(boned, { do: 'drop', piece: piece.target })
  assert.deepEqual([dropped.assigned, dropped.chains], [undefined, undefined], 'its bones go with it')
  // Two of the same kind are two pieces; into one she has, it is that one.
  assert.equal(new Set(done({ do: 'split' }, { do: 'split' }).assigned!.map(({ target }) => target)).size, 2)
  const into = done({ do: 'split', piece: 'headwear:star' })
  assert.deepEqual(into.assigned, [{ target: 'headwear:star', from: 'front-hair', mask: 'm', x: 1, y: 2 }])
  assert.equal(from(into, { do: 'reset', what: 'split', piece: 'headwear:star' }).assigned, undefined)
  refused(/it can go into neckwear:ribbon, headwear:star/, { do: 'split', piece: 'front-hair' })
  refused(/takes no name/, { do: 'split', piece: 'headwear:star', name: 'x' })
})

test('what was split off is changed like any other piece, and put back with all that was', () => {
  const split = done({ do: 'split', name: '发夹' })
  const [{ target }] = split.assigned!
  const changed = figureDone(split, rows, [target], [{ do: 'colour', piece: target, hue: 30 }, { do: 'order', piece: 'headwear:star', above: target }, { do: 'rename', piece: target, name: '星星' }], ADDING)
  assert.deepEqual([changed.changes[target].recolor?.hue, changed.changes[target].name], [30, '星星'])
  assert.ok(from(split, { do: 'take_off', piece: target }).changes[target].removed)
  assert.throws(() => from(split, { do: 'take_off', piece: target }, { do: 'colour', piece: target, hue: 3 }), /put_on first/)
  // A piece added is put on her before it is there.
  assert.throws(() => figureDone(split, rows, [target], [{ do: 'add', path: 'p', above: target }], { ...ADDING, brought: new Map([[0, { image: { hash: 'h', width: 9, height: 9 } }]]) } as never), /cannot be put by/)
  const dropped = from(changed, { do: 'drop', piece: target })
  assert.deepEqual([dropped.changes, dropped.assigned], [{}, undefined])
  // Dropped, it is no piece any more to the steps after, whose name the next one split off gets.
  const cutAway = withSplit(rows, split.assigned)
  for (const step of [{ do: 'colour', piece: target, hue: 3 }, { do: 'order', piece: 'headwear:star', above: target }] as FigureStep[]) {
    assert.throws(() => figureDone(split, cutAway, [target], [{ do: 'drop', piece: target }, step], ADDING), /there is no piece|cannot be put by/)
  }
  // What was cut out of it goes back with it.
  const twice = figureDone(split, rows, [], [{ do: 'split' }], { ...ADDING, brought: new Map([[0, { cut: { ...cut.cut, from: target } }]]) })
  assert.equal(twice.assigned?.length, 2)
  assert.equal(from(twice, { do: 'drop', piece: target }).assigned, undefined)
})

test('a layer drawn over is in the piece’s change, and is put back', () => {
  const redrawn = figureDone(NOTHING, rows, [], [{ do: 'redraw', piece: 'headwear:star', path: 'p' }], { ...ADDING, brought: new Map([[0, drawn]]) })
  assert.deepEqual(redrawn.changes, { 'headwear:star': { redrawn: { 'headwear:star': { of: 'was', image: 'new' } } } })
  assert.deepEqual(from(redrawn, { do: 'reset', what: 'picture', piece: 'headwear:star' }).changes, {})
})

test('each joint is a change by itself: another’s is not in its way, and it is taken back alone', () => {
  const log = new FigureLog()
  const by = { source: 'agent', name: 'Claude', id: 1 } as const
  log.see('a', NOTHING)
  const first = done({ do: 'split', name: '发夹' }, { do: 'joint', joint: 'nose', x: 52, y: 41 }, { do: 'strands', layer: 'front-hair', strands: [{ x: 9, root: 5, tip: 70 }] })
  assert.deepEqual(new Set(touchedBetween(NOTHING, first)), new Set([`draft.assigned ${first.assigned![0].target}`, 'draft.joints nose', 'draft.hair front-hair']))
  const { rev } = log
  log.as(by, 'x', () => log.see('a', first))
  const second: Draft = { ...first, joints: { ...first.joints, shoulderL: [1, 2] } }
  log.see('a', second)
  assert.deepEqual(log.since(rev, by, ['draft.joints shoulderL']).map(({ by }) => by), ['the user'])
  assert.deepEqual(log.since(rev, by, ['draft.joints nose']), [])
  const own = log.own(by)
  assert.ok(own && 'without' in own)
  const back = own.without(second)
  assert.deepEqual([back.joints, back.hair, back.assigned], [{ shoulderL: [1, 2] }, undefined, undefined])
})

test('bones the user gives what an AI split off, and pictures they draw over what it left, are in the way of taking the split back', () => {
  const by = { source: 'agent', name: 'Claude', id: 1 } as const
  const split = done({ do: 'split', name: '发夹' })
  const id = `draft.assigned ${split.assigned![0].target}`
  const undone = (after: Draft) => {
    const log = new FigureLog()
    log.see('a', NOTHING)
    log.as(by, 'x', () => log.see('a', split))
    if (after !== split) log.see('a', after)
    return log.own(by)!
  }
  assert.deepEqual(undone(split).without(split), { ...NOTHING, added: undefined, chains: undefined, assigned: undefined })
  assert.deepEqual(undone(from(split, { do: 'bones', piece: split.assigned![0].target, chains: [ribbon] })).clash.map(({ id }) => id), [id])
  assert.deepEqual(undone({ ...split, changes: { 'front-hair': { redrawn: { 'front-hair': { of: 'a', image: 'b' } } } } }).clash.map(({ id }) => id), ['front-hair'])
  assert.deepEqual(undone({ ...split, changes: { 'headwear:star': { redrawn: { 'headwear:star': { of: 'a', image: 'b' } } } } }).clash, [])
  // A colour the user gave it since would be lost with it.
  assert.deepEqual(undone(withChange(split, split.assigned![0].target, { removed: true })).clash.map(({ id }) => id), [split.assigned![0].target])
  // Bones an AI itself gave it since come back when the drop is taken back.
  const boned = from(split, { do: 'bones', piece: split.assigned![0].target, chains: [ribbon] })
  const log = new FigureLog()
  log.see('a', boned)
  const dropped = from(boned, { do: 'drop', piece: split.assigned![0].target })
  log.as(by, 'x', () => log.see('a', dropped))
  assert.deepEqual(log.own(by)!.without(dropped).chains, boned.chains)
})

test('a reset is of what it says and no more', () => {
  refused(/reset strands takes no piece; it takes layer/, { do: 'reset', what: 'strands', piece: 'front-hair' })
  refused(/reset joints takes no layer/, { do: 'reset', what: 'joints', layer: 'front-hair' })
  refused(/reset all takes no side/, { do: 'reset', piece: 'headwear:star', side: 'L' })
  refused(/layer must be one of front-hair/, { do: 'reset', what: 'strands', layer: 'tail' })
  refused(/layer must be one of/, { do: 'reset', what: 'bones', piece: 'neckwear:ribbon', layer: 'tail' })
  refused(/part must be one of/, { do: 'reset', what: 'turns', part: 'tail' })
  refused(/no such hand/, { do: 'reset', what: 'hold', gesture: 'chin', side: 'R' })
})

test('how she is bound is told in the words the steps take', () => {
  const told = boundTold(done({ do: 'joint', joint: 'nose', x: 52, y: 41 }), rows, playback, new Map([['neckwear:ribbon', [ribbon]]])) as any
  assert.deepEqual([told.joints.nose, told.points.neckBottom, told.strands['front-hair'].strands], [[52, 41], { y: 80 }, [{ x: 20, root: 10, tip: 90 }]])
  assert.ok(told.joints_missing.includes('elbowL'))
  assert.deepEqual(told.pieces.find(({ piece }: any) => piece === 'neckwear:ribbon').layers, { 'neckwear:ribbon': { chains: [ribbon] } })
  assert.deepEqual(told.raised_arms.map(({ gesture, side }: any) => [gesture, side]), [['wave', 'L']])
  assert.deepEqual([gridStep(100), gridStep(1200), gridStep(40000)], [10, 100, 1000])
})
