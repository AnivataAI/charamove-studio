import type { Draft, Playback } from '../edits.ts'
import type { Answer, Answered, Asked, Managed, OnScreen } from '../figureDesk.ts'
import type { Figure, StudioHost } from '../host.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import tools from '../../src-tauri/src/tools.json' with { type: 'json' }
import { armRows, hairRows, named, pieceRows, recordFrom } from '../edits.ts'
import { FigureDesk } from '../figureDesk.ts'
import { FigureLog } from '../figureLog.ts'
import { AT_REST, FACES, GESTURES, HANDS, POSE_NAMES } from '../looking.ts'
import { Agent } from './agent.ts'
import { heldOf, stackOf } from './agentFigure.ts'
import { Bench } from './bench.ts'
import { addRemark, ofFigure, remarksOf } from '../remarks.ts'
import { Refused } from './commands.ts'
import { aboutBox } from './agentRemarks.ts'
import { roundOf } from './figureSheet.ts'
import { ADDED_CAN, canDo, figureDone } from './figureSteps.ts'
import { shapeOf } from '../shape.ts'
import { finished } from '../worn.ts'
import type { Laid } from './figurePaint.ts'
import type { Painter } from './agentFigure.ts'
import { forgetCode, keepCode } from './paintCode.ts'

const swing = { motion: 'dangle', anchor: [5, 6], bone: 'head', material: 'metal', stiffness: 0.6, weight: 0.6 } as const
const playback = {
  version: 9,
  pixelCanvas: { width: 900, height: 1200 },
  layers: [
    { name: 'front-hair', role: 'front-hair' },
    { name: 'topwear', role: 'topwear' },
    { name: 'neckwear:bow', role: 'neckwear', piece: 'neckwear:bow', x: 10, y: 10, w: 20, h: 20 },
    { name: 'earwear:ring', role: 'earwear', piece: 'earwear:ring' },
    { name: 'handwear-l', role: 'handwear', side: 'L' },
  ],
  pieces: { pieces: [{ id: 'neckwear:bow', label: '领结' }, { id: 'earwear:ring', label: '耳环' }] },
  partProfile: { parts: [{ layer: 'earwear:ring', ...swing }] },
} as unknown as Playback
const base = [...hairRows(playback), ...pieceRows(playback), ...armRows(playback)]
const references = ['neckwear:bow', 'earwear:ring', 'front-hair']
const NOTHING: Draft = { changes: {}, unmatched: [] }
const ADDING = { playback, brought: new Map([[0, { image: { hash: 'pin', width: 200, height: 100 } }]]), nameless: '新部件' }

const LIV = { format: 'livliv', name: 'Liv', author: { name: 'Someone' }, license: { id: 'CC-BY-ND-4.0' }, watermark: { kind: 'livliv' }, lost: { faces: [{ id: 'shy', names: { en: 'Shy' } }], laugh: true, toggles: 2, parts: 0, chains: 3 } }

/** A studio whose figure's workspace is a draft and no page. */
function studio(site = false) {
  const figure: Figure = { key: site ? 'site:mira' : 'mira', name: 'Mira', versions: ['p1'], ...(site ? { site: { kind: 'bust', worn: true, made: [] } } : {}) }
  const desk = new FigureDesk()
  const log = new FigureLog()
  let draft = NOTHING
  let open = false
  let busy: 'moving' | 'painting' | null = null
  const saves: string[] = []
  const managed: Managed[] = []
  const questions: Asked[] = []
  /** The drafts layers were drawn over on, and what was drawn. */
  const laid: Draft[] = []
  const painted: unknown[][] = []
  let says: Answered | 'nothing' = 'yes'
  let more: Omit<Answer, 'answered'> = {}
  let onScreen: OnScreen = { chosen: null, tool: 'pick', showing: 'draft', held: AT_REST, messages: [] }
  let leftOut: string[] = []
  let ready = () => {}
  const put = (next: Draft) => { draft = next; log.see('mira p1', draft) }
  desk.hands = {
    log,
    read: () => (open ? { figure, name: figure.name, version: figure.versions.at(-1)!, editable: true, unsaved: draft !== NOTHING, rows: named(base, draft.changes), called: row => row.label ?? row.role, nameless: '新部件', colourOf: async ({ role }) => (role === 'neckwear' ? '#6040c0' : null), references, draft, saved: NOTHING, playback, base: 'p1', ground: 'p1', whereOf: async layers => (layers.includes('earwear:ring') ? { x: 100, y: 200, w: 30, h: 50 } : null), onScreen, leftOut } : null),
    busy: () => busy,
    ready: async () => ready(),
    open: async () => { open = true; log.see('mira p1', draft) },
    change: (by, label, make) => log.as(by, label, () => put(make(draft))),
    back: (by, label, make) => log.as(by, label, () => put(make(draft)), true),
    takeLayers: async (_row, layers, dir) => ({ written: layers.filter(layer => layer !== 'topwear').map(layer => ({ layer, path: `${dir}/${layer}.png`, guide: `${dir}/${layer} guide.png` })), held: layers.includes('topwear') ? [{ layer: 'topwear', pieces: ['neckwear:bow'] }] : [] }),
    onGround: work => work(async draft => { laid.push(structuredClone(draft)); return { ground: { id: 'ground', playback }, base: 'p1' } as unknown as Laid }),
    made: async () => ({ id: 'look', leftOut: [], notes: [] }),
    manage: async (by, label, what) => {
      managed.push(what)
      if (what.do === 'discard') log.as(by, label, () => put(NOTHING))
      if (what.do === 'import' && what.path === '/half.chara') throw new Error('chara-broken')
      if (what.do === 'import' && what.path === '/newer.charaproj') throw new Error('project-newer:9.1.0')
      return what.do === 'import' ? { key: 'new', name: 'New', versions: ['n1'] } : what.do === 'convert' ? { key: 'liv', name: 'Liv', versions: ['l1'] } : null
    },
    ask: (by, asked) => new Promise((resolve, reject) => {
      questions.push(asked)
      if (says !== 'nothing') resolve({ answered: says, ...more })
      by.signal?.addEventListener('abort', () => reject(new Error('stopped')))
    }),
    project: async (dir, { onShare }) => { onShare(1); asked.push('project'); return { path: `${dir}/Mira.charaproj`, left: 0 } },
    refresh: async () => (site ? { state: 'there', shown: { url: '', accepted: [], figures: [figure] } } : { state: 'none' }),
    save: async (_by, name) => {
      if (Object.keys(draft.changes).length === 0 && !draft.added) return null
      saves.push(JSON.stringify(recordFrom(draft, base, '').steps))
      return { figure: { key: 'here', name: name ?? figure.name, versions: ['p1', 'p2'] }, leftOut: [{ do: 'remove', piece: 'neckwear:bow', why: 'holds-others' }], notes: [], known: false }
    },
    painter: () => true,
    unsavedOn: ({ key }) => key === 'other',
    choose: chosen => { onScreen = { ...onScreen, chosen } },
  }
  desk.about = () => ({ front: 'figure', language: 'zh' })
  let shows = 0
  desk.onShow = () => { shows += 1; return true }
  const other: Figure = { key: 'other', name: 'Other', versions: ['o1', 'o2'], shown: 0 }
  const here = [figure, other]
  const asked: string[] = []
  const host = {
    films: async () => [], figures: async () => (site ? [] : here), atlasUrl: async () => 'blob:none', exportPackage: async (id: string, dir: string, name: string, folder: boolean) => { asked.push(`${id} ${folder}`); return `${dir}/${name}${folder ? '' : '.chara'}` }, manifest: async (id: string) => ({ anime25dPlayback: id === 'l1' ? { ...playback, madeFrom: LIV } : playback }),
    importImage: async (path: string) => {
      asked.push(path)
      if (!path.endsWith('.png')) throw new Error('not a picture')
      return { image: { hash: path, width: 200, height: 100 }, left: 0, top: 0 }
    },
    takePiece: async (id: string, target: string) => {
      asked.push(`${id} ${target}`)
      return { image: { hash: 'ring', width: 20, height: 30 }, x: 300, y: 400, role: 'earwear', mount: 'front-hair', label: '银环', motion: { ...swing, anchor: [310, 400] }, chains: [[[310, 400], [310, 415], [310, 430]]] }
    },
  } as unknown as StudioHost
  const said = (code: string) => (code.includes('console') ? ['7'] : [])
  const painter = {
    layerFrom: async (_host, _laid, layer, _redrawn, path) => {
      painted.push([layer, path])
      if (path.endsWith('odd.png')) throw Object.assign(new Error('of another shape'), { name: 'Unpaintable' })
      return { layer, drawn: { of: 'was', image: path }, again: false, ...(path.endsWith('small.png') ? { scaled: 'made larger' } : {}) }
    },
    layersBy: async (_host, _laid, layers, redrawn, code, _points, still) => {
      painted.push([...layers, redrawn])
      if (code.includes('slow')) for (;;) {
        await new Promise(resolve => setTimeout(resolve, 5))
        still()
      }
      if (code.includes('wrong')) throw Object.assign(new Error('the code went wrong in line 2'), { name: 'Unpaintable' })
      const same = code.includes('nothing') ? [...layers] : []
      return { made: layers.map(layer => ({ layer, drawn: same.length > 0 ? redrawn?.[layer] : { of: 'was', image: `${layer} by code` } })), same, said: said(code) }
    },
    heldOf: () => [],
    takeOut: async (_host, _about, piece, dir, name) => ({ path: `${dir}/${name}.png`, guide: piece.image }),
    newBy: async (_host, about, code, size) => {
      painted.push([about.name, size])
      return { image: { hash: 'new', width: 40, height: 20 }, frame: { width: size.width, height: size.height, left: 10, top: 0 }, said: said(code) }
    },
    anew: async (_host, _about, piece, by) => {
      painted.push([piece.target, piece.x, by])
      return { made: { shape: { ...shapeOf(piece), image: 'anew', width: 40, height: 40 }, image: { hash: 'anew', width: 40, height: 40 }, middle: [20, 20], moved: [5, 0] }, same: [], said: [] }
    },
  } satisfies Painter as Painter
  const agent = new Agent(host, new Bench(host, () => {}), () => (site ? { state: 'there', shown: { url: '', accepted: [], figures: [figure] } } : { state: 'none' }), () => {}, desk, async () => painter)
  const ask = (tool: string, args: Record<string, unknown> = {}, from = 1) => agent.answer({ client: 'claude-code', from, tool, args })
  const did = async (tool: string, args: Record<string, unknown> = {}, from?: number) => {
    const answer = await ask(tool, args, from)
    assert.ok(answer.ok, JSON.stringify(answer))
    return answer.data as Record<string, any>
  }
  const failed = async (tool: string, args: Record<string, unknown> = {}, from?: number) => {
    const answer = await ask(tool, args, from)
    assert.ok(!answer.ok, JSON.stringify(answer))
    return answer
  }
  return { agent, desk, laid, painted, here, log, saves, asked, managed, questions, saying: (answer: typeof says, also: typeof more = {}) => { says = answer; more = also },
    onScreen: (next: Partial<OnScreen>, left: string[] = []) => { onScreen = { ...onScreen, ...next }; leftOut = left }, whenReady: (then: () => void) => { ready = then }, did, failed, put, draft: () => draft, shows: () => shows, hold: (held: typeof busy) => { busy = held } }
}

