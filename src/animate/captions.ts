// The words that are seen: how they are laid out and drawn over the picture, and when each line is
// there. One place, size and look for the whole film; what is said is its segments on the row `caption`.

import type { Asked } from './commands.ts'
import type { Captions, Film, Segment, Words } from './document.ts'
import type { Line } from './speech.ts'
import { endOf } from './document.ts'
import { languageOf } from './speech.ts'

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type Language = Words['language']

const FONTS: Record<Captions['font'], Record<Language, string>> = {
  sans: {
    ja: '"Hiragino Sans", "Yu Gothic UI", "Noto Sans CJK JP", "Noto Sans JP", sans-serif',
    zh: '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif',
    en: '-apple-system, "Segoe UI", "Noto Sans", sans-serif',
  },
  serif: {
    ja: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Noto Serif JP", serif',
    zh: '"Songti SC", "SimSun", "Noto Serif CJK SC", "Noto Serif SC", serif',
    en: 'Georgia, "Noto Serif", serif',
  },
}
/** What it means in another language, by the size of what is said. */
const UNDER = 0.62
/** From one row to the next, and how thick an outline is, by the size. */
const LEADING = 1.32
const EDGE = 0.15
/** Kept free around, by the frame's shorter side. */
const MARGIN = 0.05
/** How long it takes to come and to go, seconds, when it does not say. */
export const CAPTION_FADE = 0.12

/** A row of a caption, in the frame's pixels: `x` its left, `y` its middle. */
interface Row { text: string, x: number, y: number, font: string, size: number }
export interface Laid { x: number, y: number, width: number, height: number, rows: Row[] }

/** How wide `text` is in `font`. */
export type Measure = (text: string, font: string) => number
export const measureOn = (context: Context): Measure => (text, font) => {
  context.font = font
  return context.measureText(text).width
}

const words = new Map<Language, Intl.Segmenter>()
/** What is not parted at a row's end: a word with the marks and little words after it, and an opening mark with what it opens. */
function pieces(text: string, language: Language): string[] {
  let cut = words.get(language)
  if (!cut) words.set(language, cut = new Intl.Segmenter(language, { granularity: 'word' }))
  const found: string[] = []
  for (const { segment } of cut.segment(text)) {
    const last = found.at(-1)
    const joins = /^[\s\p{Pe}\p{Pf}\p{Po}ーぁぃぅぇぉっゃゅょァィゥェォッャュョ～〜!?…]/u.test(segment) || (language === 'ja' && /^\p{sc=Hiragana}{1,2}$/u.test(segment))
    if (last !== undefined && (joins || /[\p{Ps}\p{Pi}]$/u.test(last))) found[found.length - 1] = last + segment
    else found.push(segment)
  }
  return found
}

/** How much worse a row that ends within a phrase is, by how uneven rows are. */
const BROKEN = 0.15

/** `text` on as few rows as go in `width`: as even as they can be, and parted after a mark sooner than within a phrase. */
function wrapped(text: string, width: number, language: Language, wide: (text: string) => number): string[] {
  const whole = wide(text)
  if (whole <= width) return [text]
  // A word too long for a row goes on in the next.
  const parts = pieces(text, language).flatMap(piece => (wide(piece.trimEnd()) <= width ? [piece] : [...piece]))
  const row = (from: number, to: number) => parts.slice(from, to).join('').trim()
  /** Best from each place on, on so many rows: how bad it is, and where its first row ends. */
  let best: ({ cost: number, ends: number[] } | null)[] = Array.from({ length: parts.length + 1 }, (_, at) => (at === parts.length ? { cost: 0, ends: [] } : null))
  const wides = new Map<number, number>()
  const measured = (from: number, to: number) => {
    const key = from * 1000 + to
    let found = wides.get(key)
    if (found === undefined) wides.set(key, found = wide(row(from, to)))
    return found
  }
  for (let count = 1; count <= parts.length; count += 1) {
    const even = whole / Math.max(count, Math.ceil(whole / width))
    best = best.map((_, from) => {
      let least: (typeof best)[number] = null
      for (let to = from + 1; to <= parts.length; to += 1) {
        const long = measured(from, to)
        if (long > width) break
        const rest = best[to]
        if (!rest) continue
        const cost = rest.cost + ((long - even) / even) ** 2 + (to === parts.length || /[\p{P}]\s*$/u.test(parts[to - 1]) ? 0 : BROKEN)
        if (!least || cost < least.cost) least = { cost, ends: [to, ...rest.ends] }
      }
      return least
    })
    const found = best[0]
    if (found) return found.ends.map((to, index) => row(found.ends[index - 1] ?? 0, to)).filter(row => row !== '')
  }
  return [text]
}

