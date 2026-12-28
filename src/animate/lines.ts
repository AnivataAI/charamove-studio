// Lines of dialogue for a game: a voice file for each, one after another on one timeline with a gap between, so that
// what is done to one is done where it is heard. To a game each is an action of its own, which begins at rest; what
// she does in the preview is what each has by itself (partOf).

import type { Asked, Step } from './commands.ts'
import type { Film, Segment } from './document.ts'
import type { Mouth } from './mouthShapes.ts'
import type { ReadyAction } from './readyActions.ts'
import { endOf, intoAfter, SHORTEST } from './document.ts'
import { MOUTH_SHAPES, PAUSE } from './mouthShapes.ts'

/** Nothing goes on for so long between two lines, at least, seconds. */
export const GAP = 0.5
/** Lines begin on tenths of a second: on a frame of the timeline, at any rate there is. */
const GRID = 0.1
const tidy = (value: number) => Math.round(value * 1000) / 1000
/** Where the line after one that ends at `end` begins. */
const after = (end: number) => tidy(Math.ceil((end + GAP) / GRID - 1e-6) * GRID)

/** What dialogue begins from: nothing yet. */
export const DIALOGUE: ReadyAction = { clip: 'lines', group: 'talk', loop: false, seconds: 1, segments: [], lines: { language: 'zh', writes: 'cues' } }

const sorted = new WeakMap<readonly Segment[], readonly Segment[]>()
/** The lines of `film`, the first first. */
export function linesIn({ segments }: Pick<Film, 'segments'>): readonly Segment[] {
  let lines = sorted.get(segments)
  if (!lines) sorted.set(segments, lines = segments.filter(({ kind }) => kind === 'voice').sort((a, b) => a.start - b.start))
  return lines
}

/** The line `time` belongs to: a gap goes half to the one before it and half to the one after. */
export function lineAt(film: Pick<Film, 'segments'>, time: number): Segment | undefined {
  const lines = linesIn(film)
  const past = lines.findIndex(({ start }) => start - GAP / 2 > time)
  return lines[past < 0 ? lines.length - 1 : Math.max(0, past - 1)]
}

/** Where on the timeline what belongs to `line` begins, as `lineAt` has it. */
export function spanOf(film: Pick<Film, 'segments'>, line: Segment): { from: number, to: number } {
  const lines = linesIn(film)
  const at = lines.indexOf(line)
  return { from: at <= 0 ? 0 : line.start - GAP / 2, to: at + 1 < lines.length ? lines[at + 1].start - GAP / 2 : Infinity }
}
/** All that belongs to `line`, itself left out. */
const within = (film: Pick<Film, 'segments'>, line: Segment) => {
  const { from, to } = spanOf(film, line)
  return film.segments.filter(({ row, start }) => row !== 'sound' && start >= from && start < to)
}

/** So long before a line's end the mouth begins to shut, seconds: a game may stay at its last frame. */
const SHUTS = 0.1

const parts = new WeakMap<readonly Segment[], Map<string, Segment[]>>()
/** `line` as the action it is to a game: from its beginning and as long as it is heard. */
export function partOf(film: Film, line: Segment): Film {
  let known = parts.get(film.segments)
  if (!known) parts.set(film.segments, known = new Map())
  let segments = known.get(line.id)
  if (!segments) {
    segments = within(film, line).flatMap(segment => {
      const start = Math.max(0, tidy(segment.start - line.start))
      const until = segment.row === 'mouth' ? line.duration - SHUTS : line.duration
      const duration = tidy(Math.min(segment.start + segment.duration - line.start, until) - start)
      const cut = segment.kind === 'recorded' || segment.kind === 'curves' ? intoAfter(segment, tidy(start + line.start - segment.start), film) : {}
      return duration >= SHORTEST ? [{ ...segment, ...cut, start, duration, ...(segment.peak === undefined ? {} : { peak: Math.min(segment.peak, duration) }) }] : []
    })
    known.set(line.id, segments)
  }
  return { ...film, seconds: Math.max(SHORTEST, line.duration), segments, action: { clip: line.name ?? line.id, loop: false } }
}

/** What a game's line is called: as its file is, without the ending. Letters with marks are the same however a disk writes them. */
export const nameOfFile = (file: string) => file.normalize('NFC').replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '') || 'line'