/** The same, with her open. */
async function opened() {
  const all = studio()
  await all.did('open_figure', { figure: 'mira' })
  return all
}

const step = (what: string, piece: string, more = {}) => ({ do: what, piece, ...more }) as never

test('what is told of poses is what there is', () => {
  const { properties } = (tools.tools.find(({ name }) => name === 'look_figure')!.inputSchema as any).properties.poses.items
  assert.deepEqual(properties.head.enum, ['straight', ...POSE_NAMES])
  assert.deepEqual([properties.face.enum, properties.gesture.enum, properties.hand.enum], [[...FACES, 'half-shut'], GESTURES, HANDS])
})

test('a piece is changed as its editor changes it', () => {
  const done = (...steps: never[]) => figureDone(NOTHING, base, references, steps, ADDING).changes
  assert.deepEqual(done(step('colour', 'neckwear:bow', { hue: 30 }), step('colour', 'neckwear:bow', { tint: '#AABBCC' })), { 'neckwear:bow': { recolor: { hue: 30, saturation: 0, lightness: 0, tint: { color: '#aabbcc', strength: 100 } } } })
  assert.deepEqual(done(step('colour', 'neckwear:bow', { hue: 30 }), step('colour', 'neckwear:bow', { hue: 0 })), {})
  assert.deepEqual(done(step('take_off', 'neckwear:bow'), step('put_on', 'neckwear:bow')), {})
  assert.deepEqual(done(step('rename', 'neckwear:bow', { name: ' 蝴蝶结 ' })), { 'neckwear:bow': { name: '蝴蝶结' } })
  assert.deepEqual(done(step('rename', 'neckwear:bow', { name: '领结' })), {})
  assert.deepEqual(done(step('order', 'neckwear:bow', { below: 'front-hair' })), { 'neckwear:bow': { order: { below: 'front-hair' } } })
  // As the package has it is no change; how springy it is, is.
  assert.deepEqual(done(step('motion', 'earwear:ring', { motion: 'dangle' })), {})
  assert.deepEqual(done(step('motion', 'earwear:ring', { stiffness: 0.2 })), { 'earwear:ring': { motion: { ...swing, stiffness: 0.2 } } })
  assert.deepEqual(done(step('motion', 'earwear:ring', { motion: 'none' })), { 'earwear:ring': { motion: null, boneless: true } })
  assert.deepEqual(done(step('motion', 'earwear:ring', { motion: 'none' }), step('motion', 'earwear:ring', { motion: 'dangle' })), {})
  assert.deepEqual(done(step('motion', 'neckwear:bow', { motion: 'none' })), {})
  assert.deepEqual(done(step('colour', 'neckwear:bow', { hue: 9 }), step('order', 'neckwear:bow', { above: 'earwear:ring' }), step('reset', 'neckwear:bow', { what: 'colour' })), { 'neckwear:bow': { order: { above: 'earwear:ring' } } })
})

