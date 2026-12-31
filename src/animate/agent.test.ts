import type { AgentAnswer, AgentCall, AgentsPresent, StudioHost } from '../host.ts'
import type { Film } from './document.ts'
import type { Schema } from './schema.ts'
import { groundAt, placeFor } from '../scenes/placed.ts'
import assert from 'node:assert/strict'
import { addRemark, changeRemark, ofFilm, openRemarks } from '../remarks.ts'
import { test } from 'node:test'
import tools from '../../src-tauri/src/tools.json' with { type: 'json' }
import { Agent } from './agent.ts'
import { LivLivAccount } from '../livlivAccount.ts'
import { LivLivShelf } from '../livlivShelf.ts'
import { AgentDesk, nameOfClient } from './agentDesk.ts'
import { acrossOf, Looker } from './agentLook.ts'
import { askedOfAgent, setupsFor } from './agentSetups.ts'
import { Bench, HAND } from './bench.ts'
import { spoken } from './agent.ts'
import { FRAME_RATES, KINDS, newFilm, PARTS, ROWS } from './document.ts'
import { FilmStore } from './filmStore.ts'
import { linesIn, withLines } from './lines.ts'
import { MOUTH_SHAPES } from './mouthShapes.ts'
import { READY_SCENES } from '../scenes/ready.ts'
import { READY_ACTIONS } from './readyActions.ts'
import { SCORES } from './face.ts'
import { shifted } from './shots.ts'
import { roomFor } from './room.ts'
import { against } from './schema.ts'

/** A studio with one figure that draws nothing, and films kept in memory. */
async function studio(gestures: ['L' | 'R', string][] = []) {
  const films = new Map<string, { id: string, name?: string, action?: unknown }>()
  const host = {
    films: async () => [...films.values()].map(({ id, name = '', action }) => ({ id, name, changed: 0, action: action !== undefined })),
    readFilm: async (id: string) => structuredClone(films.get(id)),
    writeFilm: async (film: { id: string }) => { films.set(film.id, structuredClone(film)) },
    figures: async () => [{ key: 'mira', name: 'Mira', versions: ['p1', 'p2'] }, { key: 'otto', name: 'Otto', versions: ['o1'] }],
    manifest: async () => ({ anime25dPlayback: { pixelCanvas: { width: 1000, height: 1200 }, layers: gestures.map(([side, gesture]) => ({ role: 'arm-variant', side, armVariant: { gesture } })) } }),
    readings: async (lines: string[]) => lines.map(() => 'ソラ'),
    lookAtVideo: async (path: string) => ({ name: path.split('/').pop(), bytes: 9 }),
    wordsIn: async (path: string) => { if (!path.endsWith('.lrc')) throw new Error('words-kind'); return '[00:01.00]空\n[00:03.00]' },
  } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  let shows = 0
  const agent = new Agent(host, bench, () => { shows += 1 })
  const ask = async (tool: string, args: Record<string, unknown> = {}, client = 'claude-code') => agent.answer({ client, from: client.length, tool, args })
  const did = async (tool: string, args: Record<string, unknown> = {}, client?: string) => {
    const answer = await ask(tool, args, client)
    assert.ok(answer.ok, JSON.stringify(answer))
    return answer.data as Record<string, any>
  }
  const failed = async (tool: string, args: Record<string, unknown> = {}, client?: string) => {
    const answer = await ask(tool, args, client)
    assert.ok(!answer.ok, JSON.stringify(answer))
    return answer
  }
  return { bench, agent, films, host, did, failed, shown: () => shows }
}

const nod = { row: 'her', part: 'head', kind: 'nod', start: 1, duration: 0.7, amount: 0.3 }

test('every tool is told of as it is, and what it is told of is what there is', () => {
  const segment = tools.tools.find(({ name }) => name === 'edit_timeline')!.inputSchema as any
  const { properties } = segment.properties.steps.items.properties.segment
  assert.deepEqual(properties.row.enum, ROWS)
  assert.deepEqual(properties.part.enum, PARTS)
  for (const shape of MOUTH_SHAPES) assert.match(properties.kind.description, new RegExp(`\\b${shape}\\b`))
  const { action } = tools.tools.find(({ name }) => name === 'open_project')!.inputSchema.properties as any
  assert.deepEqual(action.enum, ['blank', 'lines', ...READY_ACTIONS.map(({ clip }) => clip)])
  const { example } = tools.tools.find(({ name }) => name === 'read_scene')!.inputSchema.properties as any
  assert.deepEqual(example.enum, READY_SCENES.map(({ id }) => id))
  const { set } = segment.properties.steps.items.properties
  assert.deepEqual(set.properties.frame.properties.fps.enum, FRAME_RATES)
  // What has no hint is taken for the worst, and what is not refused is lost without a word.
  for (const tool of tools.tools) assert.equal(tool.inputSchema.additionalProperties, false)
})

test('what is not as a tool takes it is told of by its place', () => {
  const schema: Schema = { type: 'object', required: ['a'], additionalProperties: false, properties: { a: { type: 'number', minimum: 0 }, b: { type: 'array', maxItems: 1, items: { enum: ['x'] } }, c: { type: 'object', additionalProperties: { type: 'string' } } } }
  assert.equal(against(schema, { a: 1, b: ['x'], c: { k: 'v' } }), null)
  for (const [value, wrong] of [[{}, /a is needed/], [{ a: '1' }, /a must be a number/], [{ a: Number.NaN }, /a must be a number/], [{ a: -1 }, /at least 0/], [{ a: 1, b: ['y'] }, /b\[0\] must be one of x/], [{ a: 1, d: 1 }, /no d; there is a, b, c/], [{ a: 1, c: { k: 1 } }, /c\.k must be a string/], [[], /an object/]] as const) assert.match(against(schema, value)!, wrong)
})

test('an AI has what stands behind stand before the figures, darkens each alone, and fades the film', async () => {
  const { bench, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  bench.perform([{ do: 'media', id: 'p1', media: { hash: 'a'.repeat(64), ext: 'png', name: 'desk', kind: 'picture', bytes: 1, width: 1600, height: 900 } }], 'x', { by: HAND })
  const outlines = [[[0, 0.7], [1, 0.7], [1, 1], [0, 1]]]
  const batch = (covers: unknown) => ({ base_rev: rev, label: 'x', steps: [
    { do: 'add', segment: { row: 'backdrop', kind: 'picture', media: 'p1', start: 0, duration: 5, covers, contact: 0.5, dim: 0.6 } },
    { do: 'add', segment: { row: 'show', kind: 'on', start: 0, duration: 5, dim: 0.3, keys: { dim: [{ at: 0, value: 0 }, { at: 2, value: 0.3 }] } } },
    { do: 'film', set: { fades: { in: 1, out: 2, colour: '#101020' } } },
  ] })
  assert.match(JSON.stringify(await failed('edit_timeline', { ...batch(5), base_rev: (await did('get_project')).rev })), /covers must be a string or an array/)
  for (const covers of [outlines, 'all', 'p1']) {
    const { film, changed } = await did('edit_timeline', { ...batch(covers), base_rev: (await did('get_project')).rev })
    assert.deepEqual([changed[0].covers, changed[0].contact, changed[0].dim, changed[1].dim], [covers, 0.5, 0.6, 0.3])
    assert.deepEqual(film.fades, { in: 1, out: 2, colour: '#101020' })
    bench.state.store!.undo()
  }
})

test('an AI has a face come in a way of its own, and a hand come up only where one does', async () => {
  const { bench, did, failed } = await studio()
  await did('open_project', { new: 'a', figure: 'mira' })
  assert.ok(!(await did('get_figure')).kinds.body.includes('beat') && (await did('get_figure')).kinds.body.includes('shrug'))
  const edit = async (...steps: unknown[]) => ({ base_rev: (await did('get_project')).rev, label: 'x', steps })
  const lifting = (...lifts: string[]) => bench.put({ her: { package: bench.film!.figure!.package, gestures: { L: [], R: [] }, looks: ['smug'], lifts, acts: [], controls: ['turn', 'iris'], without: [], run: { size: { width: 10, height: 10 }, face: null, leans: {}, roles: [] }, make: async () => { throw new Error('no page') }, leave: () => {} } as never, loading: false })
  const beat = (side?: string) => edit({ do: 'add', segment: { row: 'her', part: 'body', kind: 'beat', start: 1, duration: 0.5, side } })
  lifting()
  assert.match((await failed('edit_timeline', await beat())).how, /arms of this figure hang/)
  assert.match((await failed('edit_timeline', await edit({ do: 'add', segment: { row: 'her', part: 'body', kind: 'giggle', start: 1, duration: 1.8 } }))).how, /giggle at 1 s is a move of LivLiv’s own/)
  assert.ok(!(await did('get_figure')).kinds.body.includes('giggle'))
  const curved = (values: unknown) => edit({ do: 'add', segment: { row: 'her', part: 'motion', kind: 'curves', start: 1, duration: 2, values } })
  assert.match((await failed('edit_timeline', await curved({ iris: 0.6, armLeft: 1 }))).how, /armLeft would move nothing of this figure. There are turn, iris/)
  // One left from another figure keeps nobody from what is not about it.
  bench.perform([{ do: 'add', segment: { id: 'left', row: 'her', part: 'motion', kind: 'curves', start: 3, duration: 2, values: { turn: 0.2, armLeft: 1 } } }], 'add')
  for (const step of [{ do: 'change', id: 'left', set: { start: 3.5 } }, { do: 'change', id: 'left', set: { values: { turn: 0.4 } } }, { do: 'split', id: 'left', at: 4.5 }]) await did('edit_timeline', await edit(step))
  assert.match((await failed('edit_timeline', await edit({ do: 'change', id: 'left', set: { values: { armRight: 1 } } }))).how, /: armRight would move nothing/)
  lifting('L')
  assert.match((await failed('edit_timeline', await beat())).how, /only the hand L/)
  assert.match((await failed('edit_timeline', await beat('both'))).how, /only the hand L/)
  assert.equal((await did('edit_timeline', await beat('L'))).changed[0].kind, 'beat')
  const [{ id, shift, via }] = (await did('edit_timeline', await edit({ do: 'add', segment: { row: 'her', part: 'face', kind: 'smug', start: 2, duration: 3, shift: 'pause', via: 'amazed' } }))).changed
  assert.deepEqual([shift, via], ['pause', 'amazed'])
  const face = () => bench.film!.segments.find(each => each.id === id)!
  await did('edit_timeline', await edit({ do: 'change', id, set: { via: 'none' } }))
  assert.deepEqual([face().shift, face().via], ['pause', undefined])
  await did('edit_timeline', await edit({ do: 'change', id, set: { shift: 'none' } }))
  assert.equal(face().shift, undefined)
})

test('an AI does with a film what a hand does', async () => {
  const { bench, did, shown } = await studio()
  assert.equal((await did('get_project')).project, null)
  const begun = await did('open_project', { new: 'Song' })
  assert.deepEqual([begun.project.source_name, shown()], ['Song', 1])
  const steps = [{ do: 'add', segment: nod }, { do: 'film', set: { seconds: 12, frame: { background: '#ffffff' } } }]
  const edited = await did('edit_timeline', { base_rev: begun.rev, label: '点头', steps })
  assert.deepEqual([edited.changed[0].kind, edited.changed[0].by, edited.changed[0].locked, edited.film.frame.width], ['nod', 'agent', true, 1920])
  const byAgent = bench.film!
  bench.state.store!.undo()
  bench.perform([{ do: 'add', segment: { ...nod, row: 'her', part: 'head', locked: true } }, { do: 'film', set: { seconds: 12, frame: { ...bench.film!.frame, background: '#ffffff' } } }], 'add')
  assert.deepEqual({ ...bench.film!, segments: bench.film!.segments.map(segment => ({ ...segment, source: 'agent' })) }, byAgent)
})

test('a batch is done whole or not at all, and tried without being done', async () => {
  const { bench, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  const batch = (steps: unknown[], more = {}) => ({ base_rev: rev, label: 'x', steps, ...more })
  const wrong = await failed('edit_timeline', batch([{ do: 'add', segment: nod }, { do: 'remove', id: 's9' }]))
  assert.equal(wrong.code, 'bad_value')
  assert.match(wrong.how, /steps\[1\].*s9.*Nothing was done/)
  assert.match((await failed('edit_timeline', batch([{ do: 'add', segment: { ...nod, kind: 'jump' } }]))).how, /jump is not one of/)
  assert.match((await failed('edit_timeline', batch([{ do: 'change', id: 's1', set: { seconds: 3 } }]))).how, /seconds cannot be set here/)
  assert.match((await failed('edit_timeline', batch([{ do: 'media', id: 'm1' }]))).how, /must be one of add/)
  assert.equal((await did('edit_timeline', batch([{ do: 'add', segment: nod }], { dry_run: true }))).changed.length, 1)
  assert.equal(bench.film!.segments.length, 0)
})

test('what the user changed since is not changed over; anything else is', async () => {
  const { bench, did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'a' })
  ;({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'add', segment: nod }, { do: 'add', segment: { ...nod, start: 4 } }] }))
  const [first, second] = bench.film!.segments.map(({ id }) => id)
  bench.perform([{ do: 'change', id: first, set: { start: 2 } }], 'move', { by: HAND })
  const change = (id: string) => ({ base_rev: rev, label: 'y', steps: [{ do: 'change', id, set: { amount: 1 } }] })
  const clash = await failed('edit_timeline', change(first))
  assert.deepEqual([clash.code, (clash.changed as { id: string, by: string }[])[0].id], ['changed_meanwhile', first])
  await did('edit_timeline', change(second))
  assert.deepEqual(bench.film!.segments.map(({ start, amount }) => [start, amount]), [[2, 0.3], [4, 1]])
  // One of another film, or of the last time it was open.
  assert.equal((await failed('edit_timeline', { ...change(second), base_rev: 'zzzz.1' })).code, 'changed_meanwhile')

  // It undoes its own, not the user's.
  assert.equal((await did('undo')).undone, 'y')
  assert.deepEqual(bench.film!.segments.map(({ start, amount }) => [start, amount]).sort(), [[2, 0.3], [4, 0.3]])
  assert.equal((await failed('undo')).code, 'changed_meanwhile')
  assert.equal((await failed('undo', {}, 'codex')).code, 'cannot_do')
})

test('it waits for what the user has under the pointer', async () => {
  const { bench, did } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  bench.hold(true)
  let through = false
  const going = did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'add', segment: nod }] }).then(() => { through = true })
  await did('get_project')
  assert.equal(through, false)
  bench.hold(false)
  await going
  assert.equal(bench.film!.segments.length, 1)
})