/** What language a caption is in: kanji alone are read as the film's words are. */
const spokenIn = (film: Pick<Film, 'words'>, text: string): Language => {
  const own = languageOf(text)
  return own === 'zh' && film.words ? (film.words.language === 'ja' ? 'ja' : 'zh') : own
}

/** Where a caption stands in the frame, row by row. */
export function layOut(film: Pick<Film, 'frame' | 'words'>, look: Captions, { text = '', under }: Pick<Segment, 'text' | 'under'>, measure: Measure): Laid {
  const { width, height } = film.frame
  const margin = MARGIN * Math.min(width, height)
  const rows: (Row & { width: number, high: number })[] = []
  let high = 0
  for (const [said, share] of [[text, 1], [under ?? '', UNDER]] as const) {
    if (said.trim() === '') continue
    const size = look.size * Math.min(width, height) * share
    const language = share === 1 ? spokenIn(film, said) : languageOf(said)
    const font = `${look.font === 'sans' ? 600 : 700} ${Math.round(size * 100) / 100}px ${FONTS[look.font][language]}`
    for (const line of said.split('\n')) {
      for (const row of line.trim() === '' ? [] : wrapped(line.trim(), width - 2 * margin, language, text => measure(text, font))) {
        rows.push({ text: row, font, size, x: 0, y: high + size * LEADING / 2, width: measure(row, font), high: size * LEADING })
        high += size * LEADING
      }
    }
  }
  const wide = Math.max(0, ...rows.map(({ width }) => width))
  // As a share of the room there is, so that it stays in the frame however long it is.
  const [x, y] = [margin + (width - 2 * margin - wide) * look.x, margin + (height - 2 * margin - high) * look.y]
  const share = look.x < 0.25 ? 0 : look.x > 0.75 ? 1 : 0.5
  return { x, y, width: wide, height: high, rows: rows.map(({ width, high: _, ...row }) => ({ ...row, x: x + (wide - width) * share, y: y + row.y })) }
}

/** Where on `look`'s way a caption `laid` out is, put so far on. */
export function movedTo(film: Pick<Film, 'frame'>, look: Captions, laid: Laid, by: { x: number, y: number }): Pick<Captions, 'x' | 'y'> {
  const { width, height } = film.frame
  const margin = MARGIN * Math.min(width, height)
  const way = (now: number, room: number, by: number) => (room < 1 ? now : Math.round(Math.max(0, Math.min(1, now + by / room)) * 1000) / 1000)
  const x = way(look.x, width - 2 * margin - laid.width, by.x)
  return { x: Math.abs(x - 0.5) < 0.03 ? 0.5 : x, y: way(look.y, height - 2 * margin - laid.height, by.y) }
}

/** The caption seen at `time`: of two at once the later. */
export function captionAt(film: Pick<Film, 'segments'>, time: number): Segment | null {
  let seen: Segment | null = null
  for (const segment of film.segments) if (segment.row === 'caption' && time >= segment.start && time < endOf(segment) && (!seen || segment.start >= seen.start)) seen = segment
  return seen
}

const kept = new Map<string, Laid>()
/** As `layOut`, kept for the next frame. */
export function laidOn(context: Context, film: Film, { text, under }: Segment): Laid | null {
  if (!film.captions) return null
  const { size, x, y, font } = film.captions
  const key = JSON.stringify([text, under, size, x, y, font, film.frame.width, film.frame.height, film.words?.language])
  let laid = kept.get(key)
  if (!laid) {
    if (kept.size > 300) kept.clear()
    kept.set(key, laid = layOut(film, film.captions, { text, under }, measureOn(context)))
  }
  return laid
}

/** Whether a colour is nearer white than black. */
function isLight(colour: string): boolean {
  const [red, green, blue] = [1, 3, 5].map(at => Number.parseInt(colour.slice(at, at + 2), 16))
  return 0.299 * red + 0.587 * green + 0.114 * blue > 140
}

/** How much of a caption is seen at `time`. One that is there from the film's beginning does not come. */
function shareOf(segment: Segment, time: number): number {
  const [into, out] = [segment.start < 0.001 && segment.fadeIn === undefined ? 0 : segment.fadeIn ?? CAPTION_FADE, segment.fadeOut ?? CAPTION_FADE]
  return Math.max(0, Math.min(1, into > 0 ? (time - segment.start) / into : 1, out > 0 ? (endOf(segment) - time) / out : 1))
}

/** What a caption that comes or goes is drawn on first: seen through in parts, its letters would show their edges. */
let layer: OffscreenCanvasRenderingContext2D | null = null

