// What is done to lines of dialogue (lines.ts) on the bench: voices taken in by the folder, what is said in each, and
// each listened to by itself, for what the mouth and she do in it.

import type { Bench, Fitted } from './bench.ts'
import type { By, FilmStore } from './filmStore.ts'
import type { Asked, Step } from './commands.ts'
import type { Film, Lines, Media, Segment } from './document.ts'
import type { Phrase } from './draft.ts'
import { Video } from './video.ts'
import { done } from './commands.ts'
import { endOf, goesAlong, LONGEST } from './document.ts'
import { draft } from './draft.ts'
import { saidOf } from './hearing.ts'
import { GAP, linesIn, matched, nameOfFile, spanOf, withLines, withVoice } from './lines.ts'
import { chances } from './sample.ts'
import { languageOf, linesOf } from './speech.ts'

export interface TakenLines {
  /** Lines there were not before, and those that got another voice, by their ids. */
  added: string[]
  again: string[]
  /** How many there were already, just so. */
  same: number
  /** What could not be taken in, by its file's name, and why. */
  lost: { name: string, why: string }[]
  /** How many there was no room for. */
  over: number
}

type More = { by?: By, read?: number }

/** By number where there are numbers: line 2 before line 10. */
const inOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Which language most of `texts` are in. */
function languageAmong(texts: readonly string[]) {
  const all = texts.map(languageOf)
  return (['ja', 'zh', 'en'] as const).map(language => ({ language, many: all.filter(one => one === language).length })).sort((a, b) => b.many - a.many)[0].language
}

/** What has the dialogue be in the language of `texts`, where nothing was said in it before. */
export function languageStep(film: Film, texts: readonly string[], own: Step[] = []): Step[] {
  if (texts.length === 0 || linesIn(film).some(({ text }) => text)) return own
  const { action } = own.length > 0 ? done(film, own, 'hand') : film
  const language = languageAmong(texts)
  return language === action!.lines!.language ? own : [{ do: 'film', set: { action: { ...action!, lines: { ...action!.lines!, language } } } }]
}

/** What sets `set` of how the lines are read. */
const setStep = ({ action }: Film, set: Partial<Lines>): Step[] => (Object.keys(set).length === 0 ? [] : [{ do: 'film', set: { action: { ...action!, lines: { ...action!.lines!, ...set } } } }])

/** Sets how the lines are read. */
export function readLinesAs(bench: Bench, set: Partial<Lines>, more: More = {}): void {
  bench.perform(setStep(opened(bench).store.film, set), 'words', more)
}

function opened(bench: Bench): { store: FilmStore, still: () => void } {
  const { store } = bench.state
  if (!store?.film.action?.lines) throw new Error('no film is open')
  return { store, still: () => { if (bench.state.store !== store) throw new Error('the film was closed') } }
}

/**
 * Takes in the voices `files`, a line for each, in the order of their names, all as one step. One called as a line
 * there is replaces its voice, unless it is the same one. What cannot be taken in is told of, and the others are.
 */