test('it is told what a figure can do, and how words are read', async () => {
  const { bench, did, failed } = await studio([['R', 'wave']])
  assert.equal((await failed('get_figure')).code, 'cannot_do')
  const can = await did('get_figure', { figure: 'mira' })
  assert.deepEqual([can.version, can.gestures.R, can.gestures.L, can.kinds.head], ['p2', ['wave'], [], KINDS.head])
  assert.equal((await failed('get_figure', { figure: 'nobody' })).code, 'not_found')
  assert.equal((await failed('open_project', { figure: 'nobody', new: 'b' })).code, 'not_found')
  assert.equal(bench.film, null)
  const { rev } = await did('open_project', { new: 'a' })
  const { words } = await did('add_media', { as: 'words', text: '空\nあお', base_rev: rev })
  assert.deepEqual([words.language, words.lines], ['ja', [{ source_text: '空', read_as: 'ソラ' }, { source_text: 'あお', read_as: 'あお' }]])
  assert.equal((await failed('job', { job: 'j9' })).code, 'not_found')
  assert.equal((await failed('draft_timeline', { base_rev: (await did('get_project')).rev })).code, 'cannot_do')
})

test('what is said is given in runs between its pauses', () => {
  const shape = (start: number, text?: string) => ({ id: `m${start}`, row: 'mouth', kind: 'a', start, duration: 0.2, amount: 1, source: 'auto', text }) as const
  assert.deepEqual(spoken([shape(0, 'あ'), shape(0.2), shape(0.45, 'お'), shape(2, 'い')]), [{ start: 0, end: 0.65, sounds: 'あお' }, { start: 2, end: 2.2, sounds: 'い' }])
  assert.deepEqual(spoken([shape(0, 'あ'), shape(2, 'い')], 1), [{ start: 2, end: 2.2, sounds: 'い' }])
})

test('a sheet’s cells are as large as they can be', () => {
  assert.deepEqual([acrossOf(1, 1.8), acrossOf(12, 16 / 9), acrossOf(12, 9 / 16), acrossOf(4, 1)], [1, 3, 4, 2])
})

test('what is pasted starts the studio wherever it is', () => {
  const [code, desktop, codex] = setupsFor("/Applications/It's here/Studio")
  assert.equal(code.text, "claude mcp add --scope user --transport stdio charamove-studio -- '/Applications/It'\\''s here/Studio' --mcp")
  assert.equal(JSON.parse(desktop.text).mcpServers['charamove-studio'].command, "/Applications/It's here/Studio")
  const windows = setupsFor('C:\\Program Files\\Studio.exe')
  assert.match(windows[0].text, /-- "C:\\Program Files\\Studio\.exe" --mcp$/)
  assert.match(windows[2].text, /command = "C:\\\\Program Files\\\\Studio\.exe"/)
  assert.match(codex.text, /command = "\/Applications\/It's here\/Studio"/)
})

test('an AI is told all it needs to add the studio by itself, in each language', async () => {
  // The words mark the page with their language.
  Object.assign(globalThis, { document: { documentElement: {} } })
  try {
    const { chooseLanguage } = await import('../copy.ts')
    const page = await import('./copy.ts')
    for (const each of ['zh', 'ja', 'en', 'ko'] as const) {
      chooseLanguage(each)
      for (const program of ["/Applications/It's here/Studio", 'C:\\Program Files\\Charamove Studio\\studio.exe']) {
        const said = askedOfAgent(program, page.words)
        // As it is, and as each program reads it.
        assert.ok(said.split('\n').some(line => line.endsWith(program)))
        for (const { name, where, text } of setupsFor(program)) {
          assert.ok(said.includes(name) && said.includes(page.words.agentsWhere[where]))
          assert.ok(said.includes(`\n\`\`\`\n${text}\n\`\`\``), text)
        }
        const [, json] = /```\n(\{[^]*?\n\})\n```/.exec(said)!
        assert.deepEqual(JSON.parse(json).mcpServers['charamove-studio'], { command: program, args: ['--mcp'] })
        assert.match(said, /get_project/)
        assert.equal(said.includes('%APPDATA%\\Claude\\claude_desktop_config.json'), !program.startsWith('/'))
      }
    }
  } finally {
    Reflect.deleteProperty(globalThis, 'document')
  }
})

test('calls are kept until there is something to do them', async () => {
  let tell: { onCall: (call: AgentCall) => void, onPresent: (present: AgentsPresent) => void }
  const answers: [number, AgentAnswer][] = []
  const desk = new AgentDesk({
    agents: async (told: typeof tell) => { tell = told; return { clients: [], cut: false } },
    answerAgent: async (call: number, answer: AgentAnswer) => { answers.push([call, answer]) },
  } as unknown as StudioHost)
  let asked = 0
  desk.start(() => { asked += 1 })
  tell!.onCall({ call: 1, client: 'x', from: 1, tool: 'look', args: {} })
  assert.equal(asked, 1)
  desk.serve(async ({ tool }) => { if (tool === 'bad') throw new Error('oh'); return { ok: true, data: tool } }, () => {})
  tell!.onCall({ call: 2, client: 'x', from: 1, tool: 'bad', args: {} })
  await new Promise(resolve => setTimeout(resolve, 5))
  assert.deepEqual(answers.map(([call, { ok }]) => [call, ok]), [[1, true], [2, false]])
  assert.deepEqual(['claude-code', 'claude-ai', 'codex-mcp-client', ' ', 'Some tool'].map(nameOfClient), ['Claude Code', 'Claude', 'Codex', 'AI', 'Some tool'])
})

test('what was changed just before another film is begun or opened is kept', async () => {
  const { bench, films, did } = await studio()
  const first = await bench.create('one')
  bench.perform([{ do: 'film', set: { seconds: 33 } }], 'film')
  const going = bench.create('two')
  bench.perform([{ do: 'film', set: { mouthShift: 0.05 } }], 'film')
  await going
  assert.deepEqual([(films.get(first.id) as any).seconds, (films.get(first.id) as any).mouthShift, bench.film!.name], [33, 0.05, 'two'])
  bench.perform([{ do: 'film', set: { seconds: 21 } }], 'film')
  const second = bench.film!.id
  await did('open_project', { project: first.id })
  assert.equal((films.get(second) as any).seconds, 21)
})

test('cut off, it changes nothing any more', async () => {
  const { bench, agent, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  bench.hold(true)
  const going = failed('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'add', segment: nod }] })
  await did('get_project')
  agent.stop()
  bench.hold(false)
  assert.equal((await going).code, 'off')
  assert.equal(bench.film!.segments.length, 0)
})

test('one AI’s changes are not another’s of the same name, and what the user took away was taken away', async () => {
  const { bench, agent, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  const added = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'add', segment: nod }, { do: 'add', segment: { ...nod, start: 5 } }] })
  const other = await agent.answer({ client: 'claude-code', from: 99, tool: 'undo', args: {} })
  assert.equal(other.ok, false)
  const [{ id }, { id: second }] = added.changed
  bench.perform([{ do: 'remove', id }], 'remove')
  const change = { base_rev: added.rev, label: 'y', steps: [{ do: 'change', id, set: { amount: 1 } }] }
  assert.equal((await failed('edit_timeline', change)).code, 'changed_meanwhile')
  bench.perform([{ do: 'change', id: second, set: { amount: 0.9 } }], 'change')
  assert.equal((await failed('edit_timeline', { ...change, dry_run: true, steps: [{ ...change.steps[0], id: second }] })).code, 'changed_meanwhile')
  // Another figure is put in only what was read.
  assert.equal((await failed('open_project', { figure: 'mira' })).code, 'bad_value')
  assert.equal((await failed('open_project', { figure: 'mira', project: bench.film!.id })).code, 'bad_value')
  const film = bench.film!.id
  bench.perform([{ do: 'film', set: { figure: { key: 'own', package: 'p1', name: 'Own' } } }], 'figure')
  assert.equal((await failed('open_project', { figure: 'mira', project: film, base_rev: added.rev })).code, 'changed_meanwhile')
  await did('open_project', { new: 'b', figure: 'mira' })
  assert.equal(bench.film!.figure!.key, 'mira')
})

test('what a segment passes over while its time is changed is there again after it', async () => {
  const { bench } = await studio()
  await bench.create('a')
  const shape = (start: number) => ({ do: 'add', segment: { row: 'mouth', kind: 'a', start, duration: 0.2 } }) as const
  const [first] = bench.perform([shape(0), shape(1), shape(2)], 'add')
  const to = (start: number) => {
    const now = bench.film!.segments.find(({ id }) => id === first)!
    bench.perform([{ do: 'change', id: first, set: { start } }, ...roomFor(bench.from('k'), { ...now, start })], 'move', { key: 'k' })
  }
  for (const at of [0.5, 1, 1.5]) to(at)
  assert.deepEqual(bench.film!.segments.map(({ start }) => start).sort(), [1, 1.5, 2])
  bench.state.store!.undo()
  assert.deepEqual(bench.film!.segments.map(({ start }) => start), [0, 1, 2])
})

test('cut off while a film is begun, none is; and a job is only for the one that asked', async () => {
  const { bench, agent, films, did, failed } = await studio()
  await did('open_project', { new: 'a' })
  bench.perform([{ do: 'film', set: { seconds: 20 } }], 'film')
  const going = failed('open_project', { new: 'b' })
  await Promise.resolve()
  agent.stop()
  assert.equal((await going).code, 'off')
  assert.deepEqual([films.size, bench.film!.name], [1, 'a'])
})

test('an AI undoes its picture and leaves what another shows of the same', async () => {
  const store = new FilmStore(newFilm('a', 'a'))
  const by = { source: 'agent', id: 1 } as const
  const picture = (start: number) => ({ do: 'add', segment: { row: 'backdrop', kind: 'picture', start, duration: 1, media: 'm1' } }) as const
  store.perform([{ do: 'media', id: 'm1', media: { hash: 'a'.repeat(64), ext: 'png', name: 'a', kind: 'picture' } as never }, picture(5)], { by, label: 'picture' })
  store.perform([picture(0)], { by: HAND, label: 'picture' })
  assert.equal(store.undoOwn(by), 'picture')
  assert.deepEqual([store.film.segments.map(({ start }) => start), Object.keys(store.film.media)], [[0], ['m1']])
})

test('an AI makes an action for a game: begun from a ready one, of hers alone, and changed like a film', async () => {
  const { bench, films, did, failed } = await studio()
  assert.match((await failed('open_project', { new: 'Talk', action: 'talk' })).how, /needs a figure/)
  assert.match((await failed('open_project', { action: 'talk', figure: 'mira' })).how, /give new/)
  assert.match((await failed('open_project', { new: 'Dance', action: 'dance', figure: 'mira' })).how, /must be one of/)
  const begun = await did('open_project', { new: 'Talk', action: 'talk', figure: 'mira' })
  assert.deepEqual(begun.project.action, { clip: 'talk', loop: true, frames: 102 })
  assert.deepEqual([begun.project.frame.width, begun.project.frame.height, begun.project.seconds], [768, 922, 3.4])
  assert.deepEqual([...films.values()].map(({ name, action }) => [name, action]), [['Talk', { clip: 'talk', loop: true }]])

  const edit = (steps: unknown[]) => ({ base_rev: begun.rev, label: 'x', steps })
  assert.match((await failed('edit_timeline', edit([{ do: 'film', set: { seconds: 5 } }]))).how, /whole breaths/)
  assert.match((await failed('edit_timeline', edit([{ do: 'film', set: { action: { clip: 'No Way' } } }]))).how, /lower-case/)
  const { film, ...told } = await did('edit_timeline', edit([{ do: 'film', set: { action: { clip: 'talk-long' }, seconds: 6.8, frame: { fps: 10 } } }, { do: 'add', segment: { row: 'her', part: 'light', kind: 'wind', start: 0, duration: 2 } }]))
  assert.deepEqual(film.action, { clip: 'talk-long', loop: true })
  for (const [tool, args] of [['draft_timeline', { base_rev: begun.rev }], ['add_media', { base_rev: begun.rev, as: 'words', text: 'x' }]] as const) assert.match((await failed(tool, args)).how, /is an action/, tool)
  assert.match(JSON.stringify(told), /the wind never comes round/)

  // A film is not made one.
  const song = await did('open_project', { new: 'Song' })
  await failed('edit_timeline', { base_rev: song.rev, label: 'x', steps: [{ do: 'film', set: { action: { clip: 'a', loop: true } } }] })
  assert.equal(bench.film!.action, undefined)
})

test('an AI does not take back that a loop does not go round, once its length is no loop’s', async () => {
  const { bench, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'Talk', action: 'talk', figure: 'mira' })
  await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'film', set: { action: { loop: false } } }] })
  bench.perform([{ do: 'film', set: { seconds: 5 } }], 'film', { by: HAND })
  assert.equal((await failed('undo')).code, 'changed_meanwhile')
  assert.deepEqual([bench.film!.action!.loop, bench.film!.seconds], [false, 5])
})

test('an action only looked at is not kept, and is once it is changed', async () => {
  const { bench, films, did } = await studio()
  const ready = await bench.ready((await bench.host.figures())[0], 'Mira')
  await bench.act('Idle', READY_ACTIONS[0], ready)
  await bench.act('Smile', READY_ACTIONS[1], ready)
  // An AI is told of it, and can go on with it.
  assert.equal((await did('open_project', { project: bench.film!.id })).project.source_name, 'Smile')
  assert.deepEqual([films.size, bench.state.films.length], [0, 0])
  assert.equal((await did('get_project')).project.only_looked_at, true)
  bench.perform([{ do: 'film', set: { action: { clip: 'smiling', loop: true } } }], 'film')
  assert.equal((await did('get_project')).project.only_looked_at, undefined)
  await bench.write()
  assert.deepEqual([...films.values()].map(({ name }) => name), ['Smile'])
  assert.deepEqual(bench.state.films.map(({ name, action }) => [name, action]), [['Smile', true]])
})

test('a figure that was deleted is put in no film but the one that has her', async () => {
  const { bench, did, failed } = await studio()
  await did('open_project', { new: '甲', figure: 'mira' })
  bench.gone = new Set(['mira'])
  const her = await bench.ready({ key: 'mira', name: 'Mira', versions: ['p1', 'p2'] }, 'Mira')
  await bench.act('挥手', READY_ACTIONS[0], her, { keep: true })
  assert.deepEqual([bench.film?.figure?.package, bench.packages], ['p2', ['p2']])
  assert.equal((await failed('open_project', { new: '乙', figure: 'mira', version: 'p1' })).code, 'not_found')
})