/** Draws the caption there is at `time` over the picture; `context` is in the frame's pixels. */
export function drawCaption(context: Context, film: Film, time: number): void {
  const segment = captionAt(film, time)
  const laid = segment && laidOn(context, film, segment)
  if (!laid) return
  const share = shareOf(segment, time)
  if (share <= 0) return
  if (share >= 1) return letters(context, film, laid)
  const { width, height } = context.canvas
  layer ??= new OffscreenCanvas(width, height).getContext('2d')!
  if (layer.canvas.width !== width || layer.canvas.height !== height) Object.assign(layer.canvas, { width, height })
  layer.setTransform(1, 0, 0, 1, 0, 0)
  layer.clearRect(0, 0, width, height)
  layer.setTransform(width / film.frame.width, 0, 0, height / film.frame.height, 0, 0)
  letters(layer, film, laid)
  context.save()
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalAlpha = share
  context.drawImage(layer.canvas, 0, 0)
  context.restore()
}

function letters(context: Context, film: Film, laid: Laid): void {
  const { colour, edge } = film.captions!
  const light = isLight(colour)
  context.save()
  context.textBaseline = 'middle'
  context.textAlign = 'left'
  if (edge === 'outline') {
    context.lineJoin = 'round'
    context.strokeStyle = light ? '#1b1b20' : '#ffffff'
    for (const { text, x, y, font, size } of laid.rows) {
      context.font = font
      context.lineWidth = size * EDGE * 2
      context.strokeText(text, x, y)
    }
  }
  context.fillStyle = colour
  // A shadow is as large as it says on whatever canvas.
  const scale = context.canvas.height / film.frame.height
  for (const { text, x, y, font, size } of laid.rows) {
    context.font = font
    if (edge === 'shadow') {
      context.shadowColor = light ? 'rgb(0 0 0 / 0.75)' : 'rgb(255 255 255 / 0.85)'
      context.shadowBlur = size * 0.22 * scale
      context.shadowOffsetY = size * 0.04 * scale
      context.fillText(text, x, y)
    }
    context.fillText(text, x, y)
  }
  context.restore()
}

/** When a line of the words is heard. */
export interface LineHeard { line: number, start: number, end: number }

/** It is there so long before it is heard and after, seconds; two nearer than JOIN meet; none is shorter than LEAST where there is room. */
const [LEAD, STAY, JOIN, LEAST] = [0.1, 0.4, 0.4, 0.8]
/** One that is only known to begin stays no longer. */
const LONG = 8

/** A caption for each of `lines`: when they say themselves, else when they are `heard`. One with the time of the one before says the same in another language. */
export function captionsOf(lines: readonly Line[], heard: readonly LineHeard[], seconds: number): Asked[] {
  const when = new Map(heard.map(each => [each.line, each]))
  interface Found { text: string, under?: string, start: number, end: number | null, until?: number }
  const found: Found[] = []
  /** The last with a time of its own. */
  let first: Found | null = null
  for (const [index, { text, at, until }] of lines.entries()) {
    if (at !== undefined && first?.start === at) {
      first.under = [first.under, text].filter(Boolean).join('\n')
      continue
    }
    const told = when.get(index)
    if (at === undefined && !told) continue
    const caption: Found = { text, start: at ?? Math.max(0, told!.start - LEAD), end: told ? told.end + STAY : null, until }
    found.push(caption)
    if (at !== undefined) first = caption
  }
  found.sort((a, b) => a.start - b.start)
  return found.flatMap(({ text, under, start, end, until }, index) => {
    const next = Math.min(seconds, found[index + 1]?.start ?? seconds)
    let to = until ?? Math.max(end ?? start + LONG, start + LEAST)
    if (until === undefined && next - to < JOIN && next < seconds) to = next
    to = Math.min(to, next)
    return to - start < 0.1 ? [] : [{ row: 'caption' as const, kind: 'line', start, duration: to - start, text, ...(under ? { under } : {}) }]
  })
}

/** `text` in two, about `share` of the way, between words where it can be; null when there is nothing to part. */
export function parted(text: string, share: number): [string, string] | null {
  const all = pieces(text, languageOf(text))
  const cuts = all.length > 1 ? all.slice(0, -1).map((_, index) => all.slice(0, index + 1).join('')) : [...text].slice(0, -1).map((_, index) => [...text].slice(0, index + 1).join(''))
  if (cuts.length === 0) return null
  const wanted = text.length * share
  const first = cuts.reduce((near, each) => (Math.abs(each.length - wanted) < Math.abs(near.length - wanted) ? each : near))
  const two: [string, string] = [first.trim(), text.slice(first.length).trim()]
  return two[0] && two[1] ? two : null
}