/** Names a file can have on every system, none twice, not even where large and small letters are the same. */
export function fileNames(names: readonly string[], taken: readonly string[] = []): string[] {
  const had = new Set(taken)
  return names.map(name => {
    const plain = [...name.normalize('NFC').replace(/[\p{Cc}<>:"/\\|?*]/gu, '-').replace(/^[.\s]+/, '')].slice(0, 60).join('').replace(/[.\s]+$/, '') || 'line'
    const safe = /^(?:con|prn|aux|nul|(?:com|lpt)[\d¹²³])(?:\.|$)/i.test(plain) ? `_${plain}` : plain
    let own = safe
    for (let n = 2; had.has(own.toLowerCase()); n += 1) own = `${safe}-${n}`
    had.add(own.toLowerCase())
    return own
  })
}

/** Moves all from `from` on by `by`: it is as it was, only elsewhere. */
const moved = (segments: readonly Segment[], from: number, by: number): Step[] =>
  by === 0 ? [] : segments.filter(({ start }) => start >= from).map(({ id, start }) => ({ do: 'change', id, set: { start: tidy(Math.max(0, start + by)) }, beside: true }))

/** How long the dialogue is with its last line ending at `end`. */
const lengthTo = (end: number) => Math.max(1, after(end))

/** What takes `line` out, and all that goes on in it; what comes after closes up. */
export function withoutLine(film: Film, line: Segment): Step[] {
  const lines = linesIn(film)
  const next = lines[lines.indexOf(line) + 1]
  const gone = within(film, line)
  const steps: Step[] = [line, ...gone].map(({ id }) => ({ do: 'remove', id }))
  const left = film.segments.filter(segment => segment !== line && !gone.includes(segment))
  if (next) steps.push(...moved(left, next.start - GAP / 2, line.start - next.start))
  const last = lines.at(-1)!
  steps.push({ do: 'film', set: { seconds: next ? tidy(film.seconds + line.start - next.start) : last === line && lines.length > 1 ? lengthTo(endOf(lines.at(-2)!)) : 1 } })
  return steps
}

/** What gives `line` another voice, `seconds` long: what was made for the other goes, and what was put there by hand past its end. */
export function withVoice(film: Film, line: Segment, media: string, seconds: number, set: Partial<Pick<Segment, 'text' | 'file' | 'told'>> = {}): Step[] {
  const lines = linesIn(film)
  const next = lines[lines.indexOf(line) + 1]
  const end = line.start + seconds
  const gone = within(film, line).filter(({ row, source, locked, start }) => row === 'mouth' || (source === 'auto' && !locked) || start >= end)
  const by = next ? tidy(after(end) - next.start) : 0
  return [
    ...gone.map(({ id }): Step => ({ do: 'remove', id })),
    ...(next ? moved(film.segments.filter(segment => !gone.includes(segment)), next.start - GAP / 2, by) : []),
    { do: 'change', id: line.id, set: { media, duration: Math.max(SHORTEST, seconds), into: 0, ...set } },
    { do: 'film', set: { seconds: next ? tidy(film.seconds + by) : lengthTo(end) } },
  ]
}

/** What puts new lines after those there are. */
export function withLines(film: Film, voices: readonly { media: string, seconds: number, name: string, file?: string, text?: string }[]): { steps: Step[], seconds: number } {
  const last = linesIn(film).at(-1)
  let at = last ? after(endOf(last)) : 0
  const steps: Step[] = voices.map(({ media, seconds, name, file, text }) => {
    const segment: Asked = { row: 'sound', kind: 'voice', media, name, start: at, duration: Math.max(SHORTEST, seconds), ...(file ? { file } : {}), ...(text ? { text, told: text } : {}) }
    at = after(at + segment.duration)
    return { do: 'add', segment }
  })
  const seconds = Math.max(1, at)
  return { steps: voices.length > 0 ? [{ do: 'film', set: { seconds } }, ...steps] : [], seconds }
}

/** Since when two states of dialogue differ in how she moves: from the beginning of the first line that does. */
export function linesChangedFrom(before: Film, after: Film): number {
  if (before.segments === after.segments) return Infinity
  const was = new Map(before.segments.map(segment => [segment.id, segment]))
  let from = Infinity
  const see = (film: Film, { start }: Segment) => { from = Math.min(from, start, lineAt(film, start)?.start ?? 0) }
  for (const segment of after.segments) {
    const old = was.get(segment.id)
    was.delete(segment.id)
    if (old === segment) continue
    see(after, segment)
    if (old) see(before, old)
  }
  for (const segment of was.values()) see(before, segment)
  return Math.max(0, from - GAP)
}

// What the mouth does when, for a game that moves it itself

/** The letters that Rhubarb Lip Sync calls shapes by, which many engines have something to read; both hisses and i are its B. */
const LETTERS: Record<Mouth | 'rest', string> = { rest: 'X', closed: 'A', narrow: 'B', i: 'B', e: 'C', a: 'D', o: 'E', u: 'F' }

export interface Cue { start: number, end: number, value: string, shape: Mouth | 'rest', amount: number }

/** The shapes of the mouth all through `line`, without a hole; when each is heard, not ahead of it. */
export function cuesOf(film: Film, line: Segment): Cue[] {
  const long = tidy(line.duration)
  const shift = film.mouthShift ?? 0
  const mouth = partOf(film, line).segments.filter(({ row }) => row === 'mouth').sort((a, b) => a.start - b.start)
  const cues: Cue[] = []
  const put = (shape: Mouth | 'rest', start: number, end: number, amount: number) => {
    const [from, to] = [tidy(Math.max(start, cues.at(-1)?.end ?? 0)), tidy(Math.min(end, long))]
    if (to > from) cues.push({ start: from, end: to, value: LETTERS[shape], shape, amount: Math.round(amount * 100) / 100 })
  }
  for (const [index, segment] of mouth.entries()) {
    const start = Math.max(0, segment.start + shift)
    const next = mouth[index + 1]
    const past = cues.at(-1)?.end ?? 0
    if (start > past) put('rest', past, start, 0)
    const follows = next && next.start - endOf(segment) < PAUSE && segment.kind !== 'closed'
    put(segment.kind as Mouth, start, (follows || (next && next.start < endOf(segment)) ? next.start : endOf(segment)) + shift, segment.amount)
  }
  put('rest', cues.at(-1)?.end ?? 0, long, 0)
  return cues
}

/** What the file is called that `line` was put in from. */
const soundOf = (film: Film, line: Segment) => line.file ?? film.media[line.media!]?.name ?? ''

/** A line's cues as a file: as Rhubarb Lip Sync writes them, and beside each what the studio calls its shape and how far it is open. */
export const cueFile = (film: Film, line: Segment): object => ({
  metadata: { soundFile: soundOf(film, line), duration: tidy(line.duration), ...(line.text ? { text: line.text } : {}) },
  mouthCues: cuesOf(film, line),
})

/** What files there are beside the lines' own, or may be: no line's file is called so. */
const TAKEN = ['lines', 'index', 'cues', 'mouths', 'sprite-frames']

/** A line as it is written: what its files are called, and the action it is. */
export interface WrittenLine { line: Segment, file: string, part: Film }

export function writtenLines(film: Film): WrittenLine[] {
  const lines = linesIn(film)
  const files = fileNames(lines.map(({ name, id }) => name ?? id), TAKEN)
  return lines.map((line, index) => {
    const part = partOf(film, line)
    return { line, file: files[index], part: { ...part, action: { ...part.action!, clip: files[index] } } }
  })
}

/** What is written beside the pictures: what each line is, and its cues. */
export function linesFile(film: Film, lines: readonly WrittenLine[]): Map<string, object> {
  const { writes } = film.action!.lines!
  const all = lines.map(({ line, file }) => ({
    name: line.name ?? file,
    sound: soundOf(film, line),
    text: line.text ?? '',
    seconds: tidy(line.duration),
    cues: `cues/${file}.json`,
    ...(writes === 'sheet' ? { sheet: `${file}.json` } : writes === 'frames' ? { frames: file } : {}),
  }))
  const mouths = writes === 'cues' ? { mouths: Object.fromEntries(['rest', ...MOUTH_SHAPES].map(shape => [shape, `mouths/${shape}.png`])) } : {}
  return new Map<string, object>([
    ['lines.json', { linesVersion: 1, language: film.action!.lines!.language, ...mouths, lines: all }],
    ...lines.map(({ line, file }): [string, object] => [`cues/${file}.json`, cueFile(film, line)]),
  ])
}

// The words, from a table

/** A table's rows, as copied from a spreadsheet or out of a CSV; one of plain rows has one cell in each. */
export function rowsOf(text: string): string[][] {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const by = text.includes('\t') ? '\t' : ','
  const rows: string[][] = []
  let [row, cell, quoted]: [string[], string, boolean] = [[], '', false]
  const end = () => { row.push(cell.trim()); cell = '' }
  for (let index = 0; index < text.length; index += 1) {
    const one = text[index]
    if (quoted) {
      if (one !== '"') cell += one
      else if (text[index + 1] === '"') cell += text[++index]
      else quoted = false
    } else if (one === '"' && cell.trim() === '' && /"[ ]*(?:[\t,\n]|$)/.test(text.slice(index + 1))) {
      [cell, quoted] = ['', true]
    } else if (one === by) {
      end()
    } else if (one === '\n') {
      end()
      rows.push(row)
      row = []
    } else {
      cell += one
    }
  }
  end()
  rows.push(row)
  return rows.filter(cells => cells.some(cell => cell !== ''))
}

const SOUND_ENDING = /\.(?:wav|mp3|m4a|aac|flac|ogg|opus|aiff)$/i
/** What a name is compared by. */
const plainName = (name: string) => name.normalize('NFC').trim().replace(/^.*[\\/]/, '').replace(SOUND_ENDING, '').toLowerCase()

/** What a column is called that has what is said in it. */
const SAID = /^(?:text|dialog(?:ue)?|subtitles?|transcript|台词|臺詞|對白|对白|文本|字幕|原文|译文|譯文|セリフ|せりふ|台詞|テキスト|本文)$/i
/** Or may have: a line's number is called so too. */
const MAY_BE_SAID = /^(?:lines?|script|content|内容|內容)$/i
/** A stop at the end, or within: a name has none, nor has a file's. */
const STOP = /[。！？、，．…～」』!?~]|[.,](?:\s|["'”’)]|$)/
/** How long `text` is, in letters of an alphabet: one of the others says more. */
const lengthOf = (text: string) => [...text].reduce((sum, one) => sum + (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(one) ? 2.5 : 1), 0)

export interface Matched {
  /** What is said in which line, by its name. */
  texts: Map<string, string>
  /** By the names in the table; else its rows went to the lines in turn. */
  byName: boolean
  /** How many rows name no line there is; the first may be what the columns are called. */
  astray: number
}

/** What `text`, a table or plain rows, says for the lines called `names`; null when it cannot be told which row is of which. */
export function matched(text: string, names: readonly string[]): Matched | null {
  const rows = rowsOf(text)
  if (rows.length === 0 || names.length === 0) return null
  const known = new Map(names.map(name => [plainName(name), name]))
  const wide = Math.max(...rows.map(row => row.length))
  const columns = Array.from({ length: wide }, (_, at) => rows.map(row => row[at] ?? ''))
  const hits = columns.map(cells => new Set(cells.map(plainName).filter(name => known.has(name))).size)
  const most = Math.max(...hits)
  if (most === 0) {
    // Commas within what is said: a row is a line, whole.
    const plain = text.replace(/^\uFEFF/, '').split(/\r\n?|\n/).map(row => row.trim()).filter(Boolean)
    return plain.length === names.length ? { texts: new Map(names.map((name, index) => [name, plain[index]])), byName: false, astray: 0 } : null
  }
  const nameAt = hits.indexOf(most)
  const own = rows.filter(row => known.has(plainName(row[nameAt] ?? '')))
  // What the columns are called, where the first row says it.
  const head = own.includes(rows[0]) ? [] : rows[0]
  // Not a number.
  const says = (at: number) => {
    const cells = own.map(row => row[at] ?? '').filter(cell => /\p{L}/u.test(cell))
    const many = Math.max(1, cells.length)
    return { at, some: cells.length, other: new Set(cells).size / many, stops: cells.filter(cell => STOP.test(cell)).length / many, long: cells.reduce((sum, cell) => sum + lengthOf(cell), 0) }
  }
  const all = columns.map((_, at) => at).filter(at => at !== nameAt).map(says).filter(({ some }) => some > 0)
  if (all.length === 0) return null
  const those = (among: typeof all, are: (one: typeof all[number]) => boolean) => (among.some(are) ? among.filter(are) : among)
  // Not who says it, which is the same again and again and has no stop at its end, however long it is.
  const often = Math.max(...all.map(({ some }) => some))
  const apart = those(all, ({ some, other }) => some >= often / 2 && other > 0.6)
  const stops = Math.max(...apart.map(({ stops }) => stops))
  const spoken = stops >= 0.3 ? apart.filter(one => one.stops >= stops / 2) : apart
  const longest = Math.max(...spoken.map(({ long }) => long))
  // Of two that may be it, one being the other in another language, the first.
  const called = (names: RegExp) => ({ at }: { at: number }) => names.test(head[at] ?? '')
  const textAt = (all.find(called(SAID)) ?? spoken.filter(({ long }) => long >= longest * 0.3).find(called(MAY_BE_SAID)) ?? spoken.find(({ long }) => long >= longest * (stops >= 0.3 ? 0.3 : 0.6))!).at
  // Commas in what is said, with no quotes round it, have made more cells of it.
  const last = !text.includes('\t') && (head.length > 0 ? head.length <= textAt + 1 : Math.min(...own.map(row => row.length)) - 1 === textAt)
  const texts = new Map<string, string>()
  for (const row of own) {
    const said = (last ? row.slice(textAt).filter(Boolean).join(',') : row[textAt] ?? '').replace(/\s*\n\s*/g, ' ')
    if (said !== '') texts.set(known.get(plainName(row[nameAt]))!, said)
  }
  return { texts, byName: true, astray: rows.filter((row, index) => index > 0 && (row[nameAt] ?? '') !== '' && !own.includes(row)).length }
}