test('a whole row is taken out in one step, and what is beside one makes room when it is asked to', async () => {
  const { bench, did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'a' })
  const say = (start: number, duration: number, text: string) => ({ do: 'add', segment: { row: 'caption', kind: 'line', start, duration, text } })
  const all = () => bench.film!.segments.filter(({ row }) => row === 'caption').map(({ start, duration, text }) => [start, duration, text]).sort((a, b) => Number(a[0]) - Number(b[0]))
  const edit = async (steps: object[]) => { ({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps })) }
  await edit([say(0, 2, 'a'), say(2, 2, 'b')])
  await edit([{ ...say(1.5, 1.5, 'c'), make_room: true }])
  assert.deepEqual(all(), [[0, 1.5, 'a'], [1.5, 1.5, 'c'], [3, 1, 'b']])
  // Two that make room for each other in one batch, one after the other.
  await edit([{ ...say(0, 1, 'd'), make_room: true }, { ...say(0.5, 1, 'e'), make_room: true }])
  assert.deepEqual(all(), [[0, 0.5, 'd'], [0.5, 1, 'e'], [1.5, 1.5, 'c'], [3, 1, 'b']])
  assert.match((await failed('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'film', row: 'caption', set: {} }] })).how, /row goes with remove/)
  await edit([{ do: 'remove', row: 'caption' }, { do: 'add', segment: nod }])
  assert.deepEqual([all().length, bench.film!.segments.length], [0, 1])
  await did('undo')
  assert.equal(all().length, 4)
  // What is made by a split is another than what is put in after it.
  const { id } = bench.film!.segments.find(({ text }) => text === 'b')!
  await edit([{ do: 'split', id, at: 3.5 }, { ...say(4, 1, 'f'), make_room: true }])
  assert.deepEqual([all().length, new Set(bench.film!.segments.map(({ id }) => id)).size], [6, bench.film!.segments.length])
})

test('a voice in a film is no line of dialogue: it is changed and taken out as any other', async () => {
  const { bench, did } = await studio()
  await did('open_project', { new: 'a' })
  bench.state.store!.perform([{ do: 'media', id: 'm1', media: { name: 'v.wav', hash: 'v', kind: 'sound', seconds: 5 } as never }, { do: 'add', segment: { row: 'sound', kind: 'voice', media: 'm1', start: 0, duration: 5 } }], { by: { source: 'hand' } as never, label: 'x', now: 0 })
  let { rev } = await did('get_project')
  const voice = bench.film!.segments.find(({ kind }) => kind === 'voice')!
  const caption = { do: 'add', make_room: true, segment: { row: 'caption', kind: 'line', start: 0, duration: 1, text: 'a' } }
  ;({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'film', set: { seconds: 40 } }, { do: 'change', id: voice.id, set: { gain: 0.5 } }, caption] }))
  assert.deepEqual([bench.film!.seconds, bench.film!.segments.find(({ id }) => id === voice.id)!.gain], [40, 0.5])
  await did('edit_timeline', { base_rev: rev, label: 'x', steps: [caption, { do: 'remove', id: voice.id }, { do: 'remove', row: 'caption' }] })
  assert.deepEqual([bench.film!.seconds, bench.film!.segments.length], [40, 0])
})

test('words are read in parts, and their language and readings are changed alone', async () => {
  const { bench, did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'a' })
  assert.equal((await failed('add_media', { as: 'words', language: 'en', base_rev: rev })).code, 'bad_value')
  const text = Array.from({ length: 250 }, (_, index) => `line ${index}`).join('\n')
  const put = await did('add_media', { as: 'words', text, language: 'en', base_rev: rev })
  rev = put.rev
  assert.deepEqual([put.words.lines.length, put.words.words_go_on_from], [200, 200])
  const { words } = await did('get_project', { words_from: 200 })
  assert.deepEqual([words.lines.length, words.lines[0].source_text, words.words_go_on_from], [50, 'line 200', undefined])
  ;({ rev } = await did('add_media', { as: 'words', readings: { line: 'a', x: 'b' }, base_rev: rev }))
  ;({ rev } = await did('add_media', { as: 'words', readings: { x: '' }, language: 'ja', base_rev: rev }))
  assert.deepEqual([bench.film!.words!.text, bench.film!.words!.language, bench.film!.words!.readings], [text, 'ja', { line: 'a' }])
})

test('mended words keep how they are read and their language, and may come from a file', async () => {
  const { bench, did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'a' })
  ;({ rev } = await did('add_media', { as: 'words', text: '行く空', readings: { 行く: 'いく' }, base_rev: rev }))
  ;({ rev } = await did('add_media', { as: 'words', text: '行く空と', readings: { 空: 'そら' }, base_rev: rev }))
  assert.deepEqual(bench.film!.words, { text: '行く空と', language: bench.film!.words!.language, readings: { 行く: 'いく', 空: 'そら' } })
  ;({ rev } = await did('add_media', { as: 'words', language: 'zh', base_rev: rev }))
  const read = await did('add_media', { as: 'words', path: '/a/song.lrc', base_rev: rev })
  assert.deepEqual([bench.film!.words!.text, read.words.lines[0].at, read.words.lines[0].until], ['[00:01.00]空\n[00:03.00]', 1, 3])
  assert.equal((await did('get_project', { words_whole: true })).words.source_text, '[00:01.00]空\n[00:03.00]')
  assert.match((await failed('add_media', { as: 'words', path: '/a/key.pem', base_rev: read.rev })).how, /txt, lrc/)
  assert.match((await failed('add_media', { as: 'words', path: '/a/b.lrc', text: 'x', base_rev: read.rev })).how, /not both/)
  assert.match((await failed('add_media', { as: 'words', path: '\\\\far\\b.lrc', base_rev: read.rev })).how, /this computer/)
})

test('it does again what it undid, until it changes something else', async () => {
  const { bench, did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'a' })
  const add = async (start: number) => { ({ rev } = await did('edit_timeline', { base_rev: rev, label: `${start}`, steps: [{ do: 'add', segment: { ...nod, start } }] })) }
  const starts = () => bench.film!.segments.map(({ start }) => start).sort()
  await add(1)
  await add(4)
  assert.equal((await failed('undo', { again: true })).code, 'cannot_do')
  await did('undo')
  await did('undo')
  assert.deepEqual(starts(), [])
  assert.deepEqual([(await did('undo', { again: true })).done_again, (await did('undo', { again: true })).done_again, starts()], ['1', '4', [1, 4]])
  assert.equal((await failed('undo', { again: true })).code, 'cannot_do')
  assert.deepEqual([(await did('undo')).undone, starts()], ['4', [1]])
  ;({ rev } = await did('get_project'))
  await add(6)
  assert.equal((await failed('undo', { again: true })).code, 'cannot_do')
  // What the user did meanwhile stays.
  bench.perform([{ do: 'add', segment: { ...nod, row: 'her', part: 'head', start: 8 } }], 'add', { by: HAND })
  await did('undo')
  await did('undo', { again: true })
  assert.deepEqual(starts(), [1, 6, 8])
})

test('what is left out of a step is as usual', async () => {
  const { bench, did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'a' })
  const { amount: _, ...bare } = nod
  const { usual } = await did('get_figure', { figure: 'mira' })
  const shot = { do: 'add', segment: { row: 'camera', kind: 'close', start: 0, duration: 3, zoom: 2, x: 0.3 } }
  ;({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'add', segment: bare }, shot] }))
  const [one, other] = bench.film!.segments
  assert.deepEqual([one.amount, usual.nod.amount, usual.head.fadeIn > 0], [0.45, 0.45, true])
  // Another kind of shot is aimed anew.
  await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'change', id: other.id, set: { kind: 'waist' } }] })
  assert.deepEqual([bench.film!.segments[1].kind, bench.film!.segments[1].zoom, bench.film!.segments[1].x], ['waist', undefined, undefined])
  // Moves of hers may have a curve; a shot is told that it has none.
  const lean = { do: 'add', segment: { row: 'her', part: 'body', kind: 'lean-left', start: 1, duration: 2, curve: [0.3, 0, 0.6, 1.3] } }
  const { rev: now } = await did('edit_timeline', { base_rev: (await did('get_project')).rev, label: 'x', steps: [lean] })
  assert.deepEqual(bench.film!.segments[2].curve, [0.3, 0, 0.6, 1.3])
  assert.match((await failed('edit_timeline', { base_rev: now, label: 'x', steps: [{ do: 'change', id: other.id, set: { curve: [0.3, 0, 0.6, 1.3] } }] })).how, /curve is for the parts/)
})

test('an action keeps her shape at another width, and few enough frames for a sheet', async () => {
  const { bench, did } = await studio()
  let { rev } = await did('open_project', { new: 'Talk', action: 'talk', figure: 'mira' })
  const set = async (what: object, more = {}) => did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'film', set: what }], ...more })
  ;({ rev } = await set({ frame: { width: 500 } }))
  assert.deepEqual([bench.film!.frame.width, bench.film!.frame.height], [500, 600])
  assert.equal((await set({ action: { sheet: true } }, { dry_run: true })).film.frame.fps < 30, true)
  assert.equal(bench.film!.frame.fps, 30)
  const sheet = await set({ action: { sheet: true } })
  rev = sheet.rev
  assert.ok(bench.film!.frame.fps < 30 && sheet.film.drawn_at.width <= 500)
  assert.deepEqual((await did('get_project')).project.can_go_with, [])
  await set({ action: { sheet: false } })
  assert.equal(bench.film!.frame.fps, 30)
})

test('it is told how loud a sound is, and where something is said', async () => {
  const { bench, did } = await studio()
  await did('open_project', { new: 'a' })
  bench.perform([{ do: 'media', id: 'm1', media: { name: 'v.wav', hash: 'v', kind: 'sound', seconds: 4 } as never }, { do: 'add', segment: { row: 'sound', kind: 'voice', media: 'm1', start: 1, duration: 4 } }], 'x')
  const samples = new Float32Array(4000).fill(0.8, 2000)
  bench.sounds.set('m1', { sampleRate: 1000, length: 4000, numberOfChannels: 1, getChannelData: () => samples } as never)
  ;(bench as any).hearing.hear = async () => ({ mouth: [], lines: [], phrases: [{ start: 3, end: 5, loud: -12.34 }] })
  ;(bench as any).loadMedia = async () => {}
  const { sounds } = await did('get_project', { sounds: true, from: 2, to: 4 })
  assert.deepEqual([sounds[0].said, sounds[0].levels_from, sounds[0].levels.length, sounds[0].levels[0], sounds[0].levels.at(-1)], [[{ start: 3, end: 5, db: -12.3 }], 2, 20, 0, 1])
  assert.equal((await did('get_project')).sounds, undefined)
  const { id } = bench.film!.segments[0]
  const { rev } = await did('get_project')
  assert.match(JSON.stringify((await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'change', id, set: { duration: 6 } }] })).notes), /goes on 2 s after its sound is over/)
})

test('an undone change is not done again past one made since', async () => {
  const { did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'a' })
  const add = async (start: number) => { ({ rev } = await did('edit_timeline', { base_rev: rev, label: `${start}`, steps: [{ do: 'add', segment: { ...nod, start } }] })) }
  await add(1)
  ;({ rev } = await did('undo'))
  await add(4)
  await did('undo')
  assert.equal((await did('undo', { again: true })).done_again, '4')
  assert.equal((await failed('undo', { again: true })).code, 'cannot_do')
})

test('a sheet goes by the steps before it, and a refused one leaves nothing behind', async () => {
  const { bench, did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'Talk', action: 'talk', figure: 'mira' })
  const film = (set: object) => ({ do: 'film', set })
  await failed('edit_timeline', { base_rev: rev, label: 'x', steps: [film({ action: { sheet: true } }), { do: 'remove', id: 'none' }] })
  assert.equal((bench as any).wasFrames, null)
  ;({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [film({ frame: { width: 400 } }), film({ action: { sheet: true } })] }))
  const { frame, action } = bench.film!
  assert.deepEqual([frame.width, frame.height, action!.sheet, frame.fps < 30], [400, 480, true, true])
  await did('edit_timeline', { base_rev: rev, label: 'x', steps: [film({ action: { sheet: false } })] })
  assert.equal(bench.film!.frame.fps, 30)
})

