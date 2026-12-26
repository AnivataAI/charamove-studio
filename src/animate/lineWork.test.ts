import type { StudioHost, Voice } from '../host.ts'
import type { HearingTold } from './hearing.worker.ts'
import type { Film } from './document.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Agent } from './agent.ts'
import { Bench } from './bench.ts'
import { endOf } from './document.ts'
import { linesFile, linesIn, writtenLines } from './lines.ts'
import { sayAll, sayLine, takeLines } from './lineWork.ts'

/** As much of a sound as is asked of one here. */
class Sound {
  constructor(readonly duration: number) {}
}
(globalThis as { AudioBuffer?: unknown }).AudioBuffer ??= Sound

/** A studio whose files are called as `seconds` has them, each so long; those not in it are no sounds. */
async function studio(seconds: Record<string, number>, beside: Voice[] = []) {
  const films = new Map<string, Film>()
  const host = {
    films: async () => [...films.values()].map(({ id, name, action }) => ({ id, name, changed: 0, action: action !== undefined, lines: action?.lines !== undefined })),
    readFilm: async (id: string) => structuredClone(films.get(id)),
    writeFilm: async (film: Film) => { films.set(film.id, structuredClone(film)) },
    figures: async () => [{ key: 'mira', name: 'Mira', versions: ['p1'] }],
    manifest: async () => ({ anime25dPlayback: { pixelCanvas: { width: 1000, height: 1200 }, layers: [] } }),
    readings: async (lines: string[]) => lines,
    importMedia: async (path: string) => ({ hash: `${path}:${seconds[path.split('/').pop()!]}`, name: path.split('/').pop()!, kind: 'sound' }),
    voices: async () => beside,
  } as unknown as StudioHost
  const bench = new Bench(host, () => {})
  const open = bench as unknown as { decode: (kept: { name: string }) => Promise<unknown>, hearing: { hear: (film: Film, sounds: unknown, ask: { said: unknown }) => Promise<HearingTold> } }
  open.decode = async ({ name }) => { if (!seconds[name]) throw new Error('no sound'); return new AudioBuffer(seconds[name] as never) }
  const heard: string[] = []
  open.hearing.hear = async film => {
    heard.push(film.segments[0].name!)
    return { mouth: [{ row: 'mouth', kind: 'a', start: 0.1, duration: 0.2 }], lines: [], phrases: [{ start: 0.1, end: film.seconds - 0.1, loud: 0.5 }] } as unknown as HearingTold
  }
  const agent = new Agent(host, bench, () => ({ state: 'none' }) as never, () => {})
  const ask = async (tool: string, args: Record<string, unknown> = {}) => (await agent.answer({ client: 'claude-code', from: 3, tool, args } as never)) as { ok: boolean, how?: string, data: Record<string, any> }
  const did = async (tool: string, args: Record<string, unknown> = {}) => {
    const answer = await ask(tool, args)
    assert.ok(answer.ok, JSON.stringify(answer))
    return answer.data
  }
  await did('open_project', { new: 'talks', action: 'lines', figure: 'mira' })
  const lines = () => linesIn(bench.film!)
  return { bench, films, host, open, heard, ask, did, lines, names: () => lines().map(({ name }) => name) }
}
const files = (...names: string[]) => names.map(name => ({ path: `/voices/${name}` }))

test('a folder of voices is taken in by number, as one step, and what is no sound is told of', async () => {
  const { bench, names } = await studio({ 'a10.wav': 1, 'a2.wav': 2, 'a1.wav': 1.5 })
  const taken = await takeLines(bench, files('a10.wav', 'broken.wav', 'a2.wav', 'a1.wav'))
  assert.deepEqual(names(), ['a1', 'a2', 'a10'])
  assert.deepEqual([taken.added.length, taken.same, taken.lost], [3, 0, [{ name: 'broken.wav', why: 'not-a-sound' }]])
  assert.equal(bench.state.going, null)
  bench.state.store!.undo()
  assert.deepEqual([names(), bench.film!.segments.length], [[], 0])
})