test('what cannot be changed is refused, by its step', () => {
  const refused = (what: RegExp, ...steps: never[]) => assert.throws(() => figureDone(NOTHING, base, references, steps, ADDING), (error: Error) => error instanceof Refused && what.test(error.message))
  refused(/no piece hat/, step('take_off', 'hat'))
  for (const piece of ['front-hair', 'topwear', 'handwear@l']) refused(/skin is drawn in one/, step('colour', piece, { hue: 1 }))
  refused(/taken off: put_on/, step('take_off', 'neckwear:bow'), step('colour', 'neckwear:bow', { hue: 1 }))
  refused(/#rrggbb/, step('colour', 'neckwear:bow', { tint: 'red' }))
  refused(/needs a tint/, step('colour', 'neckwear:bow', { tint_strength: 5 }))
  refused(/needs hue/, step('colour', 'neckwear:bow'))
  refused(/cannot be put by/, step('order', 'neckwear:bow', { above: 'neckwear:bow' }))
  refused(/one of them/, step('order', 'neckwear:bow', { above: 'front-hair', below: 'front-hair' }))
  refused(/does not take hue/, step('order', 'neckwear:bow', { hue: 3, above: 'front-hair' }))
  refused(/none of her own/, step('motion', 'neckwear:bow', { stiffness: 0.5 }))
  assert.deepEqual(canDo(base.find(({ target }) => target === 'topwear')!), ['redraw', 'reset'])
})

test('an AI changes the figure the user has open, and saves her here', async () => {
  const { did, failed, draft, saves, shows } = studio()
  assert.equal((await failed('edit_figure', { base_rev: 'a.1', label: 'x', steps: [step('take_off', 'neckwear:bow')] })).code, 'cannot_do')
  assert.equal((await failed('open_figure', { figure: 'nobody' })).code, 'not_found')
  const { rev, pieces, order_by: by } = await did('open_figure', { figure: 'mira' })
  assert.deepEqual([shows(), by, pieces.map(({ id }: any) => id)], [1, ['front-hair'], ['front-hair', 'topwear', 'neckwear:bow', 'earwear:ring', 'handwear@l']])
  assert.deepEqual(pieces.map((piece: any) => piece.own_colour), [undefined, undefined, '#6040c0', 'grey', undefined])
  assert.equal((await failed('save_figure', { base_rev: rev })).code, 'cannot_do')
  const steps = [step('colour', 'neckwear:bow', { hue: 40 }), step('take_off', 'earwear:ring')]
  assert.equal((await did('edit_figure', { base_rev: rev, label: '换色', steps, dry_run: true })).changed.length, 2)
  assert.deepEqual(draft(), NOTHING)
  const edited = await did('edit_figure', { base_rev: rev, label: '换色', steps })
  assert.deepEqual(edited.changed.map(({ source_name: name, changed }: any) => [name, changed]), [['领结', { colour: { hue: 40, saturation: 0, lightness: 0 } }], ['耳环', { taken_off: true }]])
  const { edit } = await did('get_figure')
  assert.deepEqual([edit.rev, edit.unsaved, edit.lately[0].by], [edited.rev, true, 'Claude Code'])
  assert.deepEqual(edit.pieces.find(({ id }: any) => id === 'earwear:ring').can.includes('put_on'), true)
  assert.equal((await did('get_project')).figure_open.rev, edited.rev)
  const saved = await did('save_figure', { base_rev: edited.rev })
  assert.deepEqual([saved.key, saved.versions, saved.not_done[0].piece, saves.length], ['here', 2, 'neckwear:bow', 1])
})

test('what the user has changed of her since is not changed over, nor taken back, nor saved unread', async () => {
  const { did, failed, put, draft } = studio()
  const { rev } = await did('open_figure', { figure: 'mira' })
  put({ ...draft(), changes: { 'neckwear:bow': { removed: true } } })
  const clash = await failed('edit_figure', { base_rev: rev, label: 'x', steps: [step('reset', 'neckwear:bow')] })
  assert.deepEqual([clash.code, clash.changed], ['changed_meanwhile', [{ id: 'neckwear:bow', by: 'the user', label: '' }]])
  // Another piece is not in the way.
  const { rev: next } = await did('edit_figure', { base_rev: rev, label: '取下', steps: [step('take_off', 'earwear:ring')] })
  assert.equal((await failed('undo', { of: 'figure' }, 2)).code, 'cannot_do')
  assert.equal((await did('undo', { of: 'figure' })).undone, '取下')
  assert.deepEqual(draft().changes, { 'neckwear:bow': { removed: true } })
  assert.deepEqual((await did('get_figure')).edit.lately.map(({ by, taken_back: back }: any) => [by, back]), [['the user', undefined], ['Claude Code', undefined], ['Claude Code', true]])
  assert.equal((await failed('undo', { of: 'figure' })).code, 'cannot_do')
  put({ ...draft(), joints: { nose: [1, 2] } })
  assert.equal((await failed('save_figure', { base_rev: next })).code, 'changed_meanwhile')
  assert.equal((await failed('save_figure', { base_rev: 'zzzz.1' })).code, 'changed_meanwhile')
  const { rev: latest } = await did('edit_figure', { base_rev: next, label: 'y', steps: [step('colour', 'earwear:ring', { hue: 5 })] })
  put({ ...draft(), changes: { ...draft().changes, 'earwear:ring': { recolor: { hue: 6, saturation: 0, lightness: 0 } } } })
  assert.equal((await failed('undo', { of: 'figure' })).code, 'changed_meanwhile')
  assert.notEqual(latest, next)
})

test('a piece the user has painted over has no colour to turn from', async () => {
  const { did, put } = studio()
  await did('open_figure', { figure: 'mira' })
  put({ ...NOTHING, changes: { 'neckwear:bow': { redrawn: { x: { image: 'a' } } } } } as unknown as Draft)
  const { edit } = await did('get_figure')
  const bow = edit.pieces.find(({ id }: any) => id === 'neckwear:bow')
  assert.deepEqual([bow.own_colour, bow.changed], [undefined, { drawn_over: ['x'] }])
})

test('what the user stepped back over is not in the way of what the AI takes back', async () => {
  const { did, put, draft } = studio()
  const { rev } = await did('open_figure', { figure: 'mira' })
  const { rev: next } = await did('edit_figure', { base_rev: rev, label: '先', steps: [step('take_off', 'earwear:ring')] })
  const before = draft()
  await did('edit_figure', { base_rev: next, label: '后', steps: [step('take_off', 'neckwear:bow')] })
  put(before)
  assert.equal((await did('undo', { of: 'figure' })).undone, '先')
  assert.deepEqual(draft().changes, {})
})

test('read while the film has another, she is pointed to', async () => {
  const { agent, did } = studio()
  await did('open_figure', { figure: 'mira' })
  const other = { key: 'other', name: 'Other', package: 'p9' }
  Object.defineProperty((agent as unknown as { bench: Bench }).bench, 'film', { get: () => ({ figure: other }) })
  const read = await did('get_figure')
  assert.deepEqual([read.key, read.edit, read.open_to_be_changed.key], ['other', undefined, 'mira'])
  assert.ok((await did('get_figure', { figure: 'mira' })).edit.rev)
})

test('one of the site’s is saved here, and that is said', async () => {
  const { did } = studio(true)
  const { rev, on_the_site: there } = await did('open_figure', { figure: 'site:mira' })
  assert.equal(there, true)
  const { rev: next } = await did('edit_figure', { base_rev: rev, label: 'x', steps: [step('take_off', 'earwear:ring')] })
  const saved = await did('save_figure', { base_rev: next, name: '新的' })
  assert.deepEqual([saved.key, saved.source_name], ['here', '新的'])
  assert.match(saved.how, /site still has her as before/)
})

test('it waits for what the user is doing, and stops when it is cut off', async () => {
  const { agent, did, failed, hold, draft } = studio()
  const { rev } = await did('open_figure', { figure: 'mira' })
  hold('moving')
  const going = failed('edit_figure', { base_rev: rev, label: 'x', steps: [step('take_off', 'earwear:ring')] })
  await new Promise(resolve => setTimeout(resolve, 80))
  assert.deepEqual(draft(), NOTHING)
  agent.stop()
  hold(null)
  assert.equal((await going).code, 'off')
  assert.deepEqual(draft(), NOTHING)
})

test('what an AI made is known when the user steps back over it', () => {
  const log = new FigureLog()
  // The studio opens with no figure.
  log.see(null, NOTHING)
  log.see(null, { ...NOTHING })
  assert.equal(log.rev, 1)
  log.see('a', NOTHING)
  const [first, second] = [{ ...NOTHING, changes: { a: { removed: true } } }, { ...NOTHING, changes: { a: { removed: true }, b: { name: 'b' } } }]
  log.as({ source: 'agent', name: 'Claude', id: 1 }, 'x', () => log.see('a', first))
  log.see('a', second)
  assert.deepEqual([log.byAgent(first), log.byAgent(second), log.rev], [{ name: 'Claude', label: 'x' }, null, 3])
  // Saved, the same draft comes back in another order of fields: no one changed anything.
  log.see('a', JSON.parse(JSON.stringify({ unmatched: [], changes: { b: { name: 'b' }, a: { removed: true } } })))
  assert.equal(log.rev, 3)
  const { opening } = log
  log.see('b', NOTHING)
  assert.deepEqual([log.rev, log.opening !== opening, log.lately.length], [1, true, 0])
})

test('a small piece is shown with what is round it, within the canvas', () => {
  assert.deepEqual(roundOf({ x: 10, y: 10, width: 20, height: 20 }, 1.4, { width: 1000, height: 1500 }), { x: 0, y: 0, width: 160, height: 160 })
  assert.deepEqual(roundOf({ x: 400, y: 1400, width: 200, height: 100 }, 1.5, { width: 1000, height: 1500 }), { x: 350, y: 1200, width: 300, height: 300 })
})

test('a piece is added, placed and dropped as its editor has it', () => {
  const done = (...steps: never[]) => figureDone(NOTHING, base, references, steps, ADDING).added
  const add = (more = {}) => ({ do: 'add', path: 'pin', ...more }) as never
  const [pin] = done(add())!
  assert.deepEqual([pin.target, pin.label, pin.x, pin.y, pin.mount, pin.place, pin.motion, pin.asks], ['objects:added-a', '新部件', 350, 350, 'torso', { above: 'topwear' }, null, undefined])
  // Its middle is what is put somewhere, and its picture is drawn as asked.
  const [hat] = done(add({ kind: 'headwear', name: ' 帽子 ', x: 450, y: 200, width: 100, turn: 30, flip: true, motion: 'dangle', below: 'front-hair' }))!
  assert.deepEqual([hat.target, hat.label, hat.mount, hat.place, hat.x + 100, hat.y + 50, hat.motion?.bone], ['headwear:added-a', '帽子', 'front-hair', { below: 'front-hair' }, 450, 200, 'head'])
  assert.deepEqual([hat.asks!.shape.scale, hat.asks!.shape.turn, hat.asks!.shape.flip], [50, 30, true])
  const [moved] = done(add(), step('place', 'objects:added-a', { x: 500 }), step('motion', 'objects:added-a', { motion: 'sway' }), step('rename', 'objects:added-a', { name: '胸针' }), step('order', 'objects:added-a', { above: 'neckwear:bow' }))!
  assert.deepEqual([moved.x, moved.y, moved.label, moved.place, moved.motion?.motion], [400, 350, '胸针', { above: 'neckwear:bow' }, 'sway'])
  // Worn on something else it is stacked by that, unless it was put elsewhere.
  assert.deepEqual(done(add(), step('place', 'objects:added-a', { worn_on: 'front-hair' }))![0].place, { above: 'front-hair' })
  assert.deepEqual(done(add({ above: 'neckwear:bow' }), step('place', 'objects:added-a', { worn_on: 'front-hair' }))![0].place, { above: 'neckwear:bow' })
  // As it was again it is drawn as it was.
  assert.equal(done(add(), step('place', 'objects:added-a', { width: 100 }), step('place', 'objects:added-a', { width: 200 }))![0].asks, undefined)
  assert.equal(done(add(), step('drop', 'objects:added-a')), undefined)
  const refused = (what: RegExp, ...steps: never[]) => assert.throws(() => done(...steps), (error: Error) => error instanceof Refused && what.test(error.message))
  refused(/cannot be worn on torso; front-hair can be/, add({ kind: 'headwear', worn_on: 'torso' }))
  refused(/nothing a piece of neckwear|kind must be/, add({ kind: 'shoes' }))
  refused(/20 to 600/, add({ width: 700 }))
  refused(/900 by 1200/, add({ x: 5000 }))
  refused(/colour and bones can be reset/, add(), step('reset', 'objects:added-a', { what: 'motion' }))
  refused(/drop takes it away/, add(), step('take_off', 'objects:added-a'))
  refused(/Only a piece that was added/, step('place', 'neckwear:bow', { x: 3 }))
  refused(/place needs one of/, add(), step('place', 'objects:added-a'))
  refused(/cannot be put by nothing/, add({ above: 'nothing' }))
  refused(/piece is needed/, { do: 'drop' } as never)
})

test('an AI puts a picture and another figure’s piece on her, and takes back its own', async () => {
  const { did, failed, asked, put, draft, here } = studio()
  const { rev, landmarks, worn_on: worn, canvas } = await did('open_figure', { figure: 'mira' })
  assert.deepEqual([landmarks, worn['headwear, earwear'], canvas], [{}, ['front-hair'], { width: 900, height: 1200 }])
  assert.deepEqual((await did('get_figure', { figure: 'other' })).pieces.map(({ id }: any) => id), ['neckwear:bow', 'earwear:ring'])
  const pin = { do: 'add', path: '/a/pin.png', name: '胸针', x: 450, y: 600 }
  const { changed, rev: next } = await did('edit_figure', { base_rev: rev, label: '加两件', steps: [pin, { do: 'add', figure: 'other', piece: 'earwear:ring' }] })
  assert.deepEqual(asked, ['/a/pin.png', 'o1 earwear:ring'])
  assert.deepEqual(changed.map(({ id, source_name: name, added }: any) => [id, name, added.x, added.y, added.width, added.worn_on, added.motion]), [['objects:added-a', '胸针', 450, 600, 200, 'torso', 'none'], ['earwear:added-a', '银环', 310, 415, 20, 'front-hair', { motion: 'dangle', stiffness: 0.6, weight: 0.6, swings_by: 'its bones' }]])
  assert.deepEqual(draft().chains, { 'earwear:added-a': [[[310, 400], [310, 415], [310, 430]]] })
  const { edit } = await did('get_figure')
  assert.deepEqual(edit.pieces.at(-1), { id: 'earwear:added-a', source_name: '银环', kind: 'earwear', added: changed[1].added, can: [...ADDED_CAN] })
  // The user moves one: that one is not moved from under them, the other may be.
  put({ ...draft(), added: draft().added!.map(piece => (piece.target === 'objects:added-a' ? { ...piece, x: 1 } : piece)) })
  const { code, changed: clash } = await failed('edit_figure', { base_rev: next, label: 'x', steps: [step('place', 'objects:added-a', { y: 500 })] })
  assert.deepEqual([code, clash], ['changed_meanwhile', [{ id: 'objects:added-a', by: 'the user', label: '' }]])
  here.push({ key: 'liv', name: 'Liv', versions: ['l1'], shown: 0 })
  const theirs = await failed('edit_figure', { base_rev: next, label: 'x', steps: [{ do: 'add', figure: 'liv', piece: 'earwear:ring' }] })
  assert.match(JSON.stringify(theirs), /only be put on a figure of the same character/)
  assert.match((await did('get_figure', { figure: 'liv' })).how, /cannot be put on another/)
  await did('edit_figure', { base_rev: next, label: '拿掉', steps: [step('drop', 'earwear:added-a')] })
  await did('undo', { of: 'figure' })
  put({ ...draft(), added: draft().added!.toReversed() })
  await did('edit_figure', { base_rev: (await did('get_figure')).edit.rev, label: '再拿掉', steps: [step('drop', 'earwear:added-a')] })
  await did('undo', { of: 'figure' })
  assert.equal(draft().added![0].target, 'earwear:added-a')
  put({ ...draft(), added: draft().added!.toReversed() })
  assert.deepEqual(draft().added!.map(({ target, x }) => [target, x]), [['objects:added-a', 1], ['earwear:added-a', 300]])
  assert.equal((await failed('undo', { of: 'figure' })).code, 'changed_meanwhile')
})

test('what cannot be taken in puts nothing on her', async () => {
  const { did, failed, draft, asked } = studio()
  const { rev } = await did('open_figure', { figure: 'mira' })
  const fails = async (what: RegExp, ...steps: object[]) => {
    const answer = await failed('edit_figure', { base_rev: rev, label: 'x', steps }) as unknown as { how: string }
    assert.match(answer.how, what)
    assert.deepEqual(draft(), NOTHING)
  }
  await fails(/must be a png/, { do: 'add', path: '/a/pin.png' }, { do: 'add', path: '/a/notes.txt' })
  await fails(/could not be taken in/, { do: 'add', path: '/a/broken.jpg' })
  await fails(/only files on this computer/, { do: 'add', path: '\\\\server\\pin.png' })
  await fails(/give code/, { do: 'add' })
  await fails(/give code/, { do: 'add', path: '/a/pin.png', figure: 'other', piece: 'earwear:ring' })
  await fails(/no figure nobody/, { do: 'add', figure: 'nobody', piece: 'earwear:ring' })
  await fails(/has no piece hat/, { do: 'add', figure: 'other', piece: 'hat' })
  await fails(/skin is drawn/, { do: 'add', figure: 'other', piece: 'topwear' })
  assert.deepEqual(asked, ['/a/pin.png', '/a/broken.jpg'])
})

const CODE = 'export function draw(f) {}'

test('an AI draws over a layer by code, or with a file, on her as the steps before leave her', async () => {
  const { did, failed, draft, laid, painted } = await opened()
  const { rev } = (await did('get_figure')).edit
  const { changed, notes, rev: next } = await did('edit_figure', { base_rev: rev, label: '画', steps: [step('take_off', 'neckwear:bow'), { do: 'redraw', piece: 'earwear:ring', code: `${CODE} console.log(7)` }, { do: 'redraw', piece: 'front-hair', path: '/a/small.png' }] })
  assert.deepEqual(laid[0].changes, { 'neckwear:bow': { removed: true } })
  assert.deepEqual([painted[0], painted[1]], [['earwear:ring', undefined], ['front-hair', '/a/small.png']])
  assert.deepEqual(draft().changes['earwear:ring'], { redrawn: { 'earwear:ring': { of: 'was', image: 'earwear:ring by code' } } })
  assert.deepEqual(changed.map(({ id }: any) => id).sort(), ['earwear:ring', 'front-hair', 'neckwear:bow'])
  assert.deepEqual(notes.slice(0, 2), ['steps[1] wrote to its console: 7', 'made larger'])
  // What was drawn is what the next code is given; the same picture again is no change.
  const { notes: left } = await did('edit_figure', { base_rev: next, label: '画', steps: [{ do: 'redraw', piece: 'earwear:ring', code: `${CODE} // nothing` }] })
  assert.match(left[0], /left earwear:ring as it was/)
  assert.deepEqual((painted.at(-1) as any)[1], draft().changes['earwear:ring']!.redrawn)
  const before = draft()
  const fails = async (what: RegExp, ...steps: object[]) => {
    assert.match((await failed('edit_figure', { base_rev: (await did('get_figure')).edit.rev, label: 'x', steps }) as unknown as { how: string }).how, what)
    assert.equal(draft(), before)
  }
  await fails(/steps\[1\].*line 2/, step('colour', 'earwear:ring', { hue: 3 }), { do: 'redraw', piece: 'earwear:ring', code: `${CODE} wrong` })
  await fails(/another shape/, { do: 'redraw', piece: 'earwear:ring', path: '/a/odd.png' })
  await fails(/not both/, { do: 'redraw', piece: 'earwear:ring', path: '/a/x.png', code: CODE })
  await fails(/keeps its size/, { do: 'redraw', piece: 'earwear:ring', code: CODE, width: 9, height: 9 })
  await fails(/put redraw after/, { do: 'redraw', piece: 'earwear:ring', code: CODE }, step('put_on', 'neckwear:bow'))
  await fails(/put_on first/, { do: 'redraw', piece: 'neckwear:bow', code: CODE })
  await did('undo', { of: 'figure' })
  assert.deepEqual(draft().changes, {})
})

test('a piece drawn by code is called what the AI likes in the same call, and is coloured and drawn anew where it is', async () => {
  const { did, failed, draft, painted } = await opened()
  const { rev } = (await did('get_figure')).edit
  const { named: names, changed } = await did('edit_figure', { base_rev: rev, label: '画', steps: [
    { do: 'add', as: 'star', code: CODE, x: 450, y: 600, width: 100, height: 20, name: '星' },
    step('colour', 'star', { hue: 40 }), step('motion', 'star', { motion: 'dangle' }), step('place', 'star', { kind: 'headwear' }), step('order', 'star', { below: 'front-hair' }),
  ] })
  assert.deepEqual(names, { star: 'headwear:added-a' })
  assert.deepEqual(painted, [['星', { width: 100, height: 20, x: 450, y: 600, turn: undefined, flip: undefined }]])
  // It is cut to what is drawn: 40 wide, from 10 on of 100, about 450.
  const [star] = draft().added!
  assert.deepEqual([star.x, star.y, star.place, star.recolor?.hue, changed[0].added.colour.hue], [410, 590, { below: 'front-hair' }, 40, 40])
  const { rev: next } = (await did('get_figure')).edit
  await did('edit_figure', { base_rev: next, label: '改', steps: [step('redraw', 'headwear:added-a', { code: CODE, width: 60, height: 60 }), step('reset', 'headwear:added-a', { what: 'colour' })] })
  assert.deepEqual(painted.at(-1), ['headwear:added-a', 410, { code: CODE, size: [60, 60] }])
  const [again] = draft().added!
  // Its middle was at 430, 600 and went 5 to the right; it hangs from where it did.
  assert.deepEqual([again.image, again.x + 20, again.y + 20, again.recolor, again.motion], ['anew', 435, 600, undefined, star.motion])
  const fails = async (what: RegExp, ...steps: object[]) => assert.match((await failed('edit_figure', { base_rev: (await did('get_figure')).edit.rev, label: 'x', steps }) as unknown as { how: string }).how, what)
  await fails(/give width and height/, { do: 'add', code: CODE })
  await fails(/4096/, { do: 'add', code: CODE, width: 5000, height: 10 })
  await fails(/another piece already/, { do: 'add', code: CODE, width: 9, height: 9, as: 'earwear:ring' })
  await fails(/another piece already/, { do: 'add', code: CODE, width: 9, height: 9, as: 'a' }, { do: 'add', code: CODE, width: 9, height: 9, as: 'a' })
  await fails(/no piece a/, { do: 'add', code: CODE, width: 9, height: 9, as: 'a' }, step('drop', 'a'), step('rename', 'a', { name: 'x' }))
  await fails(/no piece b/, { do: 'add', code: CODE, width: 9, height: 9, as: 'a' }, step('rename', 'b', { name: 'x' }))
})

test('what draws is stopped between one layer and the next, and nothing is changed', async () => {
  const { agent, did, draft, painted } = await opened()
  const before = draft()
  const going = agent.answer({ client: 'claude-code', from: 1, tool: 'edit_figure', args: { base_rev: (await did('get_figure')).edit.rev, label: 'x', steps: [step('colour', 'earwear:ring', { hue: 3 }), { do: 'redraw', piece: 'earwear:ring', code: `${CODE} slow` }] } })
  while (painted.length === 0) await new Promise(resolve => setTimeout(resolve, 5))
  const { id } = (agent as unknown as { jobs: { id: string }[] }).jobs.at(-1)!
  await agent.answer({ client: 'claude-code', from: 1, tool: 'job', args: { job: id, action: 'cancel' } })
  assert.equal((await going as { code: string }).code, 'stopped')
  assert.equal(draft(), before)
})

test('a name is free again once its piece is dropped', async () => {
  const { did, draft } = await opened()
  const star = { do: 'add', as: 'a', code: CODE, width: 9, height: 9 }
  const { named } = await did('edit_figure', { base_rev: (await did('get_figure')).edit.rev, label: '画', steps: [star, step('drop', 'a'), { ...star, kind: 'headwear' }, step('rename', 'a', { name: '二' })] })
  assert.deepEqual([draft().added!.map(({ label }) => label), named], [['二'], { a: draft().added![0].target }])
})

test('the code of a picture is had again', async () => {
  const there = new Map<string, string>()
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => there.get(key) ?? null, setItem: (key: string, value: string) => there.set(key, value) } })
  try {
    const { did, failed } = await opened()
    await did('edit_figure', { base_rev: (await did('get_figure')).edit.rev, label: '画', steps: [{ do: 'redraw', piece: 'earwear:ring', code: CODE }] })
    const [unknown] = (await did('get_figure', { code: 'earwear:ring' })).edit.code
    assert.deepEqual([unknown.layers, unknown.code], [['earwear:ring'], null])
    assert.match(unknown.how, /f\.original is the picture as it is now/)
    keepCode('earwear:ring by code', CODE)
    const { edit } = await did('get_figure', { code: 'earwear:ring' })
    assert.deepEqual([edit.code, edit.pieces.find(({ id }: any) => id === 'earwear:ring').changed.drawn_by_code], [[{ layers: ['earwear:ring'], code: CODE }], ['earwear:ring']])
    forgetCode()
    const [gone] = (await did('get_figure', { code: 'earwear:ring' })).edit.code
    assert.deepEqual([gone.layers, gone.code], [['earwear:ring'], null])
    assert.match(gone.how, /f\.original is still the picture from before/)
    assert.equal((await failed('get_figure', { code: 'nothing' })).code, 'not_found')
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before)
    else delete (globalThis as any).localStorage
  }
})