test('words of a file go in the film they were asked for, and no other', async () => {
  const { bench, host, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  const read = host.wordsIn
  host.wordsIn = async path => {
    await bench.create('b')
    return read(path)
  }
  assert.equal((await failed('add_media', { base_rev: rev, as: 'words', path: '/a/x.lrc' })).code, 'busy')
  assert.deepEqual([bench.film!.name, bench.film!.words ?? null], ['b', null])
  assert.equal((await failed('add_media', { base_rev: (await did('get_project')).rev, as: 'words', path: '/a/x.csv' })).code, 'bad_value')
})

test('a project is told with the rev it had, whatever is done while it is listened to', async () => {
  const { bench, did } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  ;(bench as any).loadMedia = async () => { if (bench.film!.segments.length === 0) bench.perform([{ do: 'add', segment: nod as never }], 'add', { by: HAND }) }
  const told = await did('get_project', { sounds: true })
  assert.deepEqual([told.rev, told.segments.length, bench.film!.segments.length], [rev, 0, 1])
})

test('a character of LivLiv’s goes in a film, and is told of with its terms and what it cannot do', async () => {
  const { bench, host, did, failed } = await studio([['R', 'wave']])
  const [hash, about] = ['b'.repeat(64), { name: 'Liv', author: { name: 'Someone' }, license: { id: 'CC-BY-4.0' }, watermark: { kind: 'livliv' as const, center: false } }]
  const key = `livliv:${hash}`
  Object.assign(host, { characters: async () => [{ hash, about }] })
  await bench.listCharacters()
  // Read and drawn only where there is a page.
  Object.assign(bench, {
    characterCan: async () => ({ whole: false, faces: ['smile'], without: ['gesture', 'wind'] }), takeCharacter: async () => ({ hash, about }),
    readyCharacter: async () => ({ figure: { key, package: hash, name: 'Liv', kind: 'livliv' }, canvas: { width: 10, height: 10 }, stand: { x: 0.5, y: 1, size: 1 } }),
  })
  assert.ok((await did('get_project')).figures.some((figure: { key: string, livliv?: boolean }) => figure.key === key && figure.livliv))
  const can = await did('get_figure', { figure: key })
  assert.deepEqual([can.source_license, can.source_author, can.faces_drawn, 'light' in can.kinds, can.kinds.light.includes('wind'), can.kinds.light.includes('sunset'), can.gestures.R], [about.license, about.author, ['smile'], true, false, true, []])
  assert.equal((await did('manage_figure', { action: 'bring_in', path: '/a/b.livliv', label: 'x' })).key, key)
  assert.equal((await did('open_project', { new: 'Song', figure: key })).project.figure.key, key)
  assert.deepEqual([bench.film!.figure!.kind, bench.film!.version], ['livliv', 7])
  assert.equal((await failed('open_project', { new: 'Idle', figure: key, action: 'idle' })).code, 'cannot_do')
  for (const [tool, args] of [['open_figure', { figure: key }], ['manage_figure', { action: 'rename', figure: key, name: 'x', label: 'x' }], ['look_figure', { figure: key }]] as const) assert.match((await failed(tool, args)).how, /only be put in a film/)
  bench.put({ her: { package: hash, gestures: { L: [], R: [] }, acts: [], without: ['gesture', 'wind'], run: { size: { width: 10, height: 10 }, face: null, leans: {} }, make: async () => { throw new Error('no page') }, leave: () => {} } as never, loading: false })
  const { rev } = await did('get_project')
  // Light works on new LivLiv films, while wind and gestures are still refused.
  await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'add', segment: { row: 'her', part: 'light', kind: 'sunset', start: 0, duration: 2 } }] })
  const rev2 = (await did('get_project')).rev
  for (const segment of [{ row: 'her', part: 'light', kind: 'wind', start: 1, duration: 1 }, { row: 'her', part: 'gesture', kind: 'wave', side: 'R', start: 1, duration: 2 }]) assert.match((await failed('edit_timeline', { base_rev: rev2, label: 'x', steps: [{ do: 'add', segment }] })).how, /cannot do: gesture, wind/)
  // In a film made for another figure, what she cannot do stays, and is told of.
  bench.perform([{ do: 'add', segment: { row: 'her', part: 'light', kind: 'wind', start: 1, duration: 1 } as never }], 'add', { by: HAND })
  const { figure } = (await did('get_project')).project
  assert.equal(figure.does_not_do.length, 1)
  assert.match(figure.does_not_do_how, /^1 segments? .*cannot do: gesture, wind/)
  // On an older film without falls.light, AI gets a distinct message telling the user to enable it, and AI cannot toggle falls itself.
  bench.perform([{ do: 'film', set: { falls: null } }], 'film', { by: HAND })
  const revOld = (await did('get_project')).rev
  assert.match((await failed('edit_timeline', { base_rev: revOld, label: 'x', steps: [{ do: 'add', segment: { row: 'her', part: 'light', kind: 'warm', start: 2, duration: 2 } }] })).how, /enable it in film settings/)
  assert.match((await failed('edit_timeline', { base_rev: revOld, label: 'x', steps: [{ do: 'film', set: { falls: ['light'] } }] })).how, /no steps\[0\]\.set\.falls/)
  const oldFigure = (await did('get_project')).project.figure
  assert.equal(oldFigure.does_not_do.length, 2)
  assert.match(oldFigure.does_not_do_how, /enable it in film settings/)
})

test('the looks there are for a figure are told, and one it was not drawn for is refused', async () => {
  const { bench, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a', figure: 'mira' })
  const { kinds } = await did('get_figure')
  assert.ok(kinds.face.includes('smile') && kinds.face.includes('smug') && !kinds.face.includes('silly') && !kinds.face.includes('notes'))
  bench.put({ her: { package: bench.film!.figure!.package, gestures: { L: [], R: [] }, looks: ['smug'], without: [], run: { size: { width: 10, height: 10 }, face: null, leans: {}, roles: [] }, make: async () => { throw new Error('no page') }, leave: () => {} } as never, loading: false })
  const add = (kind: string) => ({ base_rev: rev, label: 'x', steps: [{ do: 'add', segment: { row: 'her', part: 'face', kind, start: 1, duration: 3 } }] })
  const { code, how } = await failed('edit_timeline', add('silly'))
  assert.equal(code, 'cannot_do')
  assert.match(how, /The face silly at 1 s was not drawn for this figure\. Drawn: smug\./)
  await did('edit_timeline', add('smug'))
  assert.equal(bench.film!.segments[0].kind, 'smug')
})

test('it is told what parts a figure has, and when nothing is seen of what is on one it has not', async () => {
  const { bench, did } = await studio([['R', 'wave']])
  const { rev } = await did('open_project', { new: 'a', figure: 'mira' })
  assert.ok((await did('get_figure')).roles.of.every((role: string) => typeof role === 'string'))
  bench.put({ her: { ...bench.state.her, package: bench.film!.figure!.package, gestures: { L: [], R: [] }, without: [], run: { ...bench.state.her?.run, size: { width: 10, height: 10 }, face: null, leans: {}, roles: ['front-hair', 'face'] }, make: async () => { throw new Error('no page') }, leave: () => {} } as never, loading: false })
  assert.deepEqual(['hair', 'front-hair', 'arms'].map(part => bench.has(part)), [true, true, false])
  bench.perform([{ do: 'scene', id: 'x1', scene: { name: 'e', code: 'export function draw() {}' } as never }], 'add', { by: HAND })
  const { rev: now } = await did('get_project')
  assert.notEqual(now, rev)
  const add = (mask: string) => ({ do: 'add', segment: { row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 2, mask } })
  const { notes } = await did('edit_timeline', { base_rev: now, label: 'x', steps: [add('hair'), add('arms')] })
  assert.equal(notes.filter((note: string) => /^Nothing is seen of s\d+ \(mask arms\): /.test(note)).length, 1)
})

test('it is told of the places the user marked, and says when one is done', async () => {
  const { bench, did, failed } = await studio()
  let { rev } = await did('open_project', { new: 'a' })
  assert.equal((await did('get_project')).remarks, undefined)
  ;({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'add', segment: { ...nod, start: 1 } }] }))
  const about = ofFilm(bench.film!.id)
  const area = { x: 0.5, y: 0.25, w: 0.1, h: 0.5 }
  addRemark(about, { words: 'less', area, at: 1.1 })
  addRemark(about, { words: 'larger', area, at: 9 })
  const { width, height } = bench.film!.frame
  const { remarks } = await did('get_project')
  assert.deepEqual(remarks[0], { id: 1, words: 'less', x: width / 2, y: height / 4, width: width / 10, height: height / 2, at: 1.1, on_then: [bench.film!.segments[0].id] })
  assert.deepEqual(remarks[1].on_then, [])
  const { id: of } = bench.film!
  assert.deepEqual((await did('finish_remark', { of, remark: 1, said: ' Nods less. ' })).left, [2])
  assert.deepEqual((await did('get_project')).remarks.map(({ id }: { id: number }) => id), [2])
  // The user is not content with it.
  changeRemark(about, 1, { done: undefined })
  assert.equal((await did('get_project')).remarks[0].asked_again.said, 'Nods less.')
  assert.equal((await failed('finish_remark', { of, remark: 7, said: 'x' })).code, 'not_found')
  assert.equal((await failed('finish_remark', { of: 'none', remark: 1, said: 'x' })).code, 'not_found')
  // Changed by the user since it was read: what was done is not what is asked now. Read again, it can be done.
  changeRemark(about, 2, { words: 'smaller' })
  assert.equal((await failed('finish_remark', { of, remark: 2, said: 'x' })).code, 'changed_meanwhile')
  assert.equal(openRemarks(about).length, 2)
  assert.equal((await failed('look', { remark: 7 })).code, 'not_found')
  assert.equal((await failed('look', { remark: 1, at: [2] })).code, 'bad_value')
  // Another film is opened, with one of its own of that number: the one that was done is marked.
  await did('open_project', { new: 'b' })
  const other = ofFilm(bench.film!.id)
  addRemark(other, { words: 'another', area, at: 0 })
  assert.deepEqual((await did('finish_remark', { of, remark: 2, said: 'x' })).left, [1])
  assert.equal(openRemarks(other).length, 1)
})

test('one of Catchlight’s is told of as one, and that its file does not say on what terms it is', async () => {
  const { bench, host, did, failed } = await studio([['R', 'wave']])
  const character = { hash: 'c'.repeat(64), kind: 'catchlight' as const, about: { name: 'Lan', author: null, license: null, watermark: { kind: 'none' as const, center: true } } }
  const key = `catchlight:${character.hash}`
  Object.assign(host, { characters: async () => [character] })
  await bench.listCharacters()
  Object.assign(bench, {
    characterCan: async () => ({ whole: true, faces: [], without: ['gaze', 'gesture', 'light'] }), takeCharacter: async () => character,
    readyCharacter: async () => ({ figure: { key, package: character.hash, name: 'Lan', kind: 'catchlight' }, canvas: { width: 10, height: 10 }, stand: { x: 0.5, y: 1, size: 1 } }),
  })
  assert.ok((await did('get_project')).figures.some((figure: { key: string, catchlight?: boolean }) => figure.key === key && figure.catchlight))
  const can = await did('manage_figure', { action: 'bring_in', path: '/a/Lan.CLM', label: 'x' })
  assert.deepEqual([can.key, can.catchlight, can.source_license, can.full_body, 'gaze' in can.kinds, 'head' in can.kinds, 'faces_drawn' in can], [key, true, null, true, false, true, false])
  assert.match(can.how, /does not say who made it/)
  assert.equal((await did('open_project', { new: 'Song', figure: key })).project.figure.key, key)
  assert.deepEqual([bench.film!.figure!.kind, bench.film!.version], ['catchlight', 10])
  assert.equal((await failed('open_project', { new: 'Idle', figure: key, action: 'idle' })).code, 'cannot_do')
  assert.match((await failed('open_figure', { figure: key })).how, /only be put in a film/)
  // One with no mouth that moves, and no body: none of that is drafted for her, or taken; and it is told of.
  bench.put({ her: { package: character.hash, gestures: { L: [], R: [] }, without: ['mouth', 'body', 'gesture', 'light'], run: { size: { width: 10, height: 10 }, canvas: { width: 10, height: 10 }, face: null, leans: {} }, make: async () => { throw new Error('no page') }, leave: () => {} } as never, loading: false })
  await did('add_media', { as: 'words', text: '[00:00.50]きみのそばで揺れていたい\n[00:05.00]まばたきひとつで世界は変わる\n[00:09.00]となりでいま生きている', base_rev: (await did('get_project')).rev })
  const drafted = await did('draft_timeline', { base_rev: (await did('get_project')).rev })
  assert.match(drafted.mouth_not_seen, /no mouth/)
  assert.match((await did('get_project')).project.figure.mouth_not_seen, /no mouth/)
  const parts = bench.film!.segments.flatMap(({ part }) => part ?? [])
  assert.ok(parts.includes('head') && !parts.includes('body'), parts.join())
  assert.match((await failed('edit_timeline', { base_rev: (await did('get_project')).rev, label: 'x', steps: [{ do: 'add', segment: { row: 'mouth', kind: 'a', start: 0, duration: 0.2 } }] })).how, /cannot do: mouth/)
  // Beside another, that is said of her alone.
  const beside = await did('open_project', { figure: 'mira', beside: true, base_rev: (await did('get_project')).rev })
  const hers = await did('edit_timeline', { base_rev: beside.rev, label: 'x', steps: [{ do: 'add', segment: { row: 'mouth', kind: 'a', start: 0, duration: 0.2, who: 'c2' } }] })
  assert.match((await failed('edit_timeline', { base_rev: hers.rev, label: 'x', steps: [{ do: 'change', id: hers.changed[0].id, set: { who: 'c1' } }] })).how, /cannot do: mouth/)
})

test('an AI has several figures in a film, each with what they do and when they are seen', async () => {
  const { did, failed, bench } = await studio()
  const begun = await did('open_project', { new: 'Two', figure: 'mira' })
  assert.equal(begun.cast, undefined)
  assert.match(String((await failed('open_project', { figure: 'mira', beside: true })).how), /base_rev/)
  const both = await did('open_project', { figure: 'mira', beside: true, base_rev: begun.rev })
  assert.deepEqual(both.cast.map(({ id, stand, seen }: any) => [id, stand.x, seen]), [['c1', 0.3, 'all along'], ['c2', 0.7, 'all along']])
  const edited = await did('edit_timeline', { base_rev: both.rev, label: 'x', steps: [
    { do: 'add', segment: { ...nod, who: 'c2' } }, { do: 'add', segment: { ...nod, who: 'c1' } },
    { do: 'add', segment: { row: 'show', kind: 'on', start: 2, duration: 4, fadeIn: 0.5, who: 'c2' } },
    { do: 'cast', who: 'c2', set: { stand: { size: 0.8 } } }, { do: 'cast', who: 'c2', set: { stand: { y: 1.1 }, step: 'back' } },
  ] })
  assert.deepEqual(edited.changed.map(({ who }: any) => who), ['c2', undefined, 'c2'])
  assert.deepEqual([edited.film.cast[1].seen, edited.film.cast[1].stand, edited.film.drawn_from_back_to_front], [[{ from: 2, to: 6, enter: 'fade' }], { ...both.cast[1].stand, size: 0.8, y: 1.1 }, ['c2', 'c1']])
  // Given to the other, and taken from one alone.
  const id = edited.changed[0].id
  const given = await did('edit_timeline', { base_rev: edited.rev, label: 'x', steps: [{ do: 'change', id, set: { who: 'c1', start: 5 } }, { do: 'remove', row: 'show', who: 'c2' }] })
  assert.deepEqual([bench.film!.segments.map(({ row, who }) => [row, who]), given.removed.length], [[['her', undefined], ['her', undefined]], 1])
  assert.match(String((await failed('edit_timeline', { base_rev: given.rev, label: 'x', steps: [{ do: 'add', segment: { ...nod, who: 'c7' } }] })).how), /c1, c2/)
  assert.match(String((await failed('draft_timeline', { base_rev: given.rev, who: 'c7' })).how), /c1, c2/)
  assert.match(String((await failed('add_media', { base_rev: given.rev, as: 'words', text: 'あ', who: 'c2' })).how), /no voice of their own/)
  const gone = await did('edit_timeline', { base_rev: given.rev, label: 'x', steps: [{ do: 'leave', who: 'c1' }] })
  assert.deepEqual([bench.film!.others, bench.film!.figure!.name, bench.film!.segments.length, gone.film.cast], [undefined, 'Mira', 0, undefined])
})

