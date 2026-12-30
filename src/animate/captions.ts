// The words that are seen: how they are laid out and drawn over the picture, and when each line is
// there. One place, size and look for the whole film; what is said is its segments on the row `caption`.

import type { Asked } from './commands.ts'
import type { Captions, Film, Look, Segment, Words } from './document.ts'
import type { Line } from './speech.ts'
import type { Box } from './camera.ts'
import type { Letter } from '../scenes/sense.js'
import { lettersIn } from '../scenes/type.js'
import { filmOf } from './cast.ts'
import { facesIn, headsIn, isPassing, knownOf } from './aside.ts'
import { layOutArranged } from './arranged.ts'
import { endOf, isArranged, MOST_LETTERS } from './document.ts'
import { languageOf } from './speech.ts'
import { kanaHeard, letterTimes, weightsOf } from './sung.ts'

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type Language = Words['language']

const FONTS: Record<'sans' | 'serif', Record<Language, string>> = {
  sans: {
    ja: '"Hiragino Sans", "Yu Gothic UI", "Noto Sans CJK JP", "Noto Sans JP", sans-serif',
    zh: '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif',
    ko: '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans CJK KR", "Noto Sans KR", sans-serif',
    en: '-apple-system, "Segoe UI", "Noto Sans", system-ui, sans-serif',
  },
  serif: {
    ja: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Noto Serif JP", serif',
    zh: '"Songti SC", "SimSun", "Noto Serif CJK SC", "Noto Serif SC", serif',
    ko: '"AppleMyungjo", "Batang", "Noto Serif CJK KR", "Noto Serif KR", serif',
    en: 'Georgia, "Noto Serif", serif',
  },
}
/** What it means in another language, by the size of what is said. */
export const UNDER = 0.62
/** From one row to the next, and how thick an outline is, by the size. */
export const LEADING = 1.32
const EDGE = 0.15
/** Kept free around, by the frame's shorter side. */
export const MARGIN = 0.05
/** How long it takes to come and to go, seconds, when it does not say. */
export const CAPTION_FADE = 0.12

/** What a look's font is, so many pixels high. */
export function fontOf({ font, weight }: Pick<Look, 'font' | 'weight'>, size: number, language: Language): string {
  const own = font === 'sans' || font === 'serif' ? FONTS[font][language] : `"${font}", ${FONTS.sans[language]}`
  return `${weight ?? (font === 'serif' ? 700 : 600)} ${Math.round(size * 100) / 100}px ${own}`
}

/** Letters after each other, in pixels: `x` their left, `y` their middle, `spacing` how much farther apart than usual; `turned`: with the column they are in, about their middle; `under`: what it means in another language; `alpha`: how much of them is seen, all when it is not said. */
export interface Letters { text: string, x: number, y: number, width: number, font: string, size: number, spacing: number, turned?: boolean, under?: boolean, alpha?: number }
/** `columns`: where it is written down them, what each is as a whole. */
export interface Laid { x: number, y: number, width: number, height: number, rows: Letters[], columns?: Box[], /** How far (px) `y` takes it from 0 to 1, where that is not all the frame leaves. */ way?: number, /** How far (px) down it was put for those it is seen with. */ off?: number }

/** How wide `text` is in `font`. */
export type Measure = (text: string, font: string) => number
export const measureOn = (context: Context): Measure => (text, font) => {
  context.font = font
  return context.measureText(text).width
}

let marks: Intl.Segmenter | null = null
/** What is one letter to whoever reads it. */
export const lettersOf = (text: string) => [...(marks ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })).segment(text)].map(({ segment }) => segment)
/** How wide `text` is with `spacing` between its letters: each by itself then, as they are drawn. */
export const wideOf = (text: string, font: string, spacing: number, measure: Measure): number => {
  if (spacing === 0) return measure(text, font)
  const letters = lettersOf(text)
  return Math.max(0, letters.reduce((sum, letter) => sum + measure(letter, font), 0) + spacing * (letters.length - 1))
}