test('a picture drawn later as it was asked for is no change of the user’s', async () => {
  const { did, log, desk, whenReady, draft, put } = studio()
  const { rev } = await did('open_figure', { figure: 'mira' })
  // As the page does: the picture is drawn, and put in every draft there was.
  whenReady(() => {
    const once = log.through(draft => (draft.added?.some(({ asks }) => asks) ? { ...draft, added: draft.added.map(piece => (piece.asks ? finished(null, piece, { shape: piece.asks.shape, image: { hash: 'small', width: 100, height: 50 }, middle: [50, 25] }) : piece)) } : draft))
    put(once(draft()))
  })
  const { rev: next } = await did('edit_figure', { base_rev: rev, label: '加', steps: [{ do: 'add', path: '/a/pin.png', x: 450, y: 600, width: 100 }] })
  const { edit } = await did('get_figure')
  assert.deepEqual([edit.rev, draft().added![0].image, edit.lately.length], [next, 'small', 1])
  assert.deepEqual(edit.pieces.at(-1).added, { x: 450, y: 600, width: 100, height: 50, width_from_to: [20, 600], worn_on: 'torso', above: 'topwear', motion: 'none' })
  await did('edit_figure', { base_rev: next, label: '挪', steps: [step('place', 'objects:added-a', { x: 460 })] })
  await did('save_figure', { base_rev: edit.rev })
  // Read back from what was saved, it does not say what it was drawn from, nor how large it is.
  put({ ...draft(), added: draft().added!.map(({ shape, ...piece }) => ({ ...piece, width: 0, height: 0 })) })
  assert.equal((await did('get_figure')).edit.lately.length, 2)
  await did('undo', { of: 'figure' })
  assert.deepEqual([draft().added![0].x, desk.hands!.log.byAgent(draft())?.label], [400, '挪'])
  await did('undo', { of: 'figure' })
  assert.equal(draft().added, undefined)
})

