import type { Film, Media, Segment } from './document.ts'
import type { Step } from './commands.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changedFrom } from './changes.ts'
import { done } from './commands.ts'
import { endOf, newFilm, readFilm } from './document.ts'
import { FilmStore } from './filmStore.ts'
import { cueFile, cuesOf, fileNames, GAP, lineAt, linesFile, linesIn, matched, nameOfFile, partOf, rowsOf, withLines, withoutLine, withVoice, writtenLines } from './lines.ts'
import { WHOLE } from './readyActions.ts'
import { blinksIn, momentOf } from './sample.ts'
import { STEP } from './runUp.ts'

const media = (name: string): Media => ({ hash: name.padEnd(64, '0'), ext: 'wav', name: `${name}.wav`, kind: 'sound', bytes: 9, seconds: 2 })
const empty = (): Film => ({ ...newFilm('f', 'f'), stand: WHOLE, seconds: 1, action: { clip: 'lines', loop: false, lines: { language: 'zh', writes: 'cues' } } })
const put = (film: Film, ...voices: [string, number, string?][]): Film => {
  const steps: Step[] = voices.map(([name]) => ({ do: 'media', id: name, media: media(name) }))
  const before = done(film, steps, 'hand')
  return done(before, withLines(before, voices.map(([name, seconds, text]) => ({ media: name, seconds, name, text }))).steps, 'hand')
}
const mouth = (kind: string, start: number, duration: number): Step => ({ do: 'add', segment: { row: 'mouth', kind, start, duration, amount: 0.6 } })
const rounded = (driver: object) => Object.fromEntries(Object.entries(driver).filter(([name]) => name !== 'breathing').map(([name, value]) => [name, typeof value === 'number' ? Math.round(value * 1e6) / 1e6 + 0 : value]))
const names = (film: Film) => linesIn(film).map(({ name }) => name)

test('lines lie one after another, each beginning on a frame, with room between', () => {
  const film = put(empty(), ['a', 1.234], ['b', 0.5, '你好'], ['c', 2])
  assert.deepEqual(linesIn(film).map(({ start }) => start), [0, 1.8, 2.8])
  for (const [index, line] of linesIn(film).entries()) {
    const next = linesIn(film)[index + 1]
    if (next) assert.ok(next.start - endOf(line) >= GAP - 1e-9)
    for (const fps of [10, 20, 30, 60]) assert.ok(Math.abs(line.start * fps - Math.round(line.start * fps)) < 1e-6)
  }
  assert.ok(film.seconds >= endOf(linesIn(film)[2]) + GAP)
  assert.equal(linesIn(film)[1].text, '你好')
  // More come after them.
  assert.deepEqual(names(put(film, ['d', 1])), ['a', 'b', 'c', 'd'])
})

test('dialogue is read as it was written, only by one that knows of it, and takes voices alone', () => {
  const film = put(empty(), ['a', 2, 'はい'])
  const read = readFilm(JSON.parse(JSON.stringify(film)))!
  assert.equal(read.lost, 0)
  assert.equal(read.film.version, 5)
  assert.deepEqual(read.film.segments, film.segments)
  assert.deepEqual(read.film.action, film.action)
  // Longer than any other action.
  assert.equal(put(film, ['b', 300]).seconds > 300, true)
  assert.throws(() => done(film, [{ do: 'add', segment: { row: 'sound', kind: 'backing', media: 'a', start: 0, duration: 1 } }], 'hand'), /only voices/)
  assert.throws(() => done(film, [{ do: 'add', segment: { row: 'caption', kind: 'line', text: 'x', start: 0, duration: 1 } }], 'hand'), /lines of dialogue/)
  assert.throws(() => done(film, [{ do: 'film', set: { action: { ...film.action!, loop: true } } }], 'hand'), /do not go round/)
  assert.throws(() => done(film, [{ do: 'film', set: { action: { ...film.action!, lines: { language: 'fr', writes: 'cues' } as never } } }], 'hand'), /language/)
  // What is no dialogue is of the version it was.
  assert.ok(readFilm(JSON.parse(JSON.stringify(newFilm('g', 'g'))))!.film.version < 5)
})