test('an AI has one of them stand elsewhere for one time they are seen', async () => {
  const { did, bench } = await studio()
  const begun = await did('open_project', { new: 'Two', figure: 'mira' })
  const both = await did('open_project', { figure: 'mira', beside: true, base_rev: begun.rev })
  const { stand } = both.cast[1]
  const put = await did('edit_timeline', { base_rev: both.rev, label: 'x', steps: [
    { do: 'add', segment: { row: 'show', kind: 'on', start: 0, duration: 2, who: 'c2' } },
    { do: 'add', segment: { row: 'show', kind: 'on', start: 4, duration: 2, who: 'c2', stand: { x: 0.1 } } },
    { do: 'change', id: 'show-c1', set: { stand: { size: 0.5 } } },
  ] })
  assert.deepEqual(put.film.cast.map(({ seen }: any) => seen), [[{ from: 0, to: both.project?.seconds ?? bench.film!.seconds, stand: { ...both.cast[0].stand, size: 0.5 } }], [{ from: 0, to: 2 }, { from: 4, to: 6, stand: { ...stand, x: 0.1 } }]])
  // With another figure they stand as much higher and larger as that one does, and where they were across.
  const otto = await did('open_project', { figure: 'otto', base_rev: put.rev })
  const [film, own] = [otto.cast[0].stand, otto.cast[0].seen[0].stand]
  assert.deepEqual([own.x, own.size], [film.x, Math.round(0.5 * film.size / both.cast[0].stand.size * 1000) / 1000])
  const visit = put.changed[1].id
  const back = await did('edit_timeline', { base_rev: otto.rev, label: 'x', steps: [{ do: 'change', id: visit, set: { stand: { y: 1.3 } } }] })
  assert.deepEqual(back.film?.cast?.[1].seen[1].stand ?? bench.film!.segments.find(({ id }) => id === visit)!.stand, { ...stand, x: 0.1, y: 1.3 })
  // One step after another goes by what the last one left.
  const twice = await did('edit_timeline', { base_rev: back.rev, label: 'x', steps: [{ do: 'change', id: visit, set: { stand: { x: 0.2 } } }, { do: 'change', id: visit, set: { stand: { size: 0.5 } } }, { do: 'add', segment: { row: 'show', kind: 'on', start: 7, duration: 1, who: 'c2', stand: {} } }] })
  assert.deepEqual(bench.film!.segments.find(({ id }) => id === visit)!.stand, { x: 0.2, y: 1.3, size: 0.5 })
  assert.equal(bench.film!.segments.at(-1)!.stand, undefined)
  await did('edit_timeline', { base_rev: twice.rev, label: 'x', steps: [{ do: 'change', id: visit, set: { stand: {} } }] })
  assert.equal(bench.film!.segments.find(({ id }) => id === visit)!.stand, undefined)
})

test('an AI says in one word how one comes on screen and goes off it', async () => {
  const { did, failed, bench } = await studio()
  const begun = await did('open_project', { new: 'One', figure: 'mira' })
  const first = () => { const { enter, leave, fadeIn, fadeOut } = bench.film!.segments.find(({ row }) => row === 'show')!; return [enter, leave, fadeIn, fadeOut] }
  const set = (base_rev: string, set: object) => did('edit_timeline', { base_rev, label: 'x', steps: [{ do: 'change', id: 'show-c1', set }] })
  const put = await set(begun.rev, { enter: 'left', leave: 'pop', fadeOut: 0.8 })
  assert.deepEqual(first(), ['left', 'pop', 0.7, 0.8])
  // Another way takes as long as is usual for it; faded, or at once, it is no way at all.
  const other = await set(put.rev, { enter: 'pop', leave: 'fade' })
  assert.deepEqual(first(), ['pop', undefined, 0.45, 0.4])
  const none = await set(other.rev, { enter: 'cut', leave: 'cut' })
  assert.deepEqual(first(), [undefined, undefined, undefined, undefined])
  await did('edit_timeline', { base_rev: none.rev, label: 'x', steps: [{ do: 'add', segment: { row: 'show', kind: 'on', start: 5, duration: 2, enter: 'right', fadeIn: 1 } }] })
  assert.deepEqual([bench.film!.segments.at(-1)!.enter, bench.film!.segments.at(-1)!.fadeIn], ['right', 1])
  assert.match(String((await failed('edit_timeline', { base_rev: (await did('get_project')).rev, label: 'x', steps: [{ do: 'add', segment: { ...nod, enter: 'cut', fadeIn: 0.5 } }] })).how), /enter/)
})

test('what an AI does for the first is hers, whomever the user works on', async () => {
  const { did, bench } = await studio()
  const begun = await did('open_project', { new: 'Two', figure: 'mira' })
  const both = await did('open_project', { figure: 'mira', beside: true, base_rev: begun.rev })
  assert.equal(bench.who, 'c2')
  const swapped = await did('open_project', { figure: 'otto', base_rev: both.rev })
  assert.deepEqual(swapped.cast.map(({ source_name: name }: any) => name), ['Otto', 'Mira'])
  // One step after another: what is set then is of whom it is then.
  const left = await did('edit_timeline', { base_rev: swapped.rev, label: 'x', steps: [{ do: 'leave', who: 'c1' }, { do: 'film', set: { stand: { size: 0.8 } } }] })
  assert.deepEqual([bench.film!.figure!.name, left.film.stand], ['Mira', { ...both.cast[1].stand, size: 0.8 }])
})

/** A face that is seen for all of `seconds`, straight on and still. */
const still = (seconds: number) => ({ seconds, seen: Array.from({ length: Math.round(seconds * 30) }, (_, index) => ({ at: index / 30, face: { matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], scores: Object.fromEntries(SCORES.map(name => [name, name === 'mouthSmileLeft' && index > 60 ? 0.7 : 0])) as never } })) })

test('what a face does in a video is put in, made more or less, cut, and the later one counts', async () => {
  const { bench, did, failed } = await studio()
  let rev = (await did('open_project', { new: 'x', figure: 'mira' })).rev
  bench.face = async () => still(20)
  let put = await did('add_media', { as: 'performance', path: '/v/me.mov', at: 2, base_rev: rev })
  // Nothing is heard in it yet: it is as long as it takes.
  assert.equal(put.film_seconds, 22)
  assert.deepEqual([put.segment.part, put.segment.start, put.segment.duration, put.segment.by], ['performance', 2, 20, 'agent'])
  const told = await did('get_project')
  assert.deepEqual(told.recordings, [{ id: 'r1', source_name: 'me.mov', seconds: 20 }])
  assert.equal(JSON.stringify(told).includes('curves'), false)
  const id = put.segment.id
  rev = put.rev
  ;({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'change', id, set: { amount: 1.5, mouth: 'own' } }] }))
  assert.deepEqual([bench.film!.segments[0].amount, bench.film!.segments[0].mouth], [1.5, 'own'])
  ;({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'change', id, set: { mouth: 'voice' } }] }))
  assert.equal('mouth' in bench.film!.segments[0], false)
  // More than all the way is for a performance alone, and no longer than it was.
  for (const step of [{ do: 'add', segment: { ...nod, amount: 1.5 } }, { do: 'change', id, set: { duration: 25 } }, { do: 'add', segment: { row: 'her', part: 'performance', kind: 'recorded', recording: 'r9', start: 0, duration: 1 } }]) assert.equal((await failed('edit_timeline', { base_rev: rev, label: 'x', steps: [step] })).code, 'bad_value')
  bench.face = async () => still(4)
  put = await did('add_media', { as: 'performance', path: '/v/again.mov', at: 6, base_rev: rev })
  assert.deepEqual(bench.film!.segments.filter(({ part }) => part === 'performance').map(({ recording, start, duration, into = 0 }) => [recording, start, duration, into]).sort((a, b) => Number(a[1]) - Number(b[1])), [['r1', 2, 4, 0], ['r2', 6, 4, 0], ['r1', 10, 12, 8]])
  assert.equal(put.film_seconds, 22)
  await did('undo')
  assert.equal(bench.film!.segments.length, 1)
})

test('one of the user’s own actions brings along what was recorded for it, under a name of its own', async () => {
  const { bench, did } = await studio()
  const { rev } = await did('open_project', { new: 'wave', action: 'blank', figure: 'mira' })
  bench.face = async () => still(2)
  await did('add_media', { as: 'performance', path: '/v/action.mov', at: 0, base_rev: rev })
  bench.perform([{ do: 'change', id: bench.film!.segments[0].id, set: { mouth: 'own' } }], 'x', { by: HAND })
  const action = bench.film!.id
  await did('open_project', { new: 'x', figure: 'mira' })
  bench.face = async () => still(20)
  await did('add_media', { as: 'performance', path: '/v/film.mov', at: 0, base_rev: (await did('get_project')).rev })
  bench.seek(5)
  const ids = await bench.putAction(action)
  const { segments, recordings } = bench.film!
  assert.deepEqual(Object.entries(recordings!).map(([id, { name }]) => [id, name]), [['r1', 'film.mov'], ['r2', 'action.mov']])
  assert.deepEqual(segments.filter(({ id }) => ids.includes(id)).map(({ recording }) => recording), ['r2'])
  const lane = segments.filter(({ part }) => part === 'performance').sort((a, b) => a.start - b.start)
  for (const [index, each] of lane.slice(1).entries()) assert.ok(each.start >= lane[index].start + lane[index].duration - 0.001)
  // Where what is heard says how long the film is, it cuts what is there; the rest of that is not chosen with it, and the voice keeps the mouth.
  bench.state.store!.undo()
  const media = { hash: 'a'.repeat(64), ext: 'wav', name: 'a.wav', kind: 'sound' as const, bytes: 9, seconds: 20 }
  bench.perform([{ do: 'media', id: 'a', media }, { do: 'add', segment: { row: 'sound', kind: 'voice', media: 'a', start: 0, duration: 20, amount: 1 } }, { do: 'add', segment: { row: 'mouth', kind: 'a', start: 6, duration: 0.4 } }], 'x', { by: HAND })
  bench.seek(5)
  const chosen = await bench.putAction(action)
  assert.equal(chosen.length, 1)
  const [mine] = bench.film!.segments.filter(({ id }) => chosen.includes(id))
  assert.deepEqual([mine.recording, mine.start, mine.duration, mine.mouth], ['r2', 5, 2, undefined])
  assert.deepEqual(bench.film!.segments.filter(({ recording }) => recording === 'r1').map(({ start, duration }) => [start, duration]), [[0, 5], [7, 13]])
})

test('where a performance begins: as asked, in the line that is looked at, and never with next to nothing of it', async () => {
  const { bench, did, failed } = await studio()
  let rev = (await did('open_project', { new: 'x', figure: 'mira' })).rev
  bench.face = async () => still(20)
  // After the end of a silent film too: it is made as long as that takes.
  let put = await did('add_media', { as: 'performance', path: '/v/me.mov', at: 40, base_rev: rev })
  assert.deepEqual([put.segment.start, put.segment.duration, put.film_seconds, put.video_seconds], [40, 20, 60, 20])
  // One in the middle of another leaves both its sides, and what is added with it is another still.
  ;({ rev } = await did('edit_timeline', { base_rev: put.rev, label: 'x', steps: [
    { do: 'add', make_room: true, segment: { row: 'her', part: 'performance', kind: 'recorded', recording: 'r1', start: 45, duration: 3 } }, { do: 'add', segment: nod },
  ] }))
  assert.equal(bench.film!.segments.length, 4)
  assert.equal(new Set(bench.film!.segments.map(({ id }) => id)).size, 4)
  // Nor is one named as one that was just taken out.
  const gone = bench.film!.segments.find(({ part }) => part === 'head')!.id
  await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'remove', id: gone }, { do: 'add', make_room: true, segment: { row: 'her', part: 'performance', kind: 'recorded', recording: 'r1', start: 50, duration: 3 } }] })

  ;({ rev } = await did('open_project', { new: 'talks', action: 'lines', figure: 'mira' }))
  const media = { hash: 'a'.repeat(64), ext: 'wav', name: 'a.wav', kind: 'sound' as const, bytes: 9, seconds: 3 }
  bench.perform([{ do: 'media', id: 'a', media }, { do: 'media', id: 'b', media: { ...media, hash: 'b'.repeat(64) } }], 'x', { by: HAND })
  bench.perform(withLines(bench.film!, ['a', 'b'].map(id => ({ media: id, seconds: 3, name: id }))).steps, 'x', { by: HAND })
  const [first, second] = linesIn(bench.film!)
  const began = async (time: number) => {
    bench.seek(time)
    const { segment, seconds } = await bench.addPerformance('/v/me.mov')
    const { start } = bench.film!.segments.find(({ id }) => id === segment)!
    bench.state.store!.undo()
    return [start, seconds]
  }
  assert.deepEqual(await began(1), [1, 2])
  assert.deepEqual(await began(first.start + 3.1), [first.start, 3])
  assert.deepEqual(await began(second.start + 2.9), [second.start, 3])
  assert.deepEqual(await began(bench.film!.seconds), [second.start, 3])
  // What is heard says how long a film is.
  ;({ rev } = await did('open_project', { new: 'song', figure: 'mira' }))
  bench.perform([{ do: 'media', id: 'a', media }, { do: 'film', set: { seconds: 3 } }, { do: 'add', segment: { row: 'sound', kind: 'voice', media: 'a', start: 0, duration: 3, amount: 1 } }], 'x', { by: HAND })
  // Known before it is read.
  bench.face = async () => assert.fail()
  assert.match((await failed('add_media', { as: 'performance', path: '/v/me.mov', at: 2.7, base_rev: (await did('get_project')).rev })).how, /Less than half a second/)
})

test('reading a face is told of as it goes, one at a time, and can be stopped', async () => {
  const { bench, agent, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'x', figure: 'mira' })
  bench.face = (_size, _read, { signal, onShare }) => {
    onShare(0.25)
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('cut'))))
  }
  const going = agent.answer({ client: 'claude-code', from: 11, tool: 'add_media', args: { as: 'performance', path: '/v/me.mov', base_rev: rev } })
  while (!bench.state.reading?.share) await new Promise(resolve => setTimeout(resolve))
  const job = (await did('get_project')).jobs[0]
  assert.deepEqual([job.tool, job.done], ['add_media', 0.25])
  assert.equal((await failed('add_media', { as: 'performance', path: '/v/b.mov', base_rev: rev })).code, 'busy')
  assert.equal((await failed('job', { job: job.job, action: 'cancel' })).code, 'stopped')
  // Why it ended is told again to one that asks again, and to nobody else.
  assert.equal((await failed('job', { job: job.job })).code, 'stopped')
  assert.deepEqual(await agent.answer({ client: 'claude-code', from: 99, tool: 'job', args: { job: job.job } }).then(answer => !answer.ok && answer.code), 'not_found')
  assert.equal((await going).ok, false)
  assert.equal(bench.state.reading, null)
  assert.equal(bench.film!.segments.length, 0)
  bench.face = async () => ({ seconds: 5, seen: [] })
  assert.match((await failed('add_media', { as: 'performance', path: '/v/me.mov', base_rev: rev })).how, /No face/)
  assert.equal(bench.state.reading, null)
})