test('the same folder again changes nothing, and one recorded again takes its line’s place', async () => {
  const seconds: Record<string, number> = { 'a.wav': 1, 'b.wav': 2, 'c.wav': 1 }
  const { bench, heard, lines, names } = await studio(seconds)
  const first = await takeLines(bench, files('a.wav', 'b.wav', 'c.wav'))
  await bench.fit({ whole: true, lines: first.added })
  assert.ok(bench.state.store!.recent.every(({ by }) => by.source === 'hand'))
  const { rev } = bench.state.store!
  const same = await takeLines(bench, files('a.wav', 'b.wav', 'c.wav'))
  assert.deepEqual([same.same, same.added, same.again, bench.state.store!.rev], [3, [], [], rev])
  const [a, b, c] = lines()
  bench.perform([{ do: 'add', segment: { row: 'her', part: 'light', kind: 'wind', start: b.start + 0.2, duration: 0.5 } }], 'add')
  seconds['b.wav'] = 3
  heard.length = 0
  const again = await takeLines(bench, files('b.wav'))
  assert.deepEqual([again.again, again.added, names()], [[b.id], [], ['a', 'b', 'c']])
  await bench.fit({ whole: true, lines: again.again })
  assert.deepEqual(heard, ['b'])
  const now = lines()
  assert.deepEqual([now[0], now[1].duration, now[2].start - c.start], [a, 3, 1])
  assert.ok(bench.film!.segments.some(({ kind, start }) => kind === 'wind' && start === b.start + 0.2))
})

test('two files of one name are two lines', async () => {
  const { bench, names } = await studio({ 'a.wav': 1, 'a.mp3': 1 })
  await takeLines(bench, files('a.wav', 'a.mp3'))
  assert.deepEqual(names(), ['a', 'a-2'])
})

test('what does not go into twenty minutes is told of, not cut', async () => {
  const { bench, lines } = await studio({ 'a.wav': 700, 'b.wav': 400, 'c.wav': 300 })
  const taken = await takeLines(bench, files('a.wav', 'b.wav', 'c.wav'))
  assert.deepEqual([lines().map(({ duration }) => duration), taken.over], [[700, 400], 1])
  assert.ok(bench.film!.seconds <= 1200)
})

test('what is said is put in line by line, or from a table, and sets the language only at first', async () => {
  const { bench, lines } = await studio({ 'a.wav': 1, 'b.wav': 1 })
  await takeLines(bench, files('a.wav', 'b.wav'))
  const language = () => bench.film!.action!.lines!.language
  assert.deepEqual(sayAll(bench, 'a\tおはよう\nb.wav\tまたね\nz\tない'), { changed: lines().map(({ id }) => id), many: 2, astray: 1 })
  assert.equal(language(), 'ja')
  assert.equal(sayLine(bench, lines()[0].id, 'おはよう'), false)
  assert.equal(sayLine(bench, lines()[0].id, 'Good\nmorning'), true)
  assert.deepEqual([lines()[0].text, language()], ['Good morning', 'ja'])
  assert.throws(() => sayAll(bench, 'eins\nzwei\ndrei'), /table-astray/)
  assert.equal(sayLine(bench, lines()[0].id, '  '), true)
  assert.equal(lines()[0].text, undefined)
})

test('each line is drafted by itself: the same whatever others there are, and within its end', async () => {
  const draftOf = async (...some: string[]) => {
    const { bench, lines } = await studio({ 'a.wav': 9, 'b.wav': 6 })
    await takeLines(bench, files(...some))
    bench.perform([{ do: 'film', set: { seed: 5 } }], 'draft')
    const { unsaid } = await bench.fit({ whole: true })
    assert.equal(unsaid, some.length)
    const line = lines().find(({ name }) => name === 'b')!
    return bench.film!.segments.filter(({ row, start }) => row !== 'sound' && start >= line.start - 0.25 && start < endOf(line) + 0.25).map(({ kind, start, duration }) => [kind, Math.round((start - line.start) * 100) / 100, Math.round(duration * 100) / 100])
  }
  const [alone, after] = [await draftOf('b.wav'), await draftOf('a.wav', 'b.wav')]
  assert.deepEqual(after, alone)
  assert.ok(alone.some(([kind]) => kind === 'blink'))
})