test('bones put by hand go with their piece, whatever else is done in the same batch', async () => {
  const { did, failed, draft, put } = studio()
  const pin = { do: 'add', path: '/a/pin.png' }
  const { rev } = await did('open_figure', { figure: 'mira' })
  const { rev: read } = await did('edit_figure', { base_rev: rev, label: '加两件', steps: [pin, { ...pin, kind: 'headwear' }] })
  const [a, b] = draft().added!.map(({ target }) => target)
  const bones = [[[450, 400], [450, 450]]] as never
  put({ ...draft(), chains: { [a]: bones } })
  // The user put them after it was read: it is not dropped from under them.
  assert.deepEqual((await failed('edit_figure', { base_rev: read, label: 'x', steps: [step('drop', a)] }) as any).changed, [{ id: a, by: 'the user', label: '' }])
  const now = async () => (await did('get_figure')).edit.rev
  // Its name is given to the next one, its bones are not.
  await did('edit_figure', { base_rev: await now(), label: '换', steps: [step('drop', a), pin] })
  assert.deepEqual([draft().added!.map(({ target }) => target), draft().chains], [[b, a], undefined])
  await did('undo', { of: 'figure' })
  assert.deepEqual(draft().chains, { [a]: bones })
  await did('edit_figure', { base_rev: await now(), label: '挪', steps: [step('place', a, { x: 500 }), step('place', a, { kind: 'neckwear' }), pin] })
  assert.deepEqual(draft().chains, { 'neckwear:added-a': [[[500, 400], [500, 450]]] })
  // Bones of another piece are no change of this one.
  put({ ...draft(), chains: { ...draft().chains, [b]: bones } })
  await did('undo', { of: 'figure' })
  assert.deepEqual([draft().added!.map(({ target }) => target), draft().chains], [[a, b], { [a]: bones, [b]: bones }])
})