test('a performance is of one figure, and what the others do stays', async () => {
  const { bench, did } = await studio()
  const begun = await did('open_project', { new: 'Two', figure: 'mira' })
  const both = await did('open_project', { figure: 'mira', beside: true, base_rev: begun.rev })
  bench.face = async () => still(20)
  const first = await did('add_media', { as: 'performance', path: '/v/a.mov', at: 0, base_rev: both.rev })
  // The user works on the second: read off for the first it was hers all the same.
  assert.deepEqual([bench.who, bench.film!.segments.map(({ who }) => who)], ['c2', [undefined]])
  const second = await did('add_media', { as: 'performance', path: '/v/b.mov', at: 0, who: 'c2', base_rev: first.rev })
  assert.deepEqual([second.segment.who, bench.film!.segments.map(({ who, start, duration }) => [who, start, duration])], ['c2', [[undefined, 0, 20], ['c2', 0, 20]]])
  // By hand it is of whom the user works on; what is cut in two by it is named as none of the others is.
  bench.face = async () => still(4)
  bench.seek(8)
  await bench.addPerformance('/v/c.mov')
  const of = (who?: string) => bench.film!.segments.filter(segment => segment.who === who).map(({ start, duration }) => [start, duration]).sort((a, b) => a[0] - b[0])
  assert.deepEqual([of(), of('c2')], [[[0, 20]], [[0, 8], [8, 4], [12, 8]]])
  assert.equal(new Set(bench.film!.segments.map(({ id }) => id)).size, 4)
  const { id } = bench.view!.segments.find(({ duration }) => duration === 4)!
  bench.perform(shifted(bench.view!, new Set([id]), -5), 'move')
  assert.deepEqual([of().length, new Set(bench.film!.segments.map(({ id }) => id)).size], [1, bench.film!.segments.length])
  // One who is taken out while it is read gets none, nor does who has their name then.
  bench.face = async () => {
    bench.perform([{ do: 'leave' }], 'leave', { said: true })
    return still(4)
  }
  const { segments } = bench.film!
  await assert.rejects(bench.addPerformance('/v/d.mov', { who: undefined }), /figure-left/)
  assert.ok(bench.film!.segments.length < segments.length && bench.film!.segments.every(({ who }) => who === undefined))
})

test('a place read of a frame is made a place of the picture, alone or as a moment of a list', async () => {
  const { bench, did, failed } = await studio()
  await did('open_project', { new: 'places' })
  const code = "export const params = { a: { type: 'point', value: { x: 0, y: 0 } } }; export const draw = () => {}"
  bench.perform([{ do: 'scene', id: 'x1', scene: { name: 's', code } }, { do: 'add', segment: { id: 's9', row: 'front', kind: 'code', scene: 'x1', start: 0, duration: 4 } }], 'scene')
  const ground = groundAt(bench.film!, { row: 'front' }, 1, null)
  const { width, height } = bench.film!.frame
  const want = placeFor({ x: 0.6 * width, y: 0.3 * height }, ground)!
  const { rev } = await did('get_project')
  const set = (a: unknown, base_rev: unknown) => ({ base_rev, label: 'x', steps: [{ do: 'change', id: 's9', set: { values: { a } } }] })
  const next = await did('edit_timeline', set({ x: 0.6, y: 0.3, seen_at: 1 }, rev))
  assert.deepEqual(bench.film!.segments.find(({ id }) => id === 's9')!.values, { a: want })
  await did('edit_timeline', set([{ at: 0, value: { x: 0.6, y: 0.3, seen_at: 1 } }, { at: 2, value: { x: 0.5, y: 0.5 } }], next.rev))
  assert.deepEqual(bench.film!.segments.find(({ id }) => id === 's9')!.values, { a: [{ at: 0, value: want }, { at: 2, value: { x: 0.5, y: 0.5 } }] })
  for (const wrong of [{ x: 0.6, y: 0.3, seen_at: 99 }, { x: 0.6, y: 0.3, seen_at: 1, with: 'c1' }, { x: 'a', y: 0.3, seen_at: 1 }, { x: 640, y: 300, seen_at: 1 }, { x: 62, y: 30, seen_at: 1 }]) assert.match(String((await failed('edit_timeline', set(wrong, (await did('get_project')).rev))).how), /seen_at/)
})

test('a picture is laid before everyone and moved as it goes on; what is left out is as usual, and nothing of it fills the frame again', async () => {
  const { bench, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  bench.perform([{ do: 'media', id: 'm1', media: { hash: 'a'.repeat(64), ext: 'png', name: 'a', kind: 'picture', bytes: 1, width: 1600, height: 900 } }], 'x', { by: HAND })
  const step = async (steps: object[], read: string) => (await did('edit_timeline', { base_rev: read, label: 'x', steps })).rev as string
  const picture = { row: 'front', kind: 'picture', media: 'm1', start: 0, duration: 4 }
  let now = await step([{ do: 'add', segment: { ...picture, place: { x: 0.2 }, keys: { x: [{ at: 0, value: 0.2 }, { at: 2, value: 0.8, ease: 'crisp' }] } } }], (await did('get_project')).rev ?? rev)
  const one = () => bench.film!.segments[0]
  assert.deepEqual(one().place, { x: 0.2, y: 0.5, size: 0.6 })
  assert.deepEqual(one().keys, { x: [{ at: 0, value: 0.2 }, { at: 2, value: 0.8, ease: 'crisp' }] })
  now = await step([{ do: 'change', id: one().id, set: { place: { size: 0.3 }, keys: { x: [], opacity: [{ at: 1, value: 0 }] } } }], now)
  assert.deepEqual([one().place, one().keys], [{ x: 0.2, y: 0.5, size: 0.3 }, { opacity: [{ at: 1, value: 0 }] }])
  assert.match((await failed('edit_timeline', { base_rev: now, label: 'x', steps: [{ do: 'change', id: one().id, set: { keys: { gain: [{ at: 0, value: 1 }] } } }] })).how, /what changes here is/)
  await step([{ do: 'change', id: one().id, set: { place: {} } }], now)
  assert.equal(one().place, undefined)
})

test('a text goes in where nothing is said of its place, and its look is changed bit by bit', async () => {
  const { bench, did, failed } = await studio()
  await did('open_project', { new: 'a' })
  const edit = async (...steps: object[]) => ({ base_rev: (await did('get_project')).rev, label: 'x', steps })
  await did('edit_timeline', await edit({ do: 'add', segment: { row: 'front', kind: 'text', start: 0, duration: 2, text: 'title', look: { back: '#000000' } } }))
  const one = () => bench.film!.segments[0]
  assert.deepEqual(one().place, { x: 0.5, y: 0.5, size: 0.12 })
  await did('edit_timeline', await edit({ do: 'change', id: one().id, set: { look: { colour: '#ff0000' } } }, { do: 'change', id: one().id, set: { look: { back: '', vertical: true }, place: { y: 0.2 } } }))
  assert.deepEqual([one().look, one().place!.y], [{ colour: '#ff0000', vertical: true, back: '' }, 0.2])
  assert.match((await failed('edit_timeline', await edit({ do: 'change', id: one().id, set: { place: {} } }))).how, /needs a place/)
  await did('edit_timeline', await edit({ do: 'change', id: one().id, set: { look: {} } }))
  assert.equal(one().look, undefined)
  // Of all captions what is taken away is as usual, so that they can still be drawn; one alone may have nothing under it.
  await did('edit_timeline', await edit({ do: 'film', set: { captions: { colour: '#ff0000', back: '#000000' } } }))
  await did('edit_timeline', await edit({ do: 'film', set: { captions: { colour: '', font: '' } } }, { do: 'add', segment: { row: 'caption', kind: 'line', start: 0, duration: 2, text: 'a', look: { back: '' } } }))
  assert.deepEqual([bench.film!.captions!.colour, bench.film!.captions!.font, bench.film!.captions!.back], ['#ffffff', 'sans', '#000000'])
  assert.equal(bench.film!.segments.find(({ row }) => row === 'caption')!.look!.back, '')
})

test('one who walks is mirrored, made smaller and put lower, but not put across', async () => {
  const { bench, did, failed } = await studio()
  await did('open_project', { new: 'a' })
  bench.perform([{ do: 'film', set: { figure: { key: 'mira', package: 'p2', name: 'Mira' } } }, { do: 'add', segment: { id: 'v', row: 'show', kind: 'on', start: 0, duration: 5, keys: { x: [{ at: 0, value: 0.2 }, { at: 5, value: 0.8 }] } } }], 'x', { by: HAND })
  const change = async (set: object) => ({ base_rev: (await did('get_project')).rev, label: 'x', steps: [{ do: 'change', id: 'v', set }] })
  await did('edit_timeline', await change({ stand: { flip: true, size: 0.7, y: 1.1 } }))
  const { flip, size, y } = bench.film!.segments[0].stand!
  assert.deepEqual([flip, size, y], [true, 0.7, 1.1])
  assert.match((await failed('edit_timeline', await change({ stand: { x: 0.4 } }))).how, /x of v is set at moments/)
})

test('one value for what is set at moments is not taken, for it would change nothing', async () => {
  const { bench, did, failed } = await studio()
  await did('open_project', { new: 'a' })
  bench.perform([{ do: 'media', id: 'm1', media: { hash: 'a'.repeat(64), ext: 'png', name: 'a', kind: 'picture', bytes: 1, width: 1600, height: 900 } }, { do: 'add', segment: { id: 'p1', row: 'front', kind: 'picture', media: 'm1', start: 0, duration: 4, place: { x: 0.2, y: 0.5, size: 0.3 }, keys: { x: [{ at: 1, value: 0 }] } } }], 'x', { by: HAND })
  const change = async (set: object) => ({ base_rev: (await did('get_project')).rev, label: 'x', steps: [{ do: 'change', id: 'p1', set }] })
  assert.match((await failed('edit_timeline', await change({ place: { x: 0.9 } }))).how, /x of p1 is set at moments/)
  await did('edit_timeline', await change({ place: { x: 0.2, size: 0.5 } }))
  await did('edit_timeline', await change({ place: { x: 0.9 }, keys: { x: [] } }))
  assert.deepEqual([bench.film!.segments[0].place, bench.film!.segments[0].keys], [{ x: 0.9, y: 0.5, size: 0.5 }, undefined])
  // Of several at once each goes on from what the one before it made.
  const steps = async (...sets: object[]) => ({ base_rev: (await did('get_project')).rev, label: 'x', steps: sets.map(set => ({ do: 'change', id: 'p1', set })) })
  await did('edit_timeline', await steps({ place: { size: 0.8 } }, { place: { y: 0.9 } }, { keys: { opacity: [{ at: 1, value: 0 }], x: [{ at: 0, value: 0 }] } }))
  await did('edit_timeline', await steps({ keys: { x: [] } }, { place: { x: 0.4 }, opacity: 1 }))
  assert.deepEqual([bench.film!.segments[0].place, bench.film!.segments[0].keys], [{ x: 0.4, y: 0.9, size: 0.8 }, { opacity: [{ at: 1, value: 0 }] }])
})

test('an AI copies, moves together, and puts time in or takes it out', async () => {
  const { bench, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a' })
  const first = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [
    { do: 'film', set: { seconds: 20 } },
    { do: 'add', segment: { row: 'camera', kind: 'whole', start: 0, duration: 20 } },
    ...Array.from({ length: 40 }, (_, index) => ({ do: 'add', segment: { ...nod, start: index / 4, duration: 0.2 } })),
  ] })
  const nods = first.changed.filter(({ kind }: { kind: string }) => kind === 'nod').map(({ id }: { id: string }) => id)
  const copies = await did('edit_timeline', { base_rev: first.rev, label: 'x', steps: [{ do: 'copy', ids: nods.slice(0, 2), at: 12 }, { do: 'copy', ids: nods.slice(0, 2), at: 14 }] })
  assert.deepEqual(copies.changed.map(({ start }: { start: number }) => start), [12, 12.25, 14, 14.25])
  // Of many that only moved it is told how many.
  const longer = await did('edit_timeline', { base_rev: copies.rev, label: 'x', steps: [{ do: 'insert_time', at: 0, seconds: 4 }] })
  assert.deepEqual([longer.film.seconds, longer.moved, longer.changed.map(({ kind, duration }: { kind: string, duration: number }) => [kind, duration])], [24, 44, [['whole', 24]]])
  const moved = await did('edit_timeline', { base_rev: longer.rev, label: 'x', steps: [{ do: 'shift', from: 16, by: 1, row: 'her' }] })
  assert.deepEqual(moved.changed.map(({ start }: { start: number }) => start), [17, 17.25, 19, 19.25])
  const shorter = await did('edit_timeline', { base_rev: moved.rev, label: 'x', steps: [{ do: 'remove_time', from: 0, to: 15 }, { do: 'shift', ids: [copies.changed[0].id], by: -1 }] })
  assert.deepEqual([shorter.film.seconds, bench.film!.segments.filter(({ kind }) => kind === 'nod').map(({ start }) => start)], [9, [1, 2.25, 4, 4.25]])
  const batch = (step: unknown) => ({ base_rev: shorter.rev, label: 'x', steps: [step] })
  for (const [step, why] of [
    [{ do: 'copy', ids: ['zz'], at: 1 }, /no segment zz/], [{ do: 'copy', ids: [copies.changed[0].id], at: 30 }, /after the film’s end/],
    [{ do: 'shift', by: 1 }, /either ids or from/], [{ do: 'shift', from: 0, by: -9 }, /at most/], [{ do: 'remove_time', from: 3, to: 90 }, /within the film/],
  ] as const) assert.match((await failed('edit_timeline', batch(step))).how, why)
})

