import type { Draft, Playback } from '../edits.ts'
import type { Figure, StudioHost } from '../host.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import tools from '../../src-tauri/src/tools.json' with { type: 'json' }
import { armRows, hairRows, named, pieceRows, recordFrom } from '../edits.ts'
import { FigureDesk } from '../figureDesk.ts'
import { FigureLog } from '../figureLog.ts'
import { FACES, GESTURES, HANDS, POSE_NAMES } from '../looking.ts'
import { Agent } from './agent.ts'
import { Bench } from './bench.ts'
import { Refused } from './commands.ts'
import { roundOf } from './figureSheet.ts'
import { canDo, figureDone } from './figureSteps.ts'

const swing = { motion: 'dangle', anchor: [5, 6], bone: 'head', material: 'metal', stiffness: 0.6, weight: 0.6 } as const
const playback = {
  version: 9,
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

/** A studio whose figure's workspace is a draft and no page. */
function studio(site = false) {
  const figure: Figure = { key: site ? 'site:mira' : 'mira', name: 'Mira', versions: ['p1'], ...(site ? { site: { kind: 'bust', worn: true, made: [] } } : {}) }
  const desk = new FigureDesk()
  const log = new FigureLog()
  let draft = NOTHING
  let open = false
  let busy: 'moving' | 'painting' | null = null
  const saves: string[] = []
  const put = (next: Draft) => { draft = next; log.see('mira p1', draft) }
  desk.hands = {
    log,
    read: () => (open ? { figure, name: figure.name, version: figure.versions.at(-1)!, editable: true, unsaved: draft !== NOTHING, rows: named(base, draft.changes), called: row => row.label ?? row.role, colourOf: async ({ role }) => (role === 'neckwear' ? '#6040c0' : null), references, draft, playback } : null),
    busy: () => busy,
    open: async () => { open = true; log.see('mira p1', draft) },
    change: (by, label, make) => log.as(by, label, () => put(make(draft))),
    back: (by, label, make) => log.as(by, label, () => put(make(draft)), true),
    made: async () => ({ id: 'look', leftOut: [], notes: [] }),
    save: async (_by, name) => {
      if (Object.keys(draft.changes).length === 0) return null
      saves.push(JSON.stringify(recordFrom(draft, base, '').steps))
      return { figure: { key: 'here', name: name ?? figure.name, versions: ['p1', 'p2'] }, leftOut: [{ do: 'remove', piece: 'neckwear:bow', why: 'holds-others' }], notes: [], known: false }
    },
  }
  let shows = 0
  desk.onShow = () => { shows += 1 }
  const host = { films: async () => [], figures: async () => (site ? [] : [figure]), manifest: async () => ({ anime25dPlayback: playback }) } as unknown as StudioHost
  const agent = new Agent(host, new Bench(host, () => {}), () => (site ? { state: 'there', shown: { url: '', accepted: [], figures: [figure] } } : { state: 'none' }), () => {}, desk)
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
  return { agent, desk, log, saves, did, failed, put, draft: () => draft, shows: () => shows, hold: (held: typeof busy) => { busy = held } }
}

const step = (what: string, piece: string, more = {}) => ({ do: what, piece, ...more }) as never

test('what is told of poses is what there is', () => {
  const { properties } = (tools.tools.find(({ name }) => name === 'look_figure')!.inputSchema as any).properties.poses.items
  assert.deepEqual(properties.head.enum, ['straight', ...POSE_NAMES])
  assert.deepEqual([properties.face.enum, properties.gesture.enum, properties.hand.enum], [FACES, GESTURES, HANDS])
})

test('a piece is changed as its editor changes it', () => {
  const done = (...steps: never[]) => figureDone(NOTHING, base, references, steps).changes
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
  const refused = (what: RegExp, ...steps: never[]) => assert.throws(() => figureDone(NOTHING, base, references, steps), (error: Error) => error instanceof Refused && what.test(error.message))
  refused(/no piece hat/, step('take_off', 'hat'))
  for (const piece of ['front-hair', 'topwear', 'handwear@l']) refused(/skin or hair/, step('colour', piece, { hue: 1 }))
  refused(/taken off: put_on/, step('take_off', 'neckwear:bow'), step('colour', 'neckwear:bow', { hue: 1 }))
  refused(/#rrggbb/, step('colour', 'neckwear:bow', { tint: 'red' }))
  refused(/needs a tint/, step('colour', 'neckwear:bow', { tint_strength: 5 }))
  refused(/needs hue/, step('colour', 'neckwear:bow'))
  refused(/cannot be put by/, step('order', 'neckwear:bow', { above: 'neckwear:bow' }))
  refused(/one of them/, step('order', 'neckwear:bow', { above: 'front-hair', below: 'front-hair' }))
  refused(/does not take hue/, step('order', 'neckwear:bow', { hue: 3, above: 'front-hair' }))
  refused(/none of her own/, step('motion', 'neckwear:bow', { stiffness: 0.5 }))
  assert.deepEqual(canDo(base.find(({ target }) => target === 'topwear')!), [])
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
  assert.deepEqual([bow.own_colour, bow.changed], [undefined, { drawn_over_by_the_user: true }])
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