test('an AI takes a folder in, says what is said, and changes and removes lines', async () => {
  const beside = [{ path: '/voices/a.wav', text: '早上好' }, { path: '/voices/b.wav' }, { path: '/voices/c.wav' }] as Voice[]
  const { bench, ask, did, lines, names } = await studio({ 'a.wav': 1, 'b.wav': 2, 'c.wav': 1 }, beside)
  const begun = await did('get_project')
  assert.deepEqual([begun.lines, begun.project.action.frames], [[], undefined])
  assert.match((await ask('draft_timeline', { base_rev: begun.rev })).how!, /add_media/)
  assert.match((await ask('add_media', { as: 'backing', path: '/m.wav', base_rev: begun.rev })).how!, /only voices/)
  const put = await did('add_media', { as: 'voice', path: '/voices', base_rev: begun.rev })
  assert.deepEqual([put.added.length, put.lines[0].source_text, put.lines[1].by_sound_only], [3, '早上好', true])
  const said = await did('add_media', { as: 'words', text: 'b\t妈妈\nc\t再见', readings: { 妈妈: 'ma ma' }, base_rev: put.rev })
  assert.deepEqual([said.matched, said.lines[1].read_as], [2, 'ma ma'])
  const drafted = await did('draft_timeline', { base_rev: said.rev })
  assert.equal(drafted.by_sound_only, undefined)
  const [a, b, c] = lines()
  const { segments, lines: told } = await did('get_project')
  assert.ok(segments.every(({ row }: { row: string }) => row === 'her') && told.length === 3)
  for (const steps of [[{ do: 'change', id: b.id, set: { start: 9 } }], [{ do: 'split', id: b.id, at: b.start + 1 }], [{ do: 'film', set: { seconds: 9 } }], [{ do: 'add', segment: { row: 'sound', kind: 'voice', media: a.media, start: 9, duration: 1 } }]]) {
    const answer = await ask('edit_timeline', { base_rev: drafted.rev, label: 'x', steps })
    assert.match(answer.how ?? '', /steps\[0\].*Nothing was done/)
  }
  const edited = await did('edit_timeline', { base_rev: drafted.rev, label: '删两句', steps: [{ do: 'remove', id: a.id }, { do: 'remove', id: b.id }, { do: 'change', id: c.id, set: { text: '明天见' } }, { do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 0.2, duration: 2 } }] })
  assert.deepEqual([names(), lines()[0].start, lines()[0].text], [['c'], 0, '明天见'])
  assert.match(edited.notes.join(), /goes on after its line’s end/)
  assert.ok(bench.film!.segments.every(({ start }) => start < 1.5))
  assert.equal((await did('get_project')).films[0].dialogue, true)
})

test('dialogue is written as of the version that knows it, empty or not', async () => {
  const { bench, films } = await studio({ 'a.wav': 1 })
  const versions = () => [...films.values()].map(({ version }) => version)
  assert.deepEqual(versions(), [5])
  await takeLines(bench, files('a.wav'))
  await bench.write()
  assert.deepEqual(versions(), [5])
})

test('what is put right in a line while all are listened to first leaves none without her moves', async () => {
  const { bench, open, lines } = await studio({ 'a.wav': 6, 'b.wav': 6, 'c.wav': 6 })
  const { added } = await takeLines(bench, files('a.wav', 'b.wav', 'c.wav'))
  const hear = open.hearing.hear
  let [heard, other]: [number, Promise<unknown> | null] = [0, null]
  open.hearing.hear = async (...asked) => {
    heard += 1
    if (heard === 2) {
      sayLine(bench, added[1], 'hello there')
      other = bench.fit({ whole: false, lines: [added[1]] })
    }
    return hear(...asked)
  }
  await bench.fit({ whole: true, lines: added })
  await other
  for (const line of lines()) for (const row of ['her', 'mouth']) assert.ok(bench.film!.segments.some(segment => segment.row === row && segment.start >= line.start && segment.start < endOf(line)), `${line.name} ${row}`)
})

test('what was put right here is not said as its text file has it again, until that file is another', async () => {
  const { bench, lines } = await studio({ 'a.wav': 1 })
  const put = (text: string) => takeLines(bench, [{ path: '/voices/a.wav', text }])
  await put('old')
  sayLine(bench, lines()[0].id, 'put right')
  assert.deepEqual([(await put('old')).same, lines()[0].text], [1, 'put right'])
  assert.deepEqual([(await put('new')).again.length, lines()[0].text], [1, 'new'])
  // What is said to be said in it, by whoever puts it in, is.
  sayLine(bench, lines()[0].id, 'put right')
  await takeLines(bench, [{ path: '/voices/a.wav', text: 'new', given: true }])
  assert.equal(lines()[0].text, 'new')
})