test('a line is an action of its own, the same wherever it lies', () => {
  const steps: Step[] = [mouth('a', 2.6, 0.3), mouth('closed', 2.9, 0.1), mouth('o', 3, 1), { do: 'add', segment: { row: 'her', part: 'head', kind: 'turn-left', start: 2.4, duration: 5, amount: 0.5 } }]
  const film = done(put(empty(), ['a', 2], ['b', 1.5], ['c', 1]), steps, 'auto')
  const [a, b, c] = linesIn(film)
  const part = partOf(film, b)
  assert.equal(part.seconds, 1.5)
  assert.deepEqual(part.segments.map(({ kind, start, duration }) => [kind, start, duration]), [['a', 0.1, 0.3], ['closed', 0.4, 0.1], ['o', 0.5, 0.9], ['turn-left', 0, 1.5]])
  assert.equal(partOf(film, a).segments.length + partOf(film, c).segments.length, 0)
  assert.equal(partOf(film, b).segments, part.segments)
  for (let time = 0; time < 1.5; time += 0.05) assert.deepEqual(rounded(momentOf(film, b.start + time).driver), rounded(momentOf(part, Math.round(time * 1e6) / 1e6).driver), String(time))
  // At rest between them, and in those where nothing is done.
  const rest = momentOf(film, 0.5).driver as Record<string, number>
  for (const time of [endOf(b) + 0.01, c.start - 0.01, c.start + 0.5, endOf(c)]) assert.deepEqual(momentOf(film, time).driver, rest)
  assert.equal(rest.headYaw, 0)
  // Its mouth is shut again by its end.
  assert.equal(momentOf(part, 1.49).mouth, null)
})

test('a blink in a line is one in the preview too, once', () => {
  const film = done(put(empty(), ['a', 2], ['b', 4]), [{ do: 'add', segment: { row: 'her', part: 'face', kind: 'blink', start: 4.03, duration: 0.2 } }], 'auto')
  const steps = [...Array(Math.round(film.seconds / STEP)).keys()].filter(step => blinksIn(film, (step - 1) * STEP, step * STEP))
  assert.equal(steps.length, 1)
  assert.ok(Math.abs(steps[0] * STEP - 4.03) < 0.05)
})

test('what is changed in a line is drawn anew from its beginning, and those before it are not', () => {
  const film = put(empty(), ['a', 2], ['b', 2], ['c', 2])
  const [, b] = linesIn(film)
  const after = done(film, [mouth('a', b.start + 1, 0.2)], 'auto')
  const from = changedFrom(film, after)
  assert.ok(from <= b.start && from >= b.start - GAP - 1e-9)
  assert.equal(changedFrom(film, { ...film, name: 'x' }), Infinity)
})

test('a time between two lines belongs to the nearer', () => {
  const film = put(empty(), ['a', 2], ['b', 2])
  assert.deepEqual([0, 1.9, 2.1, 2.4, 3, 99].map(time => lineAt(film, time)!.name), ['a', 'a', 'a', 'b', 'b', 'b'])
  assert.equal(lineAt(empty(), 1), undefined)
})

test('a line taken out: those after it close up, with all that goes on in them', () => {
  const film = done(put(empty(), ['a', 2], ['b', 2], ['c', 2]), [mouth('a', 0.5, 0.2), mouth('i', 3, 0.2), mouth('u', 5.5, 0.2)], 'auto')
  const [a, b, c] = linesIn(film)
  const without = done(film, withoutLine(film, b), 'hand')
  assert.deepEqual(names(without), ['a', 'c'])
  assert.equal(linesIn(without)[1].start, b.start)
  assert.deepEqual(partOf(without, linesIn(without)[1]).segments, partOf(film, c).segments)
  assert.deepEqual(partOf(without, linesIn(without)[0]).segments, partOf(film, a).segments)
  assert.deepEqual(without.segments.map(({ kind }) => kind).sort(), ['a', 'u', 'voice', 'voice'])
  assert.equal(without.seconds, put(empty(), ['a', 2], ['c', 2]).seconds)
  // What only moved is whose it was, and may be drafted again.
  assert.ok(without.segments.filter(({ row }) => row === 'mouth').every(({ source, locked }) => source === 'auto' && !locked))
  const last = done(film, withoutLine(film, c), 'hand')
  assert.equal(last.seconds, put(empty(), ['a', 2], ['b', 2]).seconds)
  const none = [c, b, a].reduce((left, { id }) => done(left, withoutLine(left, linesIn(left).find(line => line.id === id)!), 'hand'), film)
  assert.deepEqual([none.segments.length, none.seconds], [0, 1])
})

test('another voice for a line: what was made for the first goes, what was put by hand stays while there is room', () => {
  let film = done(put(empty(), ['a', 2], ['b', 2, '早'], ['c', 2]), [mouth('i', 3, 0.2), mouth('u', 5.5, 0.2)], 'auto')
  const smile = (start: number): Step => ({ do: 'add', segment: { row: 'her', part: 'face', kind: 'smile', start, duration: 0.3 } })
  film = done(done(film, [smile(2.7), smile(4)], 'hand'), [{ do: 'media', id: 'new', media: media('new') }], 'hand')
  const [, b, c] = linesIn(film)
  const after = done(film, withVoice(film, b, 'new', 1), 'hand')
  const [, now, next] = linesIn(after)
  assert.deepEqual([now.id, now.media, now.duration, now.name, now.text], [b.id, 'new', 1, 'b', '早'])
  assert.equal(partOf(after, now).segments.length, 1)
  assert.deepEqual(partOf(after, next).segments, partOf(film, c).segments)
  const longer = done(film, withVoice(film, b, 'new', 7.77), 'hand')
  const again = linesIn(longer)
  assert.ok(again[2].start - endOf(again[1]) >= GAP - 1e-9 && longer.seconds >= endOf(again[2]))
  // One step to undo, whole.
  const store = new FilmStore(film)
  store.perform(withVoice(film, b, 'new', 7.77), { by: { source: 'hand' }, label: 'voice' })
  store.undo()
  assert.deepEqual(store.film.segments, film.segments)
})