test('a piece the user made another kind of is the user’s: not taken back over, nor said to be missing', async () => {
  const { did, failed, draft, put } = studio()
  const { rev } = await did('open_figure', { figure: 'mira' })
  const { rev: first } = await did('edit_figure', { base_rev: rev, label: '红', steps: [step('colour', 'neckwear:bow', { hue: 20 })] })
  const { rev: read } = await did('edit_figure', { base_rev: first, label: '加', steps: [{ do: 'add', path: '/a/pin.png' }] })
  put({ ...draft(), added: draft().added!.map(piece => ({ ...piece, target: 'neckwear:added-a' })) })
  assert.equal((await failed('undo', { of: 'figure' })).code, 'changed_meanwhile')
  assert.equal(draft().changes['neckwear:bow'].recolor?.hue, 20)
  assert.equal((await failed('edit_figure', { base_rev: read, label: 'x', steps: [step('place', 'objects:added-a', { x: 3 })] })).code, 'changed_meanwhile')
})

test('stepped back over by the user, an AI’s change of kind does not keep it from its earlier ones', async () => {
  const { did, draft, put } = studio()
  const { rev } = await did('open_figure', { figure: 'mira' })
  const { rev: next } = await did('edit_figure', { base_rev: rev, label: '加', steps: [{ do: 'add', path: '/a/pin.png' }] })
  const before = draft()
  await did('edit_figure', { base_rev: next, label: '换', steps: [step('place', 'objects:added-a', { kind: 'headwear' })] })
  assert.equal(draft().added![0].target, 'headwear:added-a')
  put(before)
  assert.equal((await did('undo', { of: 'figure' })).undone, '加')
  assert.equal(draft().added, undefined)
})

test('a LivLiv character is made a figure of, and what is lost and its terms are told', async () => {
  const { did, failed, managed } = await opened()
  const made = await did('manage_figure', { action: 'convert', path: '/a/liv.livliv', label: '转换' })
  assert.equal(made.key, 'liv')
  assert.deepEqual([made.made_from.source_author, made.made_from.source_license], [{ name: 'Someone' }, { id: 'CC-BY-ND-4.0' }])
  assert.match(made.made_from.terms, /forbids passing on.*The mark/)
  assert.deepEqual([made.made_from.lost.source_faces_only_alike, made.made_from.lost.laugh_as_drawn, made.made_from.lost.switches_fixed], [['Shy'], true, 2])
  const hash = 'b'.repeat(64)
  await did('manage_figure', { action: 'convert', figure: `livliv:${hash}`, label: '转换' })
  assert.deepEqual(managed, [{ do: 'convert', whence: { path: '/a/liv.livliv' } }, { do: 'convert', whence: { hash } }])
  assert.equal((await failed('manage_figure', { action: 'convert', figure: `catchlight:${hash}`, label: 'x' })).code, 'cannot_do')
  for (const args of [{}, { figure: 'other' }, { path: '//there/share/a.livliv' }]) assert.equal((await failed('manage_figure', { action: 'convert', label: 'x', ...args })).code, 'bad_value')
  assert.equal((await failed('manage_figure', { action: 'rename', figure: `livliv:${hash}`, name: 'x', label: 'x' })).code, 'cannot_do')
})

test('figures are named, put aside and gone back on; what a version needs is told', async () => {
  const { did, failed, managed, put, draft } = await opened()
  await did('manage_figure', { action: 'rename', figure: 'other', name: ' Mio ', label: '改名' })
  await did('manage_figure', { action: 'put_aside', figure: 'other', label: '收起' })
  assert.equal((await failed('manage_figure', { action: 'put_back', figure: 'other', label: 'x' })).code, 'cannot_do')
  assert.equal((await did('manage_figure', { action: 'bring_in', path: '/p', label: '导入' })).key, 'new')
  assert.deepEqual(managed.map(({ do: what }) => what), ['rename', 'aside', 'import'])
  assert.equal((managed[0] as { name: string }).name, 'Mio')

  const { edit: { rev } } = await did('get_figure', { figure: 'mira' })
  assert.equal((await failed('manage_figure', { action: 'use_version', version: 'p1', base_rev: rev, label: 'x' })).code, 'cannot_do')
  assert.equal((await failed('manage_figure', { action: 'use_version', version: 'p9', base_rev: rev, label: 'x' })).code, 'not_found')
  assert.equal((await failed('manage_figure', { action: 'discard', base_rev: rev, label: 'x' })).code, 'cannot_do')
  const mine = { changes: { 'neckwear:bow': { name: 'x' } }, unmatched: [] }
  put(mine)
  assert.equal((await failed('manage_figure', { action: 'discard', base_rev: rev, label: 'x' })).code, 'changed_meanwhile')
  const now = (await did('get_figure', { figure: 'mira' })).edit.rev
  await did('manage_figure', { action: 'discard', base_rev: now, label: '放弃' })
  assert.deepEqual(draft().changes, {})
  await did('undo', { of: 'figure' })
  assert.deepEqual(draft().changes, mine.changes)
})