test('copies in a film made longer by the same call; what was taken away meanwhile; whose is moved', async () => {
  const { bench, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'a', figure: 'mira' })
  const first = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [
    { do: 'film', set: { seconds: 20 } }, { do: 'add', segment: { row: 'show', kind: 'on', start: 0, duration: 5 } }, { do: 'add', segment: { row: 'show', kind: 'on', start: 8, duration: 12 } },
    { do: 'add', segment: { ...nod, start: 6 } }, { do: 'add', segment: { row: 'camera', kind: 'whole', start: 5, duration: 5 } },
  ] })
  const [visit, , moved] = first.changed.map(({ id }: { id: string }) => id)
  const { rev: now } = await did('edit_timeline', { base_rev: first.rev, label: 'x', steps: [{ do: 'film', set: { seconds: 30 } }, { do: 'copy', ids: [visit], at: 22 }] })
  assert.deepEqual(bench.film!.segments.filter(({ row }) => row === 'show').map(({ start, duration }) => [start, duration]).sort((a, b) => a[0] - b[0]), [[0, 5], [8, 14], [22, 5], [27, 3]])
  const [last] = bench.film!.segments.filter(({ row, start }) => row === 'show' && start === 27)
  const { rev: later } = await did('edit_timeline', { base_rev: now, label: 'x', steps: [{ do: 'film', set: { seconds: 40 } }, { do: 'shift', ids: [last.id], by: 1 }] })
  assert.deepEqual(bench.film!.segments.filter(({ id }) => id === last.id).map(({ start, duration }) => [start, duration]), [[28, 13]])
  const hers = await did('edit_timeline', { base_rev: later, label: 'x', steps: [{ do: 'shift', from: 4, by: 1, who: 'c1', row: 'her' }, { do: 'shift', from: 4, to: 7.5, by: 0.5, who: 'c1' }] })
  assert.deepEqual(hers.changed.map(({ id, start }: { id: string, start: number }) => [id, start]), [[moved, 7.5]])
  bench.perform([{ do: 'remove', id: moved }], 'remove')
  assert.equal((await failed('edit_timeline', { base_rev: hers.rev, label: 'x', steps: [{ do: 'copy', ids: [moved], at: 9 }] })).error, (await failed('edit_timeline', { base_rev: hers.rev, label: 'x', steps: [{ do: 'change', id: moved, set: { start: 2 } }] })).error)
})

test('puts in one of the user’s own actions, for whom and where it is told', async () => {
  const { bench, did, failed } = await studio()
  const { rev } = await did('open_project', { new: 'bow', action: 'blank', figure: 'mira' })
  await did('edit_timeline', { base_rev: rev, label: 'x', steps: [{ do: 'add', segment: { ...nod, start: 0.5 } }, { do: 'add', segment: { row: 'her', part: 'motion', kind: 'curves', start: 0, duration: 1, values: { turn: [{ at: 0, value: 0 }, { at: 1, value: 0.5 }] } } }] })
  const action = bench.film!.id
  const opened = await did('open_project', { new: 'x', figure: 'mira' })
  assert.deepEqual((await did('get_project')).films.filter(({ action }: { action?: unknown }) => action).map(({ id }: { id: string }) => id), [action])
  const { changed, rev: now } = await did('edit_timeline', { base_rev: opened.rev, label: 'x', steps: [{ do: 'film', set: { seconds: 20 } }, { do: 'put_action', action, at: 4 }, { do: 'put_action', action, at: 9 }] })
  assert.deepEqual(changed.map(({ part, start }: { part: string, start: number }) => [part, start]).sort(), [['head', 4.5], ['head', 9.5], ['motion', 4], ['motion', 9]])
  assert.match((await failed('edit_timeline', { base_rev: now, label: 'x', steps: [{ do: 'put_action', action: 'nothing', at: 4 }] })).how, /none of the user’s own actions/)
  for (const at of [-1, 20, 4000]) assert.match((await failed('edit_timeline', { base_rev: now, label: 'x', dry_run: true, steps: [{ do: 'put_action', action, at }] })).how, /at is within the film/)
  assert.equal(bench.film!.segments.length, 4)
})

test('AI LivLiv shelves: signed-out samples only, offline cache, 50-item cap + more, bring_in, foreign/expired refusal, and zero token/code leak', async () => {
  const SECRET_TOKEN = 'SECRET_LIVLIV_TOKEN_XYZ_987654'
  const SECRET_CODE = 'SECRET_LOGIN_CODE_4242'
  const logs: string[] = []
  const origError = console.error
  const origLog = console.log
  console.error = (...args: unknown[]) => logs.push(args.map(String).join(' '))
  console.log = (...args: unknown[]) => logs.push(args.map(String).join(' '))
  try {
    let signedIn = false
    let offline = false
    let expiredOnDownload = false
    const films = new Map<string, { id: string, name?: string }>()
    const localChars: Record<string, unknown>[] = []
    const mineItems = Array.from({ length: 48 }, (_, i) => ({
      id: `mine_${i + 1}`, name: `Mine ${i + 1}`, picture: null, package: `/api/app/characters/mine_${i + 1}/export`, rev: `r${i + 1}`,
    }))
    const marketItems = [
      { id: 'mkt_ok', name: { en: 'Market Star', zh: '商城之星' }, picture: null, rev: 'mr2', state: 'ok' as const },
      { id: 'mkt_exp', name: { en: 'Plus Only' }, picture: null, rev: 'mr1', state: 'plus_expired' as const },
      { id: 'mkt_rem', name: { en: 'Removed One' }, picture: null, rev: 'mr1', state: 'removed' as const },
      { id: 'mkt_ref', name: { en: 'Refunded One' }, picture: null, rev: 'mr1', state: 'refunded' as const },
    ]
    const sampleItems = [
      { id: 'smp_nana', name: 'Nana Sample', picture: null, package: '/app-samples/nana.livliv', rev: 'sr1' },
      { id: 'smp_koko', name: 'Koko Sample', picture: null, package: '/app-samples/koko.livliv', rev: 'sr1' },
    ]
    const downloadedHash = 'b'.repeat(64)
    const ownFaces = [{ id: 'smile', label: 'Smile', labels: { en: 'Smile', zh: '笑' } }, { id: 'x_star', label: 'Starry', labels: { en: 'Starry' } }]
    const toggles = [
      { id: 'glasses', group: null, defaultOn: false, labels: { en: 'Glasses', zh: '眼镜' } },
      { id: 'hat_red', group: 'hat', defaultOn: true, labels: { en: 'Red Hat' } },
      { id: 'hat_blue', group: 'hat', defaultOn: false, labels: { en: 'Blue Hat' } },
    ]

    const host = {
      films: async () => [...films.values()].map(({ id, name = '' }) => ({ id, name, changed: 0, action: false })),
      readFilm: async (id: string) => structuredClone(films.get(id)),
      writeFilm: async (film: { id: string }) => { films.set(film.id, structuredClone(film)) },
      figures: async () => [{ key: 'mira', name: 'Mira', versions: ['p1'] }],
      characters: async () => structuredClone(localChars),
      keepCharacter: async (ch: Record<string, unknown>) => {
        const idx = localChars.findIndex(c => c.hash === ch.hash)
        if (idx >= 0) localChars[idx] = structuredClone(ch)
        else localChars.push(structuredClone(ch))
      },
      // The shell never gives the token to the page; were it to, it would not go on to an AI.
      livlivAccount: async () => (signedIn ? { email: 'u@example.com', name: 'User', ended: false, token: SECRET_TOKEN } : null),
      livlivAccountBegin: async () => ({ code: SECRET_CODE, wait: 1 }),
      livlivAccountAsk: async () => ({ state: 'waiting' as const, wait: 1 }),
      livlivAccountStop: async () => {},
      livlivAccountLook: async () => (signedIn ? { email: 'u@example.com', name: 'User', ended: false, token: SECRET_TOKEN } : null),
      livlivAccountLeave: async () => true,
      livlivAccountOpen: async () => {},
      livlivCharacters: async () => {
        if (offline) throw new Error('livliv-unreachable')
        return { items: mineItems, next: 'cursor_2' }
      },
      livlivMarket: async () => {
        if (offline) throw new Error('livliv-unreachable')
        return { items: marketItems, next: null }
      },
      livlivSamples: async () => {
        if (offline) throw new Error('livliv-unreachable')
        return sampleItems
      },
      livlivPicture: async () => new Uint8Array(),
      livlivDownload: async (pkg: string) => {
        if (expiredOnDownload) throw new Error('livliv-account-ended')
        if (pkg.includes('mine_2')) throw new Error('livliv-refused 403')
        if (pkg.includes('mine_3')) throw new Error('livliv-down')
        if (!pkg.includes('mine_1')) throw new Error('livliv-refused 404')
        return { hash: downloadedHash, rev: 'r1' }
      },
      livlivMarketDownload: async (id: string) => {
        if (expiredOnDownload) throw new Error('livliv-account-ended')
        if (id === 'mkt_ok') return { hash: 'c'.repeat(64), rev: 'mr2' }
        throw new Error('livliv-refused 404')
      },
      livlivSampleDownload: async (pkg: string) => {
        if (!pkg.includes('nana')) throw new Error('livliv-refused 404')
        return { hash: 'd'.repeat(64), rev: 'sr1' }
      },
    } as unknown as StudioHost

    const bench = new Bench(host, () => {})
    // Stub characterCan and keepCharacter so we test end-to-end without WebGL canvas in Node.
    ;(bench as unknown as { characterCan: (key: string) => Promise<unknown> }).characterCan = async () => ({
      whole: true, faces: ['smile'], own: ownFaces, toggles, without: ['gesture', 'wind'],
    })
    ;(bench as unknown as { keepCharacter: (hash: string, path: string, from?: unknown) => Promise<unknown> }).keepCharacter = async (hash: string, path: string, from?: unknown) => {
      const ch = { hash, about: { name: path.replace(/\.livliv$/, ''), author: { name: 'Alice' }, license: { id: 'CC-BY' }, watermark: { kind: 'livliv', center: false } }, ...(from ? { from } : {}) }
      await host.keepCharacter(ch as never)
      await bench.listCharacters()
      return ch
    }
    const account = new LivLivAccount(host, () => new Promise(() => {}))
    const shelf = new LivLivShelf(host, () => account.markEnded(), () => {})
    const agent = new Agent(host, bench, () => {}, null, undefined, { account, shelf })
    const answers: unknown[] = []
    const ask = async (tool: string, args: Record<string, unknown> = {}) => {
      const res = await agent.answer({ client: 'claude-code', from: 1, tool, args })
      answers.push(res)
      return res
    }
    const did = async (tool: string, args: Record<string, unknown> = {}) => {
      const res = await ask(tool, args)
      assert.ok(res.ok, JSON.stringify(res))
      return res.data as Record<string, any>
    }
    const failed = async (tool: string, args: Record<string, unknown> = {}) => {
      const res = await ask(tool, args)
      assert.ok(!res.ok, JSON.stringify(res))
      return res
    }

    // The user is signing in just now: the code is there to be read off the sheet.
    void account.signIn()
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.equal(account.snapshot().code, SECRET_CODE)

    // 1. Signed out: get_project returns ONLY samples; mine/market bring_in tells AI to ask user to connect in Settings.
    const projOut = await did('get_project')
    assert.equal(projOut.livliv.signed_in, false)
    assert.deepEqual(projOut.livliv.characters.map((c: { id: string, shelf: string }) => [c.shelf, c.id]), [['sample', 'smp_nana'], ['sample', 'smp_koko']])
    assert.equal(projOut.livliv.more, undefined)
    const noAuthMine = await failed('manage_figure', { action: 'bring_in', label: 'import mine', livliv: { shelf: 'mine', id: 'mine_1' } })
    assert.equal(noAuthMine.code, 'cannot_do')
    assert.match(noAuthMine.how, /connect.*Settings/i)
    const noAuthMkt = await failed('manage_figure', { action: 'bring_in', label: 'import market', livliv: { shelf: 'market', id: 'mkt_ok' } })
    assert.equal(noAuthMkt.code, 'cannot_do')
    assert.match(noAuthMkt.how, /connect.*Settings/i)
    // Samples CAN still be brought in while signed out!
    const broughtSample = await did('manage_figure', { action: 'bring_in', label: 'import sample', livliv: { shelf: 'sample', id: 'smp_nana' } })
    assert.equal(broughtSample.key, `livliv:${'d'.repeat(64)}`)
    assert.deepEqual(broughtSample.own_faces, [{ id: 'livliv:smile', source_name: 'Smile' }, { id: 'livliv:x_star', source_name: 'Starry' }])
    assert.deepEqual(broughtSample.toggles, [
      { id: 'livliv:glasses', source_name: 'Glasses', source_group: null, on: false },
      { id: 'livliv:hat_red', source_name: 'Red Hat', source_group: 'hat', on: true },
      { id: 'livliv:hat_blue', source_name: 'Blue Hat', source_group: 'hat', on: false },
    ])
    assert.equal(broughtSample.in_film, undefined)
    assert.deepEqual(broughtSample.kinds.toggle, ['livliv:glasses', 'livliv:hat_red', 'livliv:hat_blue'])

    // 2. Signed in with 50+ characters (48 mine + 4 market + 2 samples = 54 > 50, plus next cursor): capped at 50 with more: true.
    signedIn = true
    const accIn = new LivLivAccount(host)
    await new Promise(resolve => setTimeout(resolve, 10))
    assert.ok(JSON.stringify(accIn.snapshot()).includes(SECRET_TOKEN))
    const shelfIn = new LivLivShelf(host, () => accIn.markEnded(), () => {})
    const agentIn = new Agent(host, bench, () => {}, null, undefined, { account: accIn, shelf: shelfIn })
    const askIn = async (tool: string, args: Record<string, unknown> = {}) => {
      const res = await agentIn.answer({ client: 'claude-code', from: 1, tool, args })
      answers.push(res)
      return res
    }
    // Seed an older local copy of mkt_ok (rev mr1 vs remote mr2) to verify `here: true, newer: true`.
    await host.keepCharacter({ hash: 'e'.repeat(64), about: { name: 'Market Star', author: null, license: null, watermark: { kind: 'livliv', center: false } }, from: { shelf: 'market', id: 'mkt_ok', rev: 'mr1' } } as never)
    await bench.listCharacters()
    const projIn = await askIn('get_project')
    assert.ok(projIn.ok)
    const projInData = projIn.data as Record<string, any>
    assert.equal(projInData.livliv.signed_in, true)
    assert.equal(projInData.livliv.characters.length, 50)
    assert.equal(projInData.livliv.more, true)
    const mktEntry = projInData.livliv.characters.find((c: { id: string }) => c.id === 'mkt_ok')
    assert.deepEqual(mktEntry, { id: 'mkt_ok', source_name: 'Market Star', shelf: 'market', here: true, newer: true })

    // 3. Foreign / unknown id and Market unavailable states (plus_expired, removed, refunded).
    for (const bad of [
      { shelf: 'mine', id: 'someone_elses_id', code: 'not_found', re: /no LivLiv character someone_elses_id/i },
      { shelf: 'market', id: 'someone_elses_mkt', code: 'not_found', re: /no LivLiv Market character someone_elses_mkt/i },
      { shelf: 'sample', id: 'unknown_sample', code: 'not_found', re: /no curated LivLiv sample unknown_sample/i },
      { shelf: 'market', id: 'mkt_exp', code: 'cannot_do', re: /Plus has expired.*Settings/i },
      { shelf: 'market', id: 'mkt_rem', code: 'cannot_do', re: /removed/i },
      { shelf: 'market', id: 'mkt_ref', code: 'cannot_do', re: /refunded/i },
    ]) {
      const res = await askIn('manage_figure', { action: 'bring_in', label: 'try', livliv: { shelf: bad.shelf, id: bad.id } })
      assert.ok(!res.ok)
      assert.equal(res.code, bad.code)
      assert.match(res.how, bad.re)
    }
    // Reject both path and livliv together, and livliv with non-bring_in action.
    assert.equal((await askIn('manage_figure', { action: 'bring_in', label: 'both', path: '/a.livliv', livliv: { shelf: 'mine', id: 'mine_1' } })).ok, false)
    assert.equal((await askIn('manage_figure', { action: 'rename', label: 'bad', livliv: { shelf: 'mine', id: 'mine_1' } })).ok, false)

    // 4. Bring in from `mine` and `market` succeeds and returns local key.
    const broughtMine = await askIn('manage_figure', { action: 'bring_in', label: 'bring mine', livliv: { shelf: 'mine', id: 'mine_1' } })
    assert.ok(broughtMine.ok)
    assert.equal((broughtMine.data as Record<string, any>).key, `livliv:${downloadedHash}`)
    const broughtMkt = await askIn('manage_figure', { action: 'bring_in', label: 'bring market', livliv: { shelf: 'market', id: 'mkt_ok' } })
    assert.ok(broughtMkt.ok)
    assert.equal((broughtMkt.data as Record<string, any>).key, `livliv:${'c'.repeat(64)}`)
    // Real Rust error codes (`livliv-refused 403`, `livliv-down`, `livliv-refused 404`) translate cleanly instead of falling through to `failed`.
    const refusedErr = await askIn('manage_figure', { action: 'bring_in', label: '403 err', livliv: { shelf: 'mine', id: 'mine_2' } })
    assert.ok(!refusedErr.ok)
    assert.equal(refusedErr.code, 'cannot_do')
    assert.match(refusedErr.how, /cannot be downloaded right now/)
    const downErr = await askIn('manage_figure', { action: 'bring_in', label: 'down err', livliv: { shelf: 'mine', id: 'mine_3' } })
    assert.ok(!downErr.ok)
    assert.equal(downErr.code, 'cannot_do')
    assert.match(downErr.how, /cannot be reached/i)
    const missingErr = await askIn('manage_figure', { action: 'bring_in', label: '404 err', livliv: { shelf: 'mine', id: 'mine_4' } })
    assert.ok(!missingErr.ok)
    assert.equal(missingErr.code, 'not_found')

    // 5. Offline resilience: get_project does not fail when LivLiv is unreachable.
    offline = true
    const shelfOff = new LivLivShelf(host, () => accIn.markEnded(), () => {})
    const agentOff = new Agent(host, bench, () => {}, null, undefined, { account: accIn, shelf: shelfOff })
    const projOff = await agentOff.answer({ client: 'claude-code', from: 1, tool: 'get_project', args: {} })
    answers.push(projOff)
    assert.ok(projOff.ok)
    assert.equal((projOff.data as Record<string, any>).livliv.offline, true)
    const bringOff = await agentOff.answer({ client: 'claude-code', from: 1, tool: 'manage_figure', args: { action: 'bring_in', label: 'off', livliv: { shelf: 'mine', id: 'mine_1' } } })
    answers.push(bringOff)
    assert.ok(!bringOff.ok)
    assert.match(bringOff.how, /cannot be reached/i)

    // 6. Session expired mid-download marks account ended and instructs Settings reconnect.
    offline = false
    expiredOnDownload = true
    const resExp = await askIn('manage_figure', { action: 'bring_in', label: 'exp', livliv: { shelf: 'mine', id: 'mine_1' } })
    assert.ok(!resExp.ok)
    assert.equal(resExp.code, 'cannot_do')
    assert.match(resExp.how, /Settings/i)
    assert.equal(accIn.snapshot().known?.ended, true)

    account.stop()
    // 7. Token & login code NEVER appear anywhere in answers or logs, though both are with the accounts that the AI's tools ask.
    const serialized = JSON.stringify({ answers, logs })
    assert.equal(serialized.includes(SECRET_TOKEN), false, 'token leaked into MCP answer or log')
    assert.equal(serialized.includes(SECRET_CODE), false, 'login code leaked into MCP answer or log')
  } finally {
    console.error = origError
    console.log = origLog
  }
})