const words = new Map<Language, Intl.Segmenter>()
/** A mark that opens: a straight one does after a space. */
const OPENS = /(?:[\p{Ps}\p{Pi}¿¡]|(?:^|\s)["'])$/u
/** What is not parted at a row's end: a word with the marks and, for `little`, the little words after it, and an opening mark with what it opens. */
function pieces(text: string, language: Language, little = true): string[] {
  let cut = words.get(language)
  if (!cut) words.set(language, cut = new Intl.Segmenter(language, { granularity: 'word' }))
  const found: string[] = []
  for (const { segment } of cut.segment(text)) {
    const last = found.at(-1)
    const opens = /^[¿¡]/.test(segment) || (/^["']/.test(segment) && (last === undefined || /\s$/.test(last)))
    const joins = !opens && /^[\s\p{Pe}\p{Pf}\p{Po}ーぁぃぅぇぉっゃゅょァィゥェォッャュョ～〜!?…]/u.test(segment) || (little && language === 'ja' && /^\p{sc=Hiragana}{1,2}$/u.test(segment))
    if (last !== undefined && (joins || OPENS.test(last))) found[found.length - 1] = last + segment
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
  const fits = (piece: string) => wide(piece.trimEnd()) <= width
  // A word too long for a row goes on in the next.
  const parts = pieces(text, language).flatMap(piece => (fits(piece) ? [piece] : pieces(piece, language, false).flatMap(word => (fits(word) ? [word] : [...word]))))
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
export const spokenIn = (film: Pick<Film, 'words'>, text: string): Language => {
  const own = languageOf(text)
  return own === 'zh' && film.words ? (film.words.language === 'en' ? 'zh' : film.words.language) : own
}

/** Where a caption stands in the frame, row by row. */
export function layOut(film: Pick<Film, 'frame' | 'words'>, look: Captions, { text = '', under }: Pick<Segment, 'text' | 'under'>, measure: Measure): Laid {
  const { width, height } = film.frame
  const margin = MARGIN * Math.min(width, height)
  const rows: Letters[] = []
  let high = 0
  for (const [said, share] of [[text, 1], [under ?? '', UNDER]] as const) {
    if (said.trim() === '') continue
    const size = look.size * Math.min(width, height) * share
    const language = share === 1 ? spokenIn(film, said) : languageOf(said)
    const [font, spacing] = [fontOf(look, size, language), (look.spacing ?? 0) * size]
    const wide = (text: string) => wideOf(text, font, spacing, measure)
    for (const line of said.split('\n')) {
      for (const row of line.trim() === '' ? [] : wrapped(line.trim(), width - 2 * margin, language, wide)) {
        rows.push({ text: row, font, size, spacing, x: 0, y: high + size * LEADING / 2, width: wide(row), ...(share === 1 ? {} : { under: true }) })
        high += size * LEADING
      }
    }
  }
  const wide = Math.max(0, ...rows.map(({ width }) => width))
  // As a share of the room there is, so that it stays in the frame however long it is.
  const [x, y] = [margin + (width - 2 * margin - wide) * look.x, margin + (height - 2 * margin - high) * look.y]
  const share = look.x < 0.25 ? 0 : look.x > 0.75 ? 1 : 0.5
  return { x, y, width: wide, height: high, rows: rows.map(row => ({ ...row, x: x + (wide - row.width) * share, y: y + row.y })) }
}

/** Where on `look`'s way a caption `laid` out is, put so far on. */
export function movedTo(film: Pick<Film, 'frame'>, look: Captions, laid: Laid, by: { x: number, y: number }): Pick<Captions, 'x' | 'y' | 'aside'> {
  const { width, height } = film.frame
  const margin = MARGIN * Math.min(width, height)
  const way = (now: number, room: number, by: number) => (room < 1 ? now : Math.round(Math.max(0, Math.min(1, now + by / room)) * 1000) / 1000)
  const room = width - 2 * margin - laid.width
  // From where it is seen, which may be beside a face; put by hand they stay there.
  const tall = height - 2 * margin - laid.height
  if (laid.way !== undefined) return { x: look.x, y: way(look.y, laid.way, by.y), ...(look.aside ? { aside: false } : {}) }
  // One that fills its row has nowhere to go to the side: the shorter ones, which are not seen now, would go far by it.
  const x = room < width * 0.2 ? look.x : way(look.x, room, by.x)
  return { x: Math.abs(x - 0.5) * room < Math.min(width, height) * 0.04 && room >= width * 0.2 ? 0.5 : x, y: way(tall < 1 ? look.y : (laid.y - (laid.off ?? 0) - margin) / tall, tall, by.y), ...(look.aside ? { aside: false } : {}) }
}

/** Two that are there together no longer than this (s) follow each other: the later is seen alone. */
export const TOGETHER = 0.3
const togetherFor = (a: Segment, b: Segment) => Math.min(endOf(a), endOf(b)) - Math.max(a.start, b.start)

/** The captions seen at `time`, the later over the earlier. */
export function captionsAt(film: Pick<Film, 'segments' | 'captions'>, time: number): Segment[] {
  const seen = film.segments.filter(segment => segment.row === 'caption' && time >= segment.start && time < endOf(segment))
  if (seen.length < 2) return seen
  seen.sort((a, b) => a.start - b.start)
  return seen.filter((one, index) => isArranged(film, one) || !seen.some((other, at) => at > index && !isArranged(film, other) && togetherFor(one, other) <= TOGETHER))
}

/** How `segment` looks, and where it is to be: as all captions are, but for what is its own. One put somewhere itself stays there. */
export function lookOf(film: Pick<Film, 'captions'>, { look }: Pick<Segment, 'look'>): Captions {
  const all = film.captions!
  return look ? { ...all, ...(isPlaced({ look }) ? { aside: false } : {}), ...look } : all
}
const isPlaced = ({ look }: Pick<Segment, 'look'>) => look?.x !== undefined || look?.y !== undefined

const kept = new Map<string, Laid>()
function laidAt(context: Context, film: Film, look: Captions, segment: Segment, y: number): Laid {
  const { text } = segment
  // Where that has a place of its own it is not under what is said.
  const under = film.captions?.below ? undefined : segment.under
  const arranged = isArranged({ captions: look }, {})
  const head = arranged && look.arrange === 'sides' ? headsIn(film, ...spanOf(film, segment, homeOf(film, segment))) : null
  const key = JSON.stringify([text, under, look.arrange, look.vertical, head, look.size, look.x, y, look.font, look.weight, look.spacing, film.frame.width, film.frame.height, film.words?.language])
  let laid = kept.get(key)
  if (!laid) {
    if (kept.size > 300) kept.clear()
    kept.set(key, laid = arranged ? layOutArranged(film, { ...look, y }, { text, under }, measureOn(context), head) : layOut(film, { ...look, y }, { text, under }, measureOn(context)))
  }
  return laid
}

const besides = new WeakMap<Film, { known: string, by: Map<string, Laid>, plain: Segment[] }>()
/**
 * As `layOut`, kept for the next frame. Where captions keep off faces and this one would lie over one, it is as near as
 * it can be to where it was to be; seen with another it is beside that, and stays there when the other is gone.
 */
export function laidOn(context: Context, film: Film, segment: Segment): Laid | null {
  const own = laidAlone(context, film, segment)
  // One with a place of its own stays there, and one that is empty, as while it is written, is in no one's way.
  if (!own || own.height === 0 || isPlaced(segment) || isArranged(film, segment)) return own
  const known = knownOf(film)
  let kept = besides.get(film)
  if (kept?.known !== known) {
    // Those put somewhere are there before any that make way; the rest in the order they come.
    const plain = film.segments.filter(each => each.row === 'caption' && !isArranged(film, each)).sort((a, b) => Number(isPlaced(b)) - Number(isPlaced(a)) || a.start - b.start)
    besides.set(film, kept = { known, by: new Map(), plain })
  }
  const { by, plain } = kept
  if (by.has(segment.id)) return by.get(segment.id)!
  // Where it goes hangs on those before it, and where they go on those before them: the first of them first.
  const at = plain.findIndex(({ id }) => id === segment.id)
  if (at < 0) return own
  const chain = [at]
  let from = segment.start
  for (let index = at - 1; index >= 0 && !isPlaced(plain[index]); index -= 1) {
    if (endOf(plain[index]) - from <= TOGETHER) continue
    chain.push(index)
    from = plain[index].start
  }
  for (const index of chain.reverse()) {
    const each = plain[index]
    if (by.has(each.id)) continue
    const alone = laidAlone(context, film, each)!
    const others = alone.height === 0 ? [] : plain.slice(0, index).filter(other => togetherFor(other, each) > TOGETHER).flatMap(other => by.get(other.id) ?? (isPlaced(other) ? laidAlone(context, film, other)! : []))
    by.set(each.id, besideOthers(film, each, alone, others))
  }
  return by.get(segment.id)!
}

/** `own` moved off the `others`: up where captions are low, or else down; where captions keep off faces, off those too. */
function besideOthers(film: Film, segment: Segment, own: Laid, others: readonly Laid[]): Laid {
  const across = (box: Pick<Laid, 'x' | 'width'>) => box.x < own.x + own.width && own.x < box.x + box.width
  const lines = others.filter(other => other.height > 0 && across(other))
  const { width, height } = film.frame
  // Places are kept to the thousandth of the frame: so much is no lying over each other.
  const near = Math.max(0.5, 0.0015 * height)
  const over = (y: number, box: Pick<Laid, 'y' | 'height'>) => box.y < y + own.height - near && y < box.y + box.height - near
  if (!lines.some(line => over(own.y, line))) return own
  const margin = MARGIN * Math.min(width, height)
  const free = (up: boolean, boxes: readonly Pick<Laid, 'y' | 'height'>[]) => {
    let { y } = own
    for (;;) {
      const hit = boxes.filter(box => over(y, box))
      if (hit.length === 0) return y >= margin - near && y + own.height <= height - margin + near ? [y] : []
      y = up ? Math.min(...hit.map(({ y }) => y)) - own.height : Math.max(...hit.map(({ y, height }) => y + height))
    }
  }
  const low = own.y + own.height / 2 > height / 2
  const look = lookOf(film, segment)
  const heads = look.aside && keepsOff(look) ? facesIn(film, ...(film.segments.some(({ row }) => row === 'camera') ? spanOf(film, segment, homeOf(film, segment)) : [0, film.seconds] as [number, number])) : []
  const covers = (y: number) => Math.max(0, ...heads.map(head => overOf({ ...own, y }, head, film.frame)))
  const faces = heads.map(head => faceOf(head, film.frame)).filter(across)
  // Beside the others, or where that is over a face, past it or at an edge. With no room for all they lie over each other.
  const ways = [...free(low, lines), ...free(!low, lines), ...(faces.length > 0 ? [...free(low, [...lines, ...faces]), ...free(!low, [...lines, ...faces]), ...[height - margin - own.height, margin].filter(y => !lines.some(line => over(y, line)))] : [])]
  const y = ways.find(y => covers(y) <= SOME) ?? ways.toSorted((a, b) => covers(a) - covers(b))[0] ?? own.y
  const off = y - own.y
  return off === 0 ? own : { ...own, y, off, rows: own.rows.map(row => ({ ...row, y: row.y + off })) }
}

/** Where a caption goes that is dragged by `by`: it stays under the pointer, though those it is seen with may change sides. */
export function draggedTo(context: Context, film: Film, segment: Segment, laid: Laid, by: { x: number, y: number }): Pick<Captions, 'x' | 'y' | 'aside'> {
  const look = lookOf(film, segment)
  // One that looks otherwise than the others goes alone, and has a place of its own from then on.
  if (segment.look) return movedTo(film, look, { ...laid, off: 0 }, by)
  // How far those it is seen with move it hangs on where it is put, so it is tried: moved as far as now, or not at all,
  // or as far as it was found to be, and right beside those that stay where they are.
  const wanted = laid.y + by.y
  const beside = film.segments.filter(each => each.row === 'caption' && isPlaced(each) && togetherFor(each, segment) > TOGETHER)
    .flatMap(each => { const at = laidAlone(context, film, each)!; return [wanted - at.y + laid.height, wanted - at.y - at.height] })
  const offs = [laid.off ?? 0, 0, ...beside.filter(off => Math.abs(off) < 2 * laid.height)]
  let best = movedTo(film, look, laid, by)
  let least = Infinity
  for (let index = 0; index < Math.min(offs.length, 12) && least > 0.0015 * film.frame.height; index += 1) {
    const to = movedTo(film, look, { ...laid, off: offs[index] }, by)
    const there = laidOn(context, { ...film, captions: { ...film.captions!, ...to } }, segment)!
    const far = Math.abs(there.y - wanted)
    if (far < least) [best, least] = [to, far]
    if (!offs.some(off => Math.abs(off - (there.off ?? 0)) < 1)) offs.splice(index + 1, 0, there.off ?? 0)
  }
  return best
}

/** Where it is with no other there. */
function laidAlone(context: Context, film: Film, segment: Segment): Laid | null {
  if (!film.captions) return null
  const look = lookOf(film, segment)
  const own = laidAt(context, film, look, segment, look.y)
  // One that is empty, as while it is written, covers nothing.
  if (!look.aside || own.height === 0 || !keepsOff(look)) return own
  const y = placeIn(film, segment, (one, y) => laidAt(context, film, lookOf(film, one), one, y))
  return y === look.y ? own : laidAt(context, film, look, segment, y)
}

/** One behind whoever is there covers no face, and one on either side goes by them itself. */
const keepsOff = ({ behind, arrange }: Captions) => !behind && arrange !== 'sides'

const places = new WeakMap<Film, { known: string, by: Map<string, number> }>()
/**
 * How far down `segment` is. All that is said in one shot is in the same place, or it would jump about while nothing
 * else does; what goes over a cut belongs to the shot that has most of it.
 */
function placeIn(film: Film, segment: Segment, laid: (segment: Segment, y: number) => Laid): number {
  const look = lookOf(film, segment)
  const known = knownOf(film)
  let kept = places.get(film)
  if (kept?.known !== known) places.set(film, kept = { known, by: new Map() })
  const shot = homeOf(film, segment)
  // With no shots there it is all one.
  const one = !shot && !film.segments.some(({ row }) => row === 'camera')
  // One with a place of its own is alone there.
  const alone = isPlaced(segment)
  const by = alone ? `own ${segment.id}` : shot?.id ?? (one ? '' : segment.id)
  let place = kept.by.get(by)
  if (place !== undefined) return place
  const goes = (each: Segment) => each.row === 'caption' && !isPlaced(each) && keepsOff(lookOf(film, each))
  const said = alone ? [segment] : one ? film.segments.filter(goes) : shot ? film.segments.filter(each => goes(each) && seenWith(each, shot) > 0 && homeOf(film, each) === shot) : [segment]
  const faces = said.map(each => [each, facesIn(film, ...(one ? [0, film.seconds] as [number, number] : spanOf(film, each, shot)))] as const)
  const over = (y: number) => Math.max(0, ...faces.map(([each, faces]) => { const one = laid(each, y); return Math.max(0, ...faces.map(face => overOf(one, face, film.frame))) }))
  place = look.y
  let least = over(place)
  const { width, height } = film.frame
  // In a tall frame first where a phone has nothing of its own over it.
  for (const some of height > width * 1.2 ? [[LOW, 1 - LOW], [1, 0]] : [[1, 0]]) for (const y of some.sort((a, b) => Math.abs(a - look.y) - Math.abs(b - look.y))) {
    if (least <= SOME) break
    const much = over(y)
    if (much < least) [place, least] = [y, much]
  }
  kept.by.set(by, place)
  return place
}

const seenWith = ({ start, duration }: Segment, other: Segment) => Math.min(start + duration, endOf(other)) - Math.max(start, other.start)
/** The shot in which the most of `segment` is said. */
function homeOf(film: Film, segment: Segment): Segment | undefined {
  let home: Segment | undefined
  for (const shot of film.segments) if (shot.row === 'camera' && seenWith(segment, shot) > (home ? seenWith(segment, home) : 0)) home = shot
  return home
}
/** All of its shot, that the next one said there is where it is, and as much of those beside it as is more than passed by. */
function spanOf(film: Film, segment: Segment, home: Segment | undefined): [number, number] {
  let [from, to] = home ? [home.start, endOf(home)] : [segment.start, endOf(segment)]
  for (const shot of film.segments) {
    if (shot.row !== 'camera' || shot === home || isPassing(seenWith(segment, shot), segment.duration)) continue
    from = Math.min(from, Math.max(shot.start, segment.start))
    to = Math.max(to, Math.min(endOf(shot), endOf(segment)))
  }
  return [from, to]
}

/** Where they usually are in a tall frame. */
const LOW = 0.84
/** So much of a face may be under a caption. */
const SOME = 0.04
/** Of a head: how much of it over the face is hair, where it ends, the chin, and how much of it is hair on either side. */
const [HAIR, CHIN, BESIDE] = [0.22, 0.96, 0.18]
/** The face of a `head`, in the frame's pixels. */
const faceOf = (head: Box, frame: Film['frame']): Box => ({ x: (head.x + BESIDE * head.width) * frame.width, y: (head.y + HAIR * head.height) * frame.height, width: (1 - 2 * BESIDE) * head.width * frame.width, height: (CHIN - HAIR) * head.height * frame.height })
/** How much of a face is under a caption `laid` so. */
function overOf({ x, y, width, height }: Laid, head: Box, frame: Film['frame']): number {
  const { x: left, y: top, width: wide, height: high } = faceOf(head, frame)
  const across = Math.min(x + width, left + wide) - Math.max(x, left)
  const down = Math.min(y + height, top + high) - Math.max(y, top)
  return across > 0 && down > 0 ? across * down / (wide * high) : 0
}

/** Whether a colour is nearer white than black. */
function isLight(colour: string): boolean {
  const [red, green, blue] = [1, 3, 5].map(at => Number.parseInt(colour.slice(at, at + 2), 16))
  return 0.299 * red + 0.587 * green + 0.114 * blue > 140
}

/** What is around letters of `colour` where nothing is said of it. */
export const edgeOf = (colour: string): string => (isLight(colour) ? '#1b1b20' : '#ffffff')

/** How much of a caption is seen at `time`. One that is there from the film's beginning does not come. */
function shareOf(segment: Segment, time: number): number {
  const [into, out] = [segment.start < 0.001 && segment.fadeIn === undefined ? 0 : segment.fadeIn ?? CAPTION_FADE, segment.fadeOut ?? CAPTION_FADE]
  return Math.max(0, Math.min(1, into > 0 ? (time - segment.start) / into : 1, out > 0 ? (endOf(segment) - time) / out : 1))
}

/** What a caption that comes or goes is drawn on first: seen through in parts, its letters would show their edges. */
let layer: OffscreenCanvasRenderingContext2D | null = null

/** Draws what `draw` does as much of it as `share` is; `context` is in the frame's pixels. */
function drawSeen(context: Context, film: Film, share: number, draw: (context: Context) => void): void {
  if (share <= 0) return
  if (share >= 1) return draw(context)
  const { width, height } = context.canvas
  layer ??= new OffscreenCanvas(width, height).getContext('2d')!
  if (layer.canvas.width !== width || layer.canvas.height !== height) Object.assign(layer.canvas, { width, height })
  layer.setTransform(1, 0, 0, 1, 0, 0)
  layer.clearRect(0, 0, width, height)
  layer.setTransform(width / film.frame.width, 0, 0, height / film.frame.height, 0, 0)
  draw(layer)
  context.save()
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalAlpha = share
  context.drawImage(layer.canvas, 0, 0)
  context.restore()
}

/** How long a letter that comes as it is sung takes to, seconds, and how much sooner it begins. */
const [COMES, SOON] = [0.3, 0.1]
const single = new WeakMap<Laid, Letters[]>()
/** What of `laid` is seen of itself at `time`, where its letters come as they are sung: each by itself, once it does. */
function sungBy(context: Context, film: Film, segment: Segment, laid: Laid, time: number): Letters[] {
  let all = single.get(laid)
  if (!all) {
    const measure = measureOn(context)
    // Letters that lie or stand together in a column are not parted.
    all = laid.rows.flatMap((row): Letters[] => {
      if (row.turned || row.under || laid.columns) return [row]
      let before = ''
      let along = 0
      return lettersOf(row.text).flatMap((text) => {
        const width = measure(text, row.font)
        const x = row.x + (row.spacing === 0 ? measure(before + text, row.font) - width : along)
        before += text
        along += width + row.spacing
        return text.trim() === '' ? [] : [{ ...row, text, x, width }]
      })
    })
    single.set(laid, all)
  }
  const letters = lettersSung(film, segment).letters.map(({ start }) => start)
  const into = segment.fadeIn ?? COMES
  let at = 0
  return all.flatMap((each) => {
    const start = each.under ? segment.start : letters[Math.min(at, letters.length - 1)] ?? segment.start
    if (!each.under) at += lettersOf(each.text).filter(letter => letter.trim() !== '').length
    const alpha = into > 0 ? Math.max(0, Math.min(1, (time - start + SOON) / into)) : time >= start ? 1 : 0
    return alpha > 0 ? [{ ...each, alpha }] : []
  })
}

interface Sung { letters: Letter[], /** By what is heard, not evenly. */ timed: boolean }
const begun = new WeakMap<Film, Map<string, Sung>>()
/** When each letter of a caption that is no space is sung: the same for one that comes so by itself, and for a scene that shows the words. */
export function lettersSung(film: Film, segment: Segment): Sung {
  let known = begun.get(film)
  if (!known) begun.set(film, known = new Map())
  let sung = known.get(segment.id)
  if (!sung) known.set(segment.id, sung = sungIn(film, segment))
  return sung
}
const spoken = new WeakMap<readonly Segment[], Segment[]>()
/** What is said, in order. */
function mouthsIn(segments: readonly Segment[]): Segment[] {
  let all = spoken.get(segments)
  if (!all) spoken.set(segments, all = segments.filter(({ row, text }) => row === 'mouth' && text).sort((a, b) => a.start - b.start))
  return all
}
function sungIn(film: Film, segment: Segment): Sung {
  const mouth = mouthsIn(film.segments)
  // What is heard once the next begins is the next's; with nothing heard, one seen beside it takes the time it has.
  const heard = mouth.some(each => each.who === segment.who && seenWith(each, segment) > 0)
  const goesOn = (each: Segment) => !heard && togetherFor(segment, each) > TOGETHER && !isArranged(film, segment) && !isArranged(film, each)
  const next = Math.min(...film.segments.flatMap(each => (each.row === 'caption' && each.who === segment.who && each.start > segment.start + 0.05 && !goesOn(each) ? [each.start] : [])))
  const until = Math.min(endOf(segment), next)
  // A film made before each was read by their own words keeps to its first ones.
  const { readings } = (film.letters === 'heard' ? filmOf(film, segment.who) : film).words ?? {}
  const kana = kanaHeard(segment, mouth, until, readings)
  if (!kana) return letterTimes(segment, mouth, until, weightsOf(segment.text!, readings))
  const letters = lettersIn(segment.text!).filter(letter => letter.trim() !== '')
  return { letters: letters.map((text, index) => ({ text, start: kana.starts[index], end: kana.starts[index + 1] ?? kana.end })), timed: true }
}

/** What each means, where that has a place of its own: that of the one that came last. */
function belowAt(film: Film, time: number): Segment | undefined {
  return film.captions?.below ? captionsAt(film, time).findLast(({ under }) => under?.trim()) : undefined
}
/** How that looks: as all captions do, in the colours of the one it is of, but for where it is and how large. */
function belowLook(film: Film, segment: Segment): Captions {
  const { colour, edge, edgeColour } = lookOf(film, segment)
  return { ...film.captions!, colour, edge, edgeColour, ...film.captions!.below!, size: film.captions!.below!.size / UNDER }
}
/** Which of the captions' meanings is seen at `time`, how it looks and where it is. */
export function laidBelow(context: Context, film: Film, time: number): { segment: Segment, look: Captions, laid: Laid } | null {
  const segment = belowAt(film, time)
  if (!segment) return null
  const look = belowLook(film, segment)
  return { segment, look, laid: laidAt(context, { ...film, captions: { ...film.captions!, below: undefined } }, { ...look, arrange: undefined, vertical: undefined }, { ...segment, text: '' }, look.y) }
}

/** Draws the captions there are at `time`, `behind` whoever is there or before them; `context` is in the frame's pixels. */
export function drawCaptions(context: Context, film: Film, time: number, behind = false): void {
  for (const segment of captionsAt(film, time)) {
    const laid = film.captions && laidOn(context, film, segment)
    if (!laid) continue
    const look = lookOf(film, segment)
    if ((look.behind === true) !== behind) continue
    if (look.comes === 'sung') {
      const { back, ...plain } = look
      const share = shareOf({ ...segment, fadeIn: 0 }, time)
      const parts = sungBy(context, film, segment, laid, time)
      if (back) drawSeen(context, film, shareOf(segment, time), context => drawBack(context, back, laid.rows, laid.columns))
      drawSeen(context, film, share, context => drawLetters(context, plain, parts))
    } else {
      drawSeen(context, film, shareOf(segment, time), context => drawLetters(context, look, laid.rows, laid.columns))
    }
  }
  const below = behind ? null : laidBelow(context, film, time)
  if (below) drawSeen(context, film, shareOf(below.segment, time), context => drawLetters(context, below.look, below.laid.rows))
}

/** Whether `at` is on a caption `laid` so; where its phrases may lie far `apart`, near letters of it. */
export function liesAt({ x, y, width, height, rows }: Laid, at: { x: number, y: number }, apart: boolean): boolean {
  if (!(at.x > x - 8 && at.x < x + width + 8 && at.y > y && at.y < y + height)) return false
  return !apart || rows.some(({ size, turned, ...row }) => { const [wide, high] = turned ? [size, row.width] : [row.width, size]; return Math.abs(at.x - row.x - row.width / 2) < wide / 2 + size && Math.abs(at.y - row.y) < high / 2 + size })
}

/** How far what is laid under letters goes past them at their sides, by their size. */
const PAST = 0.3
function drawBack(context: Context, back: string, rows: readonly Letters[], columns?: readonly Box[]): void {
  context.save()
  context.fillStyle = back
  // All at once, that where two meet neither is seen through the other.
  context.beginPath()
  if (columns) for (const { x, y, width, height } of columns) context.rect(x - width * 0.005, y - PAST * width / LEADING, width * 1.01, height + 2 * PAST * width / LEADING)
  for (const { x, y, width, size, under } of rows) if (!columns || under) context.rect(x - PAST * size, y - size * (LEADING / 2 + 0.005), width + 2 * PAST * size, size * (LEADING + 0.01))
  context.fill()
  context.restore()
}

/** Draws `rows` as `look` says, on whatever they are laid out for. `columns`: where they are written down it, what each is as a whole. */
export function drawLetters(context: Context, look: Look, rows: readonly Letters[], columns?: readonly Box[]): void {
  const { colour, edge, edgeColour, back } = look
  const light = isLight(colour)
  const each = (row: Letters, draw: (text: string, x: number, y: number) => void) => {
    const { text, width, font, spacing, turned, alpha } = row
    let { x, y } = row
    context.font = font
    const whole = context.globalAlpha
    if (alpha !== undefined) context.globalAlpha = whole * alpha
    const seen = turned ? context.getTransform() : null
    if (turned) {
      context.translate(x + width / 2, y)
      context.rotate(Math.PI / 2)
      ;[x, y] = [-width / 2, 0]
    }
    if (spacing === 0) draw(text, x, y)
    else for (const letter of lettersOf(text)) {
      draw(letter, x, y)
      x += context.measureText(letter).width + spacing
    }
    if (seen) context.setTransform(seen)
    context.globalAlpha = whole
  }
  context.save()
  context.textBaseline = 'middle'
  context.textAlign = 'left'
  if (back) drawBack(context, back, rows, columns)
  if (edge === 'outline') {
    context.lineJoin = 'round'
    context.strokeStyle = edgeColour ?? edgeOf(colour)
    for (const row of rows) {
      context.lineWidth = row.size * EDGE * 2
      each(row, (text, x, y) => context.strokeText(text, x, y))
    }
  }
  context.fillStyle = colour
  // A shadow is as large as it says on whatever canvas.
  const { a, b } = context.getTransform()
  const scale = Math.hypot(a, b)
  // Letters drawn one by one have the shadows of all of them under every one.
  const apart = edge === 'shadow' && (columns !== undefined || rows.some(({ spacing, alpha }) => spacing !== 0 || alpha !== undefined))
  for (const under of apart ? [true, false] : [false]) for (const row of rows) {
    if (under || (edge === 'shadow' && !apart)) {
      context.shadowColor = edgeColour ?? (light ? 'rgb(0 0 0 / 0.75)' : 'rgb(255 255 255 / 0.85)')
      context.shadowBlur = row.size * 0.22 * scale
      context.shadowOffsetY = row.size * 0.04 * scale
      each(row, (text, x, y) => context.fillText(text, x, y))
      if (under) continue
    } else if (apart) {
      context.shadowColor = 'transparent'
    }
    each(row, (text, x, y) => context.fillText(text, x, y))
  }
  context.restore()
}

/** When a line of the words is heard; `end` null: until when is not known. */
export interface LineHeard { line: number, start: number, end: number | null }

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
    const caption: Found = { text, start: at ?? Math.max(0, told!.start - LEAD), end: typeof told?.end === 'number' ? told.end + STAY : null, until }
    found.push(caption)
    if (at !== undefined) first = caption
  }
  found.sort((a, b) => a.start - b.start)
  return found.flatMap(({ text, under, start, end, until }, index) => {
    const next = Math.min(seconds, found[index + 1]?.start ?? seconds)
    let to = until ?? Math.max(end ?? start + LONG, start + LEAST)
    if (until === undefined && next - to < JOIN && next < seconds) to = next
    to = Math.min(to, next)
    if (to - start < 0.1) return []
    let from = start
    return shortened(text, under, to - start).map(({ share, ...said }) => {
      const each = { row: 'caption' as const, kind: 'line', start: from, duration: (to - start) * share, ...said }
      from += each.duration
      return each
    })
  })
}

/** So much is seen at once, a kanji for one: a line that is a whole paragraph is several captions. */
const MOST_SEEN = 80
const weight = (text: string) => [...text].reduce((sum, letter) => sum + (letter > '\u2E80' ? 1 : 0.5), 0)

/** A line as captions that can be read, each with its share of the time. */
function shortened(text: string, under: string | undefined, seconds: number): { text: string, under?: string, share: number }[] {
  const is = (text: string, under: string | undefined, share: number) => [{ text: text.slice(0, MOST_LETTERS), ...(under ? { under: under.slice(0, MOST_LETTERS) } : {}), share }]
  const long = (text: string, most: number) => text.length > MOST_LETTERS || weight(text) > most
  const two = seconds >= 0.5 && (long(text, MOST_SEEN) || (under !== undefined && long(under, MOST_SEEN * 3))) ? parted(text, 0.5) : null
  if (!two) return is(text, under, 1)
  const first = weight(two[0]) / (weight(two[0]) + weight(two[1]))
  // Each language of what it means goes in two.
  const below = under?.split('\n').map(line => parted(line, first) ?? [line, ''])
  return two.flatMap((half, index) => {
    const share = index === 0 ? first : 1 - first
    return shortened(half, below?.map(line => line[index]).filter(Boolean).join('\n') || undefined, seconds * share).map(each => ({ ...each, share: each.share * share }))
  })
}

/** Which of `fresh` is of the line each of `captions` was made of, by what it said and when. A line said again and again is told apart by its turn. */
function linesAgain(fresh: readonly Asked[], captions: readonly Segment[]): Map<Segment, number> {
  const said = new Map<string, number[]>()
  for (const [index, { text }] of fresh.entries()) said.set(text!, [...said.get(text!) ?? [], index])
  /** By what is said, those of one line by when it was: two that one was cut into are of the same. */
  const were = new Map<string, Map<number, Segment[]>>()
  for (const segment of captions) {
    const { source, of = source === 'auto' ? { text: segment.text!, start: segment.start } : undefined } = segment
    // Put right in the words as it was in the caption, it is still the same.
    const text = of && [of.text, segment.text!].find(text => said.has(text))
    if (!of || text === undefined) continue
    const times = were.get(text) ?? new Map<number, Segment[]>()
    were.set(text, times.set(of.start, [...times.get(of.start) ?? [], segment]))
  }
  const found = new Map<Segment, number>()
  for (const [text, times] of were) {
    const left = [...said.get(text)!]
    const inTurn = times.size === left.length
    for (const [start, segments] of [...times].sort(([a], [b]) => a - b)) {
      if (left.length === 0) break
      const place = inTurn ? 0 : left.reduce((near, index, at) => (Math.abs(fresh[index].start - start) < Math.abs(fresh[left[near]].start - start) ? at : near), 0)
      const [index] = left.splice(place, 1)
      for (const segment of segments) found.set(segment, index)
    }
  }
  return found
}

/**
 * Those of `fresh` that go in where the captions of `there` that were made by themselves, and begin from `from` to
 * `to`, are taken out: not one whose line is there still, however it was changed; and one that another reaches into
 * gives way, but is not lost for it. Where `film` has either seen beside others, none gives way.
 */
export function captionsAmong(fresh: readonly Asked[], there: readonly Segment[], from = 0, to = Infinity, film: Pick<Film, 'captions'> = {}): Asked[] {
  const captions = there.filter(({ row }) => row === 'caption').sort((a, b) => a.start - b.start)
  const goes = (segment: Segment) => !segment.locked && segment.source === 'auto' && segment.start >= from && segment.start < to
  const lines = linesAgain(fresh, captions)
  const kept = captions.filter(segment => !goes(segment))
  const answered = new Set(kept.map(segment => lines.get(segment)))
  const again = new Set(captions.filter(goes).map(segment => lines.get(segment)))
  // One seen beside others would not make them give way: that whose words were changed since is the line it was at.
  for (const segment of kept) {
    if (!segment.of || lines.has(segment) || !isArranged(film, segment)) continue
    const off = (index: number) => (answered.has(index) || again.has(index) ? Infinity : Math.abs(fresh[index].start - segment.of!.start))
    const near = fresh.reduce((near, _, index) => (off(index) < off(near) ? index : near), 0)
    if (fresh.length > 0 && off(near) < 1) answered.add(near)
  }
  // One whose words were changed since is where it was, about.
  for (const segment of captions) {
    if (!goes(segment) || lines.has(segment)) continue
    const shared = (each: Asked) => Math.min(endOf(segment), each.start + each.duration) - Math.max(segment.start, each.start)
    const near = fresh.map((each, index) => ({ index, shared: answered.has(index) || again.has(index) ? 0 : shared(each) })).reduce((a, b) => (b.shared > a.shared ? b : a), { index: -1, shared: 0 })
    if (near.shared > 0) again.add(near.index)
  }
  return fresh.flatMap((each, index) => {
    if (answered.has(index)) return []
    const past = each.start + each.duration
    if (!(each.start >= from && each.start < to) && !again.has(index)) return []
    let [start, end] = [each.start, past]
    for (const other of isArranged(film, {}) ? [] : kept) {
      if (isArranged(film, other)) continue
      if (endOf(other) <= start || other.start >= end) continue
      if (other.start <= start + 0.1) start = endOf(other)
      else if (endOf(other) >= end - 0.1) end = other.start
    }
    return end - start < each.duration / 2 ? [] : [{ ...each, start, duration: end - start }]
  })
}

/** How far off a part may be for a sentence to end there, and for any mark. */
const [WITHIN, AT_MARK] = [0.15, 0.05]

/** `text` in two, about `share` of the way: after a mark or between words where it can be; null when there is nothing to part. */
export function parted(text: string, share: number): [string, string] | null {
  const words = pieces(text, languageOf(text))
  const all = words.length > 1 ? words : [...text]
  let best: { at: number, off: number } | null = null
  let at = 0
  for (const piece of all.slice(0, -1)) {
    at += piece.length
    const off = Math.abs(at / text.length - share) + (/[。！？!?.…]["'”’」』）)]*\s*$/u.test(piece) ? 0 : /\p{P}\s*$/u.test(piece) ? AT_MARK : WITHIN)
    if (!best || off < best.off) best = { at, off }
  }
  if (!best) return null
  const two: [string, string] = [text.slice(0, best.at).trim(), text.slice(best.at).trim()]
  return two[0] && two[1] ? two : null
}