test('what only the user decides is asked, and is as they say', async () => {
  const { did, failed, questions, saying, put } = await opened()
  assert.equal((await did('ask_user', { for: 'remove', figure: 'other' })).answered, 'yes')
  saying('no')
  const { edit: { rev } } = await did('get_figure', { figure: 'mira' })
  assert.equal((await did('ask_user', { for: 'redraw', piece: 'neckwear:bow', words: ' 红色 ', base_rev: rev })).answered, 'no')
  assert.deepEqual(questions.map(({ what }) => what), ['remove', 'repaint'])
  assert.equal((questions[1] as { words: string, layer: string }).words, '红色')
  assert.equal((await failed('ask_user', { for: 'remove' })).code, 'bad_value')
  // She is not the site's.
  assert.equal((await failed('ask_user', { for: 'save_to_site', base_rev: rev })).code, 'cannot_do')
  saying('failed')
  assert.equal((await failed('ask_user', { for: 'remove', figure: 'other' })).code, 'failed')
  put({ changes: { 'neckwear:bow': { name: 'x' } }, unmatched: [] })
  assert.equal((await failed('ask_user', { for: 'redraw', piece: 'neckwear:bow', words: 'x', base_rev: rev })).code, 'changed_meanwhile')

  const site = studio(true)
  const at = (await site.did('open_figure', { figure: 'site:mira' })).rev
  assert.equal((await site.failed('ask_user', { for: 'save_to_site', base_rev: at })).code, 'cannot_do')
  assert.equal((await site.failed('manage_figure', { action: 'rename', name: 'x', label: 'x' })).code, 'cannot_do')
  site.put({ changes: { 'neckwear:bow': { name: 'x' } }, unmatched: [] })
  const later = (await site.did('get_figure', { figure: 'site:mira' })).edit.rev
  assert.equal((await site.did('ask_user', { for: 'save_to_site', base_rev: later })).answered, 'yes')
  assert.equal((await site.failed('ask_user', { for: 'remove', figure: 'site:mira' })).code, 'cannot_do')
})

test('what the user does while they are waited for is seen before anything is done', async () => {
  const { did, failed, put, draft, hold, managed, questions } = await opened()
  put({ changes: { 'neckwear:bow': { name: 'x' } }, unmatched: [] })
  const { edit: { rev } } = await did('get_figure', { figure: 'mira' })
  const theirs: Draft = { changes: { 'neckwear:bow': { name: 'y' } }, unmatched: [] }
  for (const [tool, args] of [['manage_figure', { action: 'discard', label: 'x' }], ['ask_user', { for: 'redraw', piece: 'neckwear:bow', words: 'x' }]] as const) {
    hold('moving')
    const answer = failed(tool, { ...args, base_rev: rev })
    setTimeout(() => {
      put({ ...theirs, changes: { ...theirs.changes } })
      hold(null)
    }, 80)
    assert.equal((await answer).code, 'changed_meanwhile')
  }
  assert.deepEqual([draft().changes, managed, questions], [theirs.changes, [], []])
})

test('she is written out as one file, or as a folder when that is asked for', async () => {
  const { did, asked } = await opened()
  assert.equal((await did('export_figure', { what: 'package', dir: '/out' })).path, '/out/Mira.chara')
  assert.equal((await did('export_figure', { what: 'package', folder: true, name: 'For Godot', dir: '/out' })).path, '/out/For Godot')
  assert.deepEqual(await did('export_figure', { what: 'project', dir: '/out' }).then(({ path, with_unsaved }) => [path, with_unsaved]), ['/out/Mira.charaproj', false])
  assert.deepEqual(asked, ['p1 false', 'p1 true', 'project'])
})

test('a package is brought in from this computer alone, and what is stopped is told as that', async () => {
  const { agent, did, failed, managed, saying, hold } = await opened()
  for (const path of ['\\\\there\\share', '//there/share', 'there', '\\??\\UNC\\there']) assert.equal((await failed('manage_figure', { action: 'bring_in', path, label: 'x' })).code, 'bad_value')
  assert.equal(managed.length, 0)
  assert.equal((await failed('export_figure', { what: 'picture', dir: 'there' })).code, 'bad_value')
  assert.match((await failed('manage_figure', { action: 'bring_in', path: '/half.chara', label: 'x' })).how, /^This file is damaged/)
  const newer = await failed('manage_figure', { action: 'bring_in', path: '/newer.charaproj', label: 'x' })
  assert.equal(newer.code, 'needs_update')
  assert.match(newer.how, /9\.1\.0/)
  assert.equal((await failed('manage_figure', { action: 'read_site', label: 'x' })).code, 'cannot_do')
  assert.deepEqual((await studio(true).did('manage_figure', { action: 'read_site', label: 'x' })).figures.map(({ key }: { key: string }) => key), ['site:mira'])
  // The one the AI ends, and the one the user ends by cutting it off.
  hold('moving')
  const waits = agent.answer({ client: 'claude-code', from: 1, tool: 'ask_user', args: { for: 'remove', figure: 'other' } })
  const { id } = (agent as unknown as { jobs: { id: string }[] }).jobs.at(-1)!
  setTimeout(hold, 80, null)
  await agent.answer({ client: 'claude-code', from: 1, tool: 'job', args: { job: id, action: 'cancel' } })
  assert.equal((await waits as { code: string }).code, 'stopped')
  hold('moving')
  const cut = agent.answer({ client: 'claude-code', from: 1, tool: 'ask_user', args: { for: 'remove', figure: 'other' } })
  agent.stop()
  hold(null)
  assert.equal((await cut as { code: string }).code, 'off')
  saying('yes')
  await did('ask_user', { for: 'remove', figure: 'other' })
})

test('versions are compared by what was changed', async () => {
  const { did, failed, put } = await opened()
  put({ changes: { 'neckwear:bow': { name: '蝴蝶结', recolor: { hue: 30, saturation: 0, lightness: 0 } } }, unmatched: [] })
  const { compared } = await did('get_figure', { figure: 'mira', compare: ['p1', 'draft'] })
  assert.deepEqual(compared.differences.map(({ what, of }: { what: string, of: string }) => [what, of]).sort(), [['colour', 'neckwear:bow'], ['rename', 'neckwear:bow']])
  assert.equal((await failed('get_figure', { figure: 'other', compare: ['o1', 'draft'] })).code, 'cannot_do')
  assert.equal((await failed('get_figure', { figure: 'mira', compare: ['p1', 'zz'] })).code, 'not_found')
})

test('what the user has before them is told, and a piece is chosen for them to see', async () => {
  const { did, failed, onScreen } = await opened()
  onScreen({ held: { ...AT_REST, headYaw: 1, light: 'warm' }, messages: ['已保存'] }, ['缎带没有存进去'])
  const { edit } = await did('get_figure')
  assert.deepEqual(edit.user, { chosen: null, tool: 'choosing and changing pieces', showing: 'her as she is now', pose: { yaw: 1, pitch: 0, roll: 0, light: 'warm' }, told_by_the_studio: ['已保存'], left_out_when_saved: ['缎带没有存进去'] })
  assert.equal((await did('open_figure', { figure: 'mira', show: 'neckwear:bow' })).user.chosen, 'neckwear:bow')
  assert.equal((await failed('open_figure', { figure: 'mira', show: 'hat' })).code, 'not_found')
  const project = await did('get_project')
  assert.deepEqual([project.figure_open.user_has_chosen, project.user_is_in, project.language, project.image_service, project.site], ['neckwear:bow', 'figure', 'zh', true, 'not connected'])
  assert.deepEqual(project.figures.map(({ key, unsaved }: any) => [key, unsaved]), [['mira', undefined], ['other', true]])
})

test('how a piece moves, where it is drawn and what is over it are told', async () => {
  const { did } = await opened()
  const { edit } = await did('get_figure')
  const ring = edit.pieces.find(({ id }: any) => id === 'earwear:ring')
  assert.deepEqual([ring.at, ring.motion], [{ x: 115, y: 225, width: 30, height: 50 }, { motion: 'dangle', stiffness: 0.6, weight: 0.6, x: 5, y: 6 }])
  // The package's own box, where what is drawn is not known.
  assert.deepEqual(edit.pieces.find(({ id }: any) => id === 'neckwear:bow').at, { x: 20, y: 20, width: 20, height: 20 })
  assert.deepEqual(edit.back_to_front, ['front-hair', 'topwear', 'neckwear:bow', 'earwear:ring', 'handwear@l'])
  assert.deepEqual(stackOf({ ...playback, layers: playback.layers.map((layer, index) => ({ ...layer, z: -index })) } as Playback).slice(0, 2), ['handwear@l', 'earwear:ring'])
})