test('what an AI is shown of a character has on what she has on now', async () => {
  const hash = 'a'.repeat(64)
  const figure = { key: `livliv:${hash}`, package: hash, name: 'Nana', kind: 'livliv' as const }
  const made: unknown[] = []
  const her = (livliv?: object) => ({ package: hash, livliv, make: async () => { made.push(livliv); return { gone: false, dispose() {} } } })
  let [film, member] = [{ ...newFilm('f', ''), figure } as Film, her()]
  const bench = { get film() { return film }, member: () => member, loaded: async () => {}, loadMedia: async () => {}, lit: async () => {}, complete: true } as unknown as Bench
  const looker = new Looker() as unknown as { ready: (bench: Bench) => Promise<unknown>, dispose: () => void }
  await looker.ready(bench)
  await looker.ready(bench)
  const chosen = { toggles: { hat: false } }
  ;[film, member] = [{ ...film, figure: { ...figure, livliv: chosen } }, her(chosen)]
  await looker.ready(bench)
  looker.dispose()
  assert.deepEqual(made, [undefined, chosen])
})

test('AI edit_timeline & get_figure: own faces, toggle segments, film/cast livliv toggles & feel, and whole-batch refusals', async () => {
  const { bench, did, failed } = await studio()
  const hash1 = 'a'.repeat(64)
  const hash2 = 'f'.repeat(64)
  const ownFaces = [{ id: 'smile', label: 'Smile', labels: { en: 'Smile' } }, { id: 'x_blush', label: 'Blush', labels: { en: 'Blush' } }]
  const toggles = [
    { id: 'glasses', group: null, defaultOn: false, labels: { en: 'Glasses' } },
    { id: 'hat_red', group: 'hat', defaultOn: true, labels: { en: 'Red Hat' } },
    { id: 'hat_blue', group: 'hat', defaultOn: false, labels: { en: 'Blue Hat' } },
  ]
  ;(bench as unknown as { characterCan: () => Promise<unknown> }).characterCan = async () => ({
    whole: true, faces: ['smile'], own: ownFaces, toggles, without: ['gesture', 'wind'],
  })
  await did('open_project', { new: 'LivLiv Film' })
  bench.perform([
    { do: 'film', set: { figure: { key: `livliv:${hash1}`, package: hash1, name: 'Nana', kind: 'livliv' } } },
    { do: 'join', id: 'c2', figure: { key: `livliv:${hash2}`, package: hash2, name: 'Momo', kind: 'livliv' }, stand: { x: 0.7, y: 1, size: 0.9 } },
  ], 'setup', { by: HAND })
  const makeHer = (pkg: string, livliv?: unknown) => ({
    package: pkg, livliv, gestures: { L: [], R: [] }, looks: [], own: ownFaces, toggles, lifts: [], acts: [], controls: ['turn'], without: ['gesture', 'wind'],
    run: { size: { width: 100, height: 100 }, face: null, leans: {}, roles: [], dispose() {} },
    make: async () => { throw new Error('no page') }, leave: () => {},
  })
  ;(bench as unknown as { character: (key: string, chosen?: unknown) => Promise<unknown> }).character = async (key: string, chosen?: unknown) => {
    return makeHer(key.slice('livliv:'.length), chosen)
  }
  bench.put({ her: makeHer(hash1) as never, others: new Map([['c2', makeHer(hash2) as never]]), loading: false })

  const edit = async (...steps: unknown[]) => ({ base_rev: (await did('get_project')).rev, label: 'edit livliv', steps })

  // Valid whole-film livliv on c1 (`film`), c2 (`cast`), own face, and a toggle switched as the film goes on!
  const ok = await did('edit_timeline', await edit(
    { do: 'film', set: { livliv: { toggles: { glasses: true }, feel: { hair: 1.5, turn: 0.8 } } } },
    { do: 'cast', who: 'c2', set: { livliv: { toggles: { hat_blue: true }, feel: { breath: 0.5 } } } },
    { do: 'add', segment: { row: 'her', part: 'face', kind: 'livliv:x_blush', start: 0.5, duration: 2 } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:hat_blue', start: 1, duration: 2, amount: 1 } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 2, duration: 2, amount: 0 } },
  ))
  assert.deepEqual(bench.film!.figure!.livliv, { toggles: { glasses: true }, feel: { hair: 1.5, turn: 0.8 } })
  assert.deepEqual(bench.film!.others![0].figure.livliv, { toggles: { hat_red: false, hat_blue: true }, feel: { breath: 0.5 } })
  assert.equal(bench.film!.version, 40)
  assert.equal(ok.changed.filter((s: { part?: string }) => s.part === 'toggle').length, 2)

  // get_figure reflects updated toggles’ `on` state & feel multipliers!
  const fig1 = await did('get_figure', { figure: `livliv:${hash1}` })
  assert.deepEqual(fig1.in_film, [{ who: 'c1', toggles: { 'livliv:glasses': true, 'livliv:hat_red': true, 'livliv:hat_blue': false }, feel: { turn: 0.8, nod: 1, hair: 1.5, breath: 1, gaze: 1 } }])
  assert.deepEqual(fig1.toggles.map((o: { id: string, on: boolean }) => [o.id, o.on]), [['livliv:glasses', false], ['livliv:hat_red', true], ['livliv:hat_blue', false]], 'as her file has them')
  const fig2 = await did('get_figure', { figure: `livliv:${hash2}` })
  assert.deepEqual(fig2.in_film, [{ who: 'c2', toggles: { 'livliv:glasses': false, 'livliv:hat_red': false, 'livliv:hat_blue': true }, feel: { turn: 1, nod: 1, hair: 1, breath: 0.5, gaze: 1 } }])

  // Switching a radio toggle group back and forth (`hat_blue` -> `hat_red` -> `hat_blue`) must clear sibling peers via nextToggles!
  await did('edit_timeline', await edit({ do: 'cast', who: 'c2', set: { livliv: { toggles: { hat_red: true } } } }))
  assert.deepEqual((await did('get_figure', { figure: `livliv:${hash2}` })).in_film[0].toggles, { 'livliv:glasses': false, 'livliv:hat_red': true, 'livliv:hat_blue': false })
  await did('edit_timeline', await edit({ do: 'cast', who: 'c2', set: { livliv: { toggles: { 'livliv:hat_blue': true } } } }))
  assert.deepEqual((await did('get_figure', { figure: `livliv:${hash2}` })).in_film[0].toggles, { 'livliv:glasses': false, 'livliv:hat_red': false, 'livliv:hat_blue': true })

  // Two of the same one: each is told of.
  bench.perform([{ do: 'join', id: 'c3', figure: { key: `livliv:${hash1}`, package: hash1, name: 'Nana', kind: 'livliv', livliv: { feel: { nod: 2 } } }, stand: { x: 0.2, y: 1, size: 0.9 } }], 'join', { by: HAND })
  assert.deepEqual((await did('get_figure', { figure: `livliv:${hash1}` })).in_film.map(({ who, toggles, feel }: any) => [who, toggles['livliv:glasses'], feel.nod]), [['c1', true, 1], ['c3', false, 2]])

  // Whole-batch refusals: missing own face, unknown toggle, unknown film livliv toggle, out-of-range feel, cast livliv on c1!
  const countBefore = bench.film!.segments.length
  const badOwn = await failed('edit_timeline', await edit(
    { do: 'add', segment: { ...nod, start: 6 } },
    { do: 'add', segment: { row: 'her', part: 'face', kind: 'livliv:nope', start: 5, duration: 1 } },
  ))
  assert.match(badOwn.how, /not one of this figure’s own faces.*livliv:smile.*livliv:x_blush.*Nothing was done/)
  assert.equal(bench.film!.segments.length, countBefore)

  const badToggle = await failed('edit_timeline', await edit(
    { do: 'add', segment: { ...nod, start: 6 } },
    { do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:wings', start: 5, duration: 1, amount: 1 } },
  ))
  assert.match(badToggle.how, /toggle livliv:wings.*livliv:glasses.*livliv:hat_red.*Nothing was done/)
  assert.equal(bench.film!.segments.length, countBefore)

  const badFilmToggle = await failed('edit_timeline', await edit(
    { do: 'add', segment: { ...nod, start: 6 } },
    { do: 'film', set: { livliv: { toggles: { fake_hat: true } } } },
  ))
  assert.match(badFilmToggle.how, /Unknown toggle fake_hat.*livliv:glasses.*livliv:hat_red.*Nothing was done/)
  assert.equal(bench.film!.segments.length, countBefore)

  const badFeel = await failed('edit_timeline', await edit(
    { do: 'film', set: { livliv: { feel: { hair: 3 } } } },
  ))
  assert.equal(badFeel.code, 'bad_value')
  assert.match(badFeel.how, /at most 2/)

  const badCastC1 = await failed('edit_timeline', await edit(
    { do: 'cast', who: 'c1', set: { livliv: { feel: { hair: 1.2 } } } },
  ))
  assert.match(badCastC1.how, /livliv of c1 is set with film/)

  // Non-LivLiv figure rejects livliv settings and toggle segments.
  await did('open_project', { new: 'Mira Film', figure: 'mira' })
  bench.put({ her: { package: bench.film!.figure!.package, gestures: { L: [], R: [] }, looks: [], lifts: [], acts: [], controls: ['turn'], without: [], run: { size: { width: 10, height: 10 }, face: null, leans: {}, roles: [] }, make: async () => { throw new Error('no page') }, leave: () => {} } as never, loading: false })
  assert.match((await failed('edit_timeline', await edit({ do: 'film', set: { livliv: { feel: { hair: 1.2 } } } }))).how, /LivLiv character only/)
  assert.match((await failed('edit_timeline', await edit({ do: 'add', segment: { row: 'her', part: 'toggle', kind: 'livliv:glasses', start: 0, duration: 1, amount: 1 } }))).how, /not available on this figure/)
  assert.equal((await did('get_figure')).kinds.toggle, undefined)
})