export async function takeLines(bench: Bench, files: readonly { path: string, text?: string, given?: boolean }[], more: More = {}): Promise<TakenLines> {
  const { store, still } = opened(bench)
  if (bench.state.going) throw new Error('lines-busy')
  const taken: TakenLines = { added: [], again: [], same: 0, lost: [], over: 0 }
  const fileOf = (path: string) => path.split(/[\\/]/).pop()!
  const sorted = [...files].sort((a, b) => inOrder.compare(fileOf(a.path), fileOf(b.path)) || (a.path < b.path ? -1 : 1))
  const voices: { name: string, media: Omit<Media, 'beats'>, sound: AudioBuffer, text?: string, given?: boolean }[] = []
  const names = new Set<string>()
  const had = new Set(linesIn(store.film).map(({ name }) => name?.toLowerCase()))
  /** What is left for new ones, seconds. */
  let room = LONGEST - store.film.seconds
  try {
    for (const [index, { path, text, given }] of sorted.entries()) {
      if (room <= 0 && !had.has(nameOfFile(path).toLowerCase())) {
        taken.over += 1
        continue
      }
      bench.put({ going: { at: index + 1, of: sorted.length } })
      try {
        const kept = await bench.host.importMedia(path)
        if (kept.kind !== 'sound') throw new Error('not-a-sound')
        const sound = await bench.decode(kept).catch(() => null)
        if (sound instanceof Video) sound.dispose()
        if (!(sound instanceof AudioBuffer)) throw new Error('not-a-sound')
        if (sound.duration > LONGEST) throw new Error('too-long')
        // Two in one go that differ by their endings, or by where they are, are two lines.
        const plain = nameOfFile(kept.name)
        let name = plain
        for (let n = 2; names.has(name.toLowerCase()); n += 1) name = `${plain}-${n}`
        names.add(name.toLowerCase())
        if (!had.has(name.toLowerCase())) room -= sound.duration + GAP
        const said = text?.replace(/\s*\n\s*/g, ' ').trim().slice(0, 2000)
        voices.push({ name, media: { ...kept, seconds: Math.round(sound.duration * 1000) / 1000 }, sound, ...(said ? { text: said, given } : {}) })
      } catch (error) {
        taken.lost.push({ name: fileOf(path), why: error instanceof Error ? error.message : String(error) })
      }
      still()
    }
  } finally {
    bench.put({ going: null })
  }

  let { film } = store
  const steps: Step[] = []
  const put = (some: Step[]) => {
    film = done(film, some, 'hand')
    steps.push(...some)
  }
  put(languageStep(film, voices.flatMap(({ text }) => text ?? [])))
  const ids = new Map(Object.entries(film.media).map(([id, { hash }]) => [hash, id]))
  const fresh: { media: string, seconds: number, name: string, file: string, text?: string }[] = []
  const mediaOf = ({ media, sound }: (typeof voices)[number]) => {
    let id = ids.get(media.hash)
    if (!id) {
      id = bench.newMedia()
      ids.set(media.hash, id)
      put([{ do: 'media', id, media }])
    }
    bench.keep(id, sound)
    return id
  }
  const again: string[] = []
  const known = new Map(linesIn(film).map(line => [line.name?.toLowerCase(), line.id]))
  for (const voice of voices) {
    const { name, media: { hash, seconds }, text, given } = voice
    const line = linesIn(film).find(({ id }) => id === known.get(name.toLowerCase()))
    // What the file beside it said already is not said again: it may have been put right here since.
    // Nor is what whoever puts it in says themselves held against that file.
    const news = given ? (text === line?.text ? {} : { text }) : text && text !== line?.told ? { text, told: text } : {}
    if (!line) {
      fresh.push({ media: mediaOf(voice), seconds: seconds!, name, file: voice.media.name, text })
    } else if (film.media[line.media!].hash === hash) {
      const other = 'text' in news && news.text !== line.text
      if ('text' in news) put([{ do: 'change', id: line.id, set: news }])
      if (other) again.push(line.id)
      else taken.same += 1
    } else {
      const longer = seconds! - line.duration
      if (film.seconds + longer > LONGEST) {
        taken.over += 1
        continue
      }
      put(withVoice(film, line, mediaOf(voice), seconds!, { file: voice.media.name, ...news }))
      again.push(line.id)
    }
  }
  while (fresh.length > 0 && withLines(film, fresh).seconds > LONGEST) {
    fresh.pop()
    taken.over += 1
  }
  const before = new Set(film.segments.map(({ id }) => id))
  put(withLines(film, fresh).steps)
  if (steps.length > 0) bench.perform(steps, 'voice', more)
  const missing = bench.state.missing.filter(id => !bench.sounds.has(id))
  if (missing.length !== bench.state.missing.length) bench.put({ missing })
  return { ...taken, again, added: linesIn(store.film).filter(({ id }) => !before.has(id)).map(({ id }) => id) }
}

/** What is said in a line, on one row. */
export const oneRow = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim()

/** Puts what is said in line `id`; nothing when that is empty. Gives whether it is another than before. */
export function sayLine(bench: Bench, id: string, text: string, more: More = {}): boolean {
  const { store } = opened(bench)
  const line = linesIn(store.film).find(each => each.id === id)
  const said = oneRow(text)
  if (!line || said === (line.text ?? '')) return false
  bench.perform([...languageStep(store.film, said ? [said] : []), { do: 'change', id, set: { text: said || undefined } }], 'words', more)
  return true
}

/** Puts what a table, or plain rows, say for the lines; gives which are other than before, how many rows went to a line and how many name none. */
export function sayAll(bench: Bench, table: string, more: More = {}, set: Partial<Lines> = {}): { changed: string[], many: number, astray: number } {
  const { store } = opened(bench)
  const lines = linesIn(store.film)
  const found = matched(table, lines.map(({ name, id }) => name ?? id))
  if (!found) throw new Error('table-astray')
  const changed = lines.filter(({ name, id, text }) => { const said = found.texts.get(name ?? id); return said !== undefined && said !== (text ?? '') })
  const own = setStep(store.film, set)
  const steps = [...(set.language ? own : [...languageStep(store.film, [...found.texts.values()], own)]), ...changed.map(({ name, id }): Step => ({ do: 'change', id, set: { text: found.texts.get(name ?? id)! } }))]
  if (steps.length > 0) bench.perform(steps, 'words', more)
  return { changed: changed.map(({ id }) => id), many: found.texts.size, astray: found.astray }
}

interface HeardLine { mouth: Asked[], phrases: Phrase[], byWords: boolean }
/** What was heard in a voice, by what is said in it: listened to once. */
const known = new WeakMap<AudioBuffer, Map<string, HeardLine>>()