test('two files with one sound are each called as they are', async () => {
  const { bench, host } = await studio({ 'a.wav': 1, 'b.wav': 1 })
  host.importMedia = async path => ({ hash: 'one', ext: 'wav', bytes: 1, name: path.split('/').pop()!, kind: 'sound' })
  await takeLines(bench, files('a.wav', 'b.wav'))
  const written = linesFile(bench.film!, writtenLines(bench.film!))
  assert.deepEqual((written.get('lines.json') as { lines: { sound: string }[] }).lines.map(({ sound }) => sound), ['a.wav', 'b.wav'])
  assert.equal((written.get('cues/b.json') as { metadata: { soundFile: string } }).metadata.soundFile, 'b.wav')
})

test('an AI does not undo lines from under what the user has put in one since', async () => {
  const { bench, ask, did, lines, names } = await studio({ 'a.wav': 2, 'b.wav': 3, 'c.wav': 3 })
  await takeLines(bench, files('a.wav', 'b.wav', 'c.wav'))
  const without = async (id: string) => did('edit_timeline', { base_rev: (await did('get_project')).rev, label: 'x', steps: [{ do: 'remove', id }] })
  const nod = (start: number) => bench.perform([{ do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start, duration: 1 } }], 'add')
  await without(lines()[0].id)
  nod(lines()[1].start + 0.5)
  const refused = await ask('undo')
  assert.deepEqual([refused.ok, names()], [false, ['b', 'c']])
  // What lies before the line that went is not moved.
  nod(0.5)
  await without(lines()[1].id)
  bench.perform([{ do: 'change', id: bench.film!.segments.find(({ start }) => start === 0.5)!.id, set: { amount: 0.4 } }], 'change')
  assert.ok((await ask('undo')).ok)
  assert.deepEqual(names(), ['b', 'c'])
})

test('dialogue goes with no other action', async () => {
  const { bench, did, films } = await studio({ 'a.wav': 90 })
  await takeLines(bench, files('a.wav'))
  await bench.write()
  const [id] = films.keys()
  await did('open_project', { new: 'act', action: 'idle', figure: 'mira' })
  assert.deepEqual(await bench.others(), [])
  await assert.rejects(bench.besides({ ...bench.film!, action: { ...bench.film!.action!, sheet: true, with: [id] } }), /action-lost/)
})

test('words, their language and their readings are put in as one step', async () => {
  const { bench, ask, did, lines } = await studio({ 'a.wav': 2 })
  await takeLines(bench, files('a.wav'))
  const { rev } = await did('get_project')
  await did('add_media', { as: 'words', text: 'a\tHello', language: 'ja', readings: { Hello: 'ハロー' }, base_rev: rev })
  assert.deepEqual([lines()[0].text, bench.film!.action!.lines], ['Hello', { language: 'ja', writes: 'cues', readings: { Hello: 'ハロー' } }])
  assert.ok((await ask('undo')).ok)
  assert.equal(lines()[0].text, undefined)
})

test('an AI’s words in a line are put in as the page does it, and one reading more takes none away', async () => {
  const { bench, did, lines } = await studio({ 'a.wav': 1 })
  await takeLines(bench, files('a.wav'))
  let { rev } = await did('get_project')
  const edit = async (step: object) => { ({ rev } = await did('edit_timeline', { base_rev: rev, label: 'x', steps: [step] })) }
  await edit({ do: 'change', id: lines()[0].id, set: { text: ' hello\n there ' } })
  assert.deepEqual([lines()[0].text, bench.film!.action!.lines!.language], ['hello there', 'en'])
  const read = (readings: object) => edit({ do: 'film', set: { action: { lines: { readings } } } })
  await read({ hello: 'a' })
  await read({ there: 'b' })
  await read({ hello: '' })
  assert.deepEqual([bench.film!.action!.lines!.readings, bench.film!.action!.lines!.language], [{ there: 'b' }, 'en'])
  ;({ rev } = await did('add_media', { as: 'words', readings: { there: '', x: 'c' }, base_rev: rev }))
  assert.deepEqual(bench.film!.action!.lines!.readings, { x: 'c' })
  await edit({ do: 'change', id: lines()[0].id, set: { text: '' } })
  assert.equal(lines()[0].text, undefined)
})