test('one of the areas split into a piece goes back alone, and changes of what is not there are let go of', () => {
  const area = (from: string) => ({ target: 'neckwear:bow', from, mask: from, x: 0, y: 0 })
  const draft = { ...NOTHING, unmatched: [{ op: 'remove', target: 'gone' }], assigned: [area('a'), area('b'), { ...area('c'), target: 'earwear:ring' }] } as unknown as Draft
  const done = (step: object) => figureDone(draft, base, references, [step as never], ADDING)
  assert.deepEqual(done({ do: 'reset', piece: 'neckwear:bow', what: 'split', index: 1 }).assigned?.map(({ from }) => from), ['a', 'c'])
  assert.deepEqual(done({ do: 'reset', piece: 'neckwear:bow', what: 'split' }).assigned?.map(({ from }) => from), ['c'])
  assert.deepEqual(done({ do: 'reset', what: 'unmatched' }).unmatched, [])
  assert.throws(() => done({ do: 'reset', piece: 'neckwear:bow', what: 'split', index: 2 }), /index must be 0 to 1/)
  assert.throws(() => done({ do: 'reset', piece: 'neckwear:bow', what: 'colour', index: 0 }), /index/)
})

test('where a piece hangs from is not put when bones say it, nor off her canvas', () => {
  const move = (draft: Draft, more: object) => figureDone(draft, base, references, [step('motion', 'earwear:ring', more)], ADDING)
  assert.deepEqual(move(NOTHING, { x: 50 }).changes['earwear:ring'].motion?.anchor, [50, 6])
  assert.throws(() => move(NOTHING, { x: 9000 }), /900 by 1200/)
  assert.throws(() => move({ ...NOTHING, chains: { 'earwear:ring': [[[1, 1], [1, 9]]] } }, { x: 50 }), /swings by its bones/)
})

test('a pose may be the user’s own, with more over it', () => {
  const none = { L: [], R: [] }
  const user = { ...AT_REST, headYaw: 1, face: 'smile' as const, light: 'warm' as const }
  assert.deepEqual(heldOf({ as_the_user: true }, none, user), user)
  assert.deepEqual(heldOf({ as_the_user: true, head: 'straight', wind: true }, none, user), { ...user, headYaw: 0, wind: true })
  assert.deepEqual(heldOf({ face: 'half-shut' }, none, user), { ...AT_REST, lids: 0.5 })
  const signed = heldOf({ face: 'smug', sign: 'notes' }, none, user)
  assert.deepEqual(signed, { ...AT_REST, face: 'smug', sign: 'notes' })
  assert.deepEqual(heldOf({ as_the_user: true, sign: 'none' }, none, signed), { ...AT_REST, face: 'smug' })
  assert.throws(() => heldOf({ face: 'silly' }, none, user, ['smug']), /silly was not drawn for her: she can be shown with smug/)
  assert.throws(() => heldOf({ sign: 'notes' }, none, user, ['smug']), /notes was not drawn/)
  assert.deepEqual(heldOf({ controls: { iris: 0.6 } }, none, user), { ...AT_REST, fine: { iris: 0.6 } })
  assert.deepEqual(heldOf({ as_the_user: true, controls: { iris: 0.6 } }, none, { ...user, fine: { iris: 1.2, lips: 1 }, talks: true, idle: false }), { ...user, fine: { iris: 0.6, lips: 1 } })
  assert.throws(() => heldOf({ controls: { iris: 9 } }, none, user), /iris is a number from 0.5 to 1.3/)
  assert.throws(() => heldOf({ controls: { turn: 1 } }, none, user), /there is no turn.*Her head goes by head/)
  assert.throws(() => heldOf({ controls: { armLeft: 1 } }, none, user, ['smug'], ['iris']), /armLeft would move nothing of her; there are iris/)
})

test('why what they agreed to did not go through is told, and the words that were sent', async () => {
  const { did, failed, saying } = await opened()
  const { edit: { rev } } = await did('get_figure')
  const redraw = { for: 'redraw', piece: 'neckwear:bow', words: '红色', base_rev: rev }
  saying('yes', { words: '深红色' })
  assert.equal((await did('ask_user', redraw)).words_sent, '深红色')
  saying('failed', { why: '额度用完了' })
  assert.match((await failed('ask_user', redraw) as unknown as { how: string }).how, /额度用完了/)
})

test('areas go back by the places they were read at, however many in one call', () => {
  const area = (from: string) => ({ target: 'neckwear:bow', from, mask: from, x: 0, y: 0 })
  const draft = { ...NOTHING, assigned: [area('a'), area('b'), area('c')] } as unknown as Draft
  const back = (index: number) => step('reset', 'neckwear:bow', { what: 'split', index })
  assert.deepEqual(figureDone(draft, base, references, [back(0), back(1)], ADDING).assigned?.map(({ from }) => from), ['c'])
  assert.throws(() => figureDone(draft, base, references, [back(1), back(1)], ADDING), /went back already/)
})

test('a piece is not put on a raised hand by arms that the same call changes', async () => {
  const { did, failed } = await opened()
  const { rev } = await did('edit_figure', { base_rev: (await did('get_figure')).edit.rev, label: 'x', steps: [{ do: 'add', path: '/a/pin.png' }] })
  const answer = await failed('edit_figure', { base_rev: rev, label: 'x', steps: [{ do: 'reset', what: 'hold' }, step('place', 'objects:added-a', { gesture: 'wave', x: 5, y: 5 })] })
  assert.match((answer as unknown as { how: string }).how, /as they are before this call/)
})

test('a piece that is there no more is not the one the user has chosen', async () => {
  const { did, onScreen } = await opened()
  onScreen({ chosen: 'bound:face', bones: 'face', tool: 'joint' })
  const { edit } = await did('get_figure')
  assert.deepEqual([edit.user.chosen, edit.user.bones], [null, 'those of her face'])
  assert.equal((await did('get_project')).figure_open.user_has_chosen, undefined)
})

test('it does again what it undid, but nothing from before what it has changed since', async () => {
  const { did, failed, draft } = await opened()
  const colour = async (hue: number) => did('edit_figure', { base_rev: (await did('get_figure')).edit.rev, label: `${hue}`, steps: [step('colour', 'neckwear:bow', { hue })] })
  await colour(10)
  await did('undo', { of: 'figure' })
  await colour(20)
  await did('undo', { of: 'figure' })
  assert.equal((await did('undo', { of: 'figure', again: true })).done_again, '20')
  assert.equal(draft().changes['neckwear:bow'].recolor?.hue, 20)
  assert.equal((await failed('undo', { of: 'figure', again: true })).code, 'cannot_do')
})

test('the places the user marked on her are told with how she was held and what is there', async () => {
  const { did, failed } = await opened()
  const about = ofFigure('mira')
  addRemark(about, { words: 'smaller', area: { x: 0, y: 0, w: 0.5, h: 0.5 }, held: { ...AT_REST, headYaw: 1 }, pieces: ['neckwear:bow', 'gone'] })
  const { edit } = await did('get_figure')
  assert.deepEqual([edit.remarks[0].words, edit.remarks[0].pose, edit.remarks[0].pieces, edit.remarks[0].width], ['smaller', { yaw: 1, pitch: 0, roll: 0 }, ['neckwear:bow'], edit.canvas.width / 2])
  assert.equal((await did('get_project')).figure_open.remarks, 1)
  assert.equal((await failed('look_figure', { remark: 1, view: 'face' })).code, 'bad_value')
  assert.equal((await failed('look_figure', { remark: 2 })).code, 'not_found')
  assert.deepEqual((await did('finish_remark', { of: 'mira', remark: 1, said: '缩小了' })).left, [])
  assert.deepEqual([remarksOf(about)[0].done, remarksOf(about)[0].said, (await did('get_figure')).edit.remarks], [true, '缩小了', undefined])
})

test('a marked place is shown with what is about it, within the picture', () => {
  const size = { width: 1000, height: 2000 }
  assert.deepEqual(aboutBox({ x: 0, y: 1900, width: 100, height: 100 }, size), { x: 0, y: 2000 - 1000 / 3, width: 1000 / 3, height: 1000 / 3 })
  assert.deepEqual(aboutBox({ x: 0, y: 100, width: 1000, height: 1700 }, size), { x: 0, y: 0, width: 1000, height: 2000 })
})

test('what an AI is told of the studio to begin with is short enough to reach it', () => {
  // The shell's own test holds it to this too, but is not run on every computer.
  assert.ok(new TextEncoder().encode(tools.instructions).length < 4000)
})