async function hear(bench: Bench, film: Film, line: Segment): Promise<HeardLine> {
  const lines = line.text ? linesOf(line.text).map(({ text }) => ({ text })) : []
  const words = lines.length > 0 ? await saidOf(bench.host, film.action!.lines!, lines) : null
  const said = words?.said.some(({ sound }) => sound !== '_') ? words.said : null
  const sound = bench.sounds.get(line.media!)!
  const key = JSON.stringify([line.duration, line.into, said])
  let all = known.get(sound)
  if (!all) known.set(sound, all = new Map())
  let heard = all.get(key)
  if (!heard) {
    const alone = { ...film, id: `${film.id} ${line.id}`, seconds: line.duration, segments: [{ ...line, start: 0 }] }
    const told = await bench.hearing.hear(alone, bench.sounds, { said, lines, mouth: true, captions: false })
    all.set(key, heard = { mouth: told?.mouth ?? [], phrases: told?.phrases ?? [], byWords: said !== null })
  }
  return heard
}

/** An eye is not left open for longer than this in a line, seconds. */
const OPEN = 3.6
/** What an action has none of by itself: `moves` with a blink wherever there was none for long. */
function withBlinks(moves: readonly Asked[], seconds: number, chance: () => number): Asked[] {
  const shut = moves.filter(({ kind }) => kind === 'blink' || kind === 'shut' || kind === 'open').map(({ start, duration }) => ({ start, end: start + duration })).sort((a, b) => a.start - b.start)
  const own: Asked[] = []
  let last = 0
  for (const next of [...shut, { start: seconds, end: seconds }]) {
    while (next.start - last > OPEN) {
      last += 1.8 + 1.4 * chance()
      own.push({ row: 'her', part: 'face', kind: 'blink', start: last, duration: 0.2 })
    }
    last = next.end
  }
  return [...moves, ...own]
}

/** A number for `name`, so that what she does in a line does not hang on which others there are. */
const seedOf = (name: string) => [...name].reduce((sum, one) => (Math.imul(sum, 31) + one.codePointAt(0)!) >>> 0, 7) % 100003

/** As Bench.fit does for a film, for each line by itself; those that `from`, `to` and `lines` leave are as they were. `go`: throws when it is not wanted any more. */
export async function fitLines(bench: Bench, store: FilmStore, go: () => void, { whole, mouth = true, settings: wanted, by, from = 0, to = Infinity, lines: only }: Parameters<Bench['fit']>[0]): Promise<Fitted> {
  const { film } = store
  const asked = linesIn(film).filter(line => (!only || only.includes(line.id)) && endOf(line) > from && line.start < to)
  if (asked.length === 0) throw new Error('no-lines')
  if (asked.some(({ media }) => bench.state.missing.includes(media!))) throw new Error('media-lost')
  const heard = new Map<Segment, HeardLine>()
  try {
    for (const [index, line] of asked.entries()) {
      bench.put({ going: { at: index + 1, of: asked.length } })
      heard.set(line, await hear(bench, film, line))
      go()
    }
  } finally {
    bench.put({ going: null })
  }
  const now = store.film
  const settings = wanted ?? now.draft ?? { lively: 1, take: 0 }
  const gestures = bench.state.her?.gestures ?? { L: [], R: [] }
  const steps: Step[] = whole && wanted ? [{ do: 'film', set: { draft: wanted } }] : []
  let shapes = 0
  for (const line of linesIn(now)) {
    const was = asked.find(({ id }) => id === line.id)
    // Heard otherwise meanwhile: it is listened to again for that.
    if (!was || was.media !== line.media || was.duration !== line.duration) continue
    const { mouth: row, phrases } = heard.get(was)!
    const { from, to } = spanOf(now, line)
    const own = now.segments.filter(each => each.row !== 'sound' && each.start >= from && each.start < to && (each.locked || each.source !== 'auto'))
    const there = (each: Asked): Asked => ({ ...each, start: each.start + line.start })
    const clear = (each: Asked, other: Segment, by: number) => each.start + each.duration <= other.start + by || each.start >= endOf(other) - by
    // What is said put right meanwhile: the mouth is fitted to that by whoever did; she moves all the same.
    if (mouth && (was.text === line.text || !now.segments.some(({ row, start }) => row === 'mouth' && start >= from && start < to))) {
      const free = row.map(there).filter(each => own.every(other => other.row !== 'mouth' || clear(each, other, 0.01)))
      shapes += free.length
      steps.push({ do: 'redo', rows: ['mouth'], segments: free, from, to, all: true })
    }
    if (whole) {
      const seed = now.seed + settings.take * 7919 + seedOf(line.name ?? line.id)
      const moves = withBlinks(draft(phrases, { seconds: line.duration, seed, lively: settings.lively, gestures }), line.duration, chances(seed + 53))
      const free = moves.filter(({ start }) => start < line.duration - 0.1).map(there).filter(each => own.every(other => other.part !== each.part || goesAlong(other) || clear(each, other, 0)))
      steps.push({ do: 'redo', rows: ['her'], segments: free, from, to, all: true })
    }
  }
  bench.perform(steps, whole ? 'draft' : 'mouth', { by, auto: true })
  const all = [...heard.values()]
  return { mouth: shapes, byWords: all.every(({ byWords }) => byWords), musicOnly: false, shots: 0, captions: 0, unsaid: all.filter(({ byWords }) => !byWords).length }
}