test('cues cover a line whole, in order, as Rhubarb has them', () => {
  const film = done(put(empty(), ['a', 1], ['b', 2, 'まあ']), [mouth('closed', 1.7, 0.08), mouth('a', 1.78, 0.3), mouth('i', 2.2, 0.1), mouth('narrow', 2.9, 0.1), mouth('u', 3, 2)], 'auto')
  const [a, b] = linesIn(film)
  const cues = cuesOf(film, b)
  assert.equal(cues[0].start, 0)
  assert.equal(cues.at(-1)!.end, 2)
  for (const [index, cue] of cues.entries()) {
    assert.ok(cue.end > cue.start)
    if (index > 0) assert.equal(cue.start, cues[index - 1].end)
  }
  // A short pause does not shut it, but after shut lips there is none to go on with.
  assert.deepEqual(cues.map(({ value, shape }) => `${value}:${shape}`), ['X:rest', 'A:closed', 'D:a', 'B:i', 'X:rest', 'B:narrow', 'F:u', 'X:rest'])
  assert.deepEqual(cueFile(film, a), { metadata: { soundFile: 'a.wav', duration: 1 }, mouthCues: [{ start: 0, end: 1, value: 'X', shape: 'rest', amount: 0 }] })
  assert.equal((cueFile(film, b) as { metadata: { text: string } }).metadata.text, 'まあ')
  // Earlier or later by as much as the film says.
  const late = cuesOf({ ...film, mouthShift: 0.05 }, b)
  assert.equal(late[1].start, tidy(cues[1].start + 0.05))
  assert.equal(late.at(-1)!.end, 2)
})
const tidy = (value: number) => Math.round(value * 1000) / 1000

test('files are called as the voices are, none twice on any disk', () => {
  assert.equal(nameOfFile('C:\\voice\\か\u3099 1.WAV'), '\u304C 1')
  assert.equal(nameOfFile('/a/b.c.mp3'), 'b.c')
  assert.deepEqual(fileNames(['A', 'a', 'a/b', '.x', 'con', '你好？', 'x. ', 'a'], ['lines']), ['A', 'a-2', 'a-b', 'x', '_con', '你好？', 'x-2', 'a-3'])
  assert.deepEqual(fileNames(['lines', 'Cues'], ['lines', 'cues']), ['lines-2', 'Cues-2'])
  assert.equal(new Set(fileNames(['a', 'a', 'a-2', 'A-2'])).size, 4)
  const film = put(empty(), ['lines', 1], ['你好', 1, '你好'])
  const files = linesFile(film, writtenLines(film))
  assert.deepEqual([...files.keys()], ['lines.json', 'cues/lines-2.json', 'cues/你好.json'])
  const index = files.get('lines.json') as { mouths: object, lines: { name: string, cues: string, text: string }[] }
  assert.deepEqual(index.lines.map(({ name, cues, text }) => [name, cues, text]), [['lines', 'cues/lines-2.json', ''], ['你好', 'cues/你好.json', '你好']])
  assert.equal(Object.keys(index.mouths).length, 8)
})

test('a table: which column names the voices, and which is what they say', () => {
  assert.deepEqual(rowsOf('a,"x, ""y""\nz",3\r\nb,2,\n\n'), [['a', 'x, "y"\nz', '3'], ['b', '2', '']])
  const all = ['line_1', 'line_2', 'line_10']
  const said = (text: string) => Object.fromEntries(matched(text, all)?.texts ?? [])
  assert.deepEqual(said('id\t角色\t台词\nline_1\t小雪\t早上好。\nline_2\t小雪\t"今天，也一起吧"\nline_10\t小雪\t走吧'), { line_1: '早上好。', line_2: '今天，也一起吧', line_10: '走吧' })
  // What it is in another language beside it, and one that has no voice.
  const table = matched('file,ja,en\nLINE_1.wav,おはよう,Good morning\nline_2.wav,行こう,Let us go\nline_10.wav,またね,See you\nline_11.wav,えっ,What', all)!
  assert.deepEqual([table.texts.get('line_1'), table.byName, table.astray], ['おはよう', true, 1])
  // Commas in what is said, and nothing round it.
  assert.deepEqual(said('line_1,Well, hello, you\nline_2,Go'), { line_1: 'Well,hello,you', line_2: 'Go' })
  // No names: as many rows as lines go to them in turn.
  assert.deepEqual(said('Well, hi\nGo on\n\nBye'), { line_1: 'Well, hi', line_2: 'Go on', line_10: 'Bye' })
  assert.equal(matched('one\ntwo', all), null)
  assert.equal(matched('', all), null)
  assert.equal(matched('line_1\nline_2\nline_10', all), null)
})

test('who says it, and notes beside it, are not taken for what is said', () => {
  const said = (text: string, ...names: string[]) => [...matched(text, names)!.texts.values()]
  assert.deepEqual(said('a\tAlice\tHi there!\nb\tBobby\tGood day.\nc\tCarol\tWelcome!', 'a', 'b', 'c'), ['Hi there!', 'Good day.', 'Welcome!'])
  assert.deepEqual(said('a\tアリス\tおはようございます\nb\tボブ\tこんばんは、元気？\nc\tキャロル\tまた明日ね', 'a', 'b', 'c'), ['おはようございます', 'こんばんは、元気？', 'また明日ね'])
  assert.deepEqual(said('a\tアリス\tおはようございます', 'a'), ['おはようございます'])
  assert.deepEqual(said('a\t早上好！\tGood morning!\nb\t走吧。\tLet us go.', 'a', 'b'), ['早上好！', '走吧。'])
  assert.deepEqual(said('id\t备注\t台词\na\t这一句要说得很轻很轻，像怕吵醒别人。\t早\nb\t喊出来！\t走', 'a', 'b'), ['早', '走'])
  assert.deepEqual(said('a\tHello there friend\twhisper\nb\tGood morning to you', 'a', 'b'), ['Hello there friend', 'Good morning to you'])
  assert.deepEqual(said('id,text,note\na,Hello there,whisper\nb,Good morning', 'a', 'b'), ['Hello there', 'Good morning'])
  // One who speaks short, of a long name.
  assert.deepEqual(said('a\tCaptain Alexander\tTake this!\nb\tCaptain Alexander\tFall back!\nc\tCaptain Alexander\tGet down!', 'a', 'b', 'c'), ['Take this!', 'Fall back!', 'Get down!'])
  assert.deepEqual(said('a\tCaptain Alexander\tTake this\nb\tCaptain Alexander\tFall back', 'a', 'b'), ['Take this', 'Fall back'])
  assert.deepEqual(said('a\tCaptain Alexander\tTake this!\nb\tLady Margaret\tFall back!', 'a', 'b'), ['Take this!', 'Fall back!'])
  assert.deepEqual(said('ID\t話者\tボイス\na\tアレクサンダー\tくらえ！\nb\tアレクサンダー\t退け！', 'a', 'b'), ['くらえ！', '退け！'])
  assert.deepEqual(said('a\t亚历山大船长\t接招！', 'a'), ['接招！'])
  assert.deepEqual(said('a\tvoices/battle/a.wav\tTake this\nb\tvoices/battle/b.wav\tFall back!', 'a', 'b'), ['Take this', 'Fall back!'])
  // Commas with no quotes round them, and lines that are numbered.
  assert.deepEqual(said('id,text\na,Good morning, dear\nb,Stop, please', 'a', 'b').map(text => text.replace(/,\s*/, ', ')), ['Good morning, dear', 'Stop, please'])
  assert.deepEqual(said('voice\tline\ttext\na\tL01\tHi\nb\tL02\tBye', 'a', 'b'), ['Hi', 'Bye'])
})

test('what lies between two lines belongs to one of them, and goes with it', () => {
  const film = done(put(empty(), ['a', 1.01], ['b', 3]), [{ do: 'add', segment: { row: 'her', part: 'head', kind: 'nod', start: 1.3, duration: 1 } }], 'hand')
  const [a] = linesIn(film)
  assert.equal(lineAt(film, 1.3), a)
  assert.deepEqual(done(film, withoutLine(film, a), 'hand').segments.map(({ kind }) => kind), ['voice'])
})

test('curves that begin before their line are as far on in it as in the film', () => {
  const film = put(empty(), ['a', 1.234], ['b', 3])
  const line = linesIn(film)[1]
  const curves = done(film, [{ do: 'add', segment: { row: 'her', part: 'motion', kind: 'curves', start: line.start - 0.2, duration: 3, values: { turn: [{ at: 0, value: 0, ease: 'even' }, { at: 3, value: 0.9 }] } } }], 'hand')
  const [own] = partOf(curves, line).segments.filter(({ part }) => part === 'motion')
  assert.deepEqual([own.start, own.into], [0, 0.2])
})
