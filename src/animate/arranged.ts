// A caption whose phrases each have a place of their own: in rows, in steps, one large and the rest small, or on either
// side of whoever is there; written along, or down in columns. All of it is as large as goes in the frame.

import type { Captions, Film, Segment } from './document.ts'
import type { Box } from './camera.ts'
import { roomAbout, type Zone } from './aside.ts'
import { fontOf, type Laid, LEADING, type Letters, MARGIN, type Measure, parted, spokenIn, UNDER, wideOf } from './captions.ts'
import { languageOf } from './speech.ts'
import { inColumns } from './texts.ts'

/** Between two phrases, by the size of the letters; how much farther in or down the next step is; and how large the small ones beside a large one are. */
const [APART, STEP, SMALL] = [0.35, 2, 0.4]
/** Where nobody is, so much of the frame is left free between the two sides. */
const BETWEEN = 0.24

/** What of `text` is a phrase: a row of its own, or, where words have no spaces between them, what has one; a wide space parts any. */
export function phrasesOf(text: string): string[] {
  return text.split(/\n|\u3000+|(?<=[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF])\s+|\s+(?=[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF])/).map(phrase => phrase.trim()).filter(phrase => phrase !== '')
}

interface Block { letters: Letters[], columns: Box[], width: number, height: number }
const none: Block = { letters: [], columns: [], width: 0, height: 0 }
const put = ({ letters, columns }: Block, x: number, y: number): Pick<Block, 'letters' | 'columns'> => ({ letters: letters.map(each => ({ ...each, x: each.x + x, y: each.y + y })), columns: columns.map(each => ({ ...each, x: each.x + x, y: each.y + y })) })
/** Those that each have a place, as one from 0 on. */
function together(all: readonly { block: Block, x: number, y: number }[]): Block & { left: number, top: number } {
  if (all.length === 0) return { ...none, left: 0, top: 0 }
  const [left, top] = [Math.min(...all.map(({ x }) => x)), Math.min(...all.map(({ y }) => y))]
  const placed = all.map(({ block, x, y }) => put(block, x - left, y - top))
  return { left, top, letters: placed.flatMap(({ letters }) => letters), columns: placed.flatMap(({ columns }) => columns), width: Math.max(...all.map(({ block, x }) => x + block.width)) - left, height: Math.max(...all.map(({ block, y }) => y + block.height)) - top }
}

/** `head`: what of the frame the faces have meanwhile. */
export function layOutArranged(film: Pick<Film, 'frame' | 'words'>, look: Captions, { text = '', under }: Pick<Segment, 'text' | 'under'>, measure: Measure, head: Box | null): Laid {
  const { width, height } = film.frame
  const short = Math.min(width, height)
  const margin = MARGIN * short
  const { arrange = 'rows', vertical = false } = look
  const language = spokenIn(film, text)
  // To which side the rows are, as other captions are.
  const share = look.x < 0.25 ? 0 : look.x > 0.75 ? 1 : 0.5
  const said = phrasesOf(text)
  // One phrase alone goes in two where that is what it is for.
  const phrases = said.length === 1 && (arrange === 'steps' || arrange === 'big' || arrange === 'sides') ? parted(said[0], 0.5) ?? said : said
  const block = (phrase: string, size: number): Block => {
    const font = fontOf(look, size, language)
    if (vertical) {
      const { letters, columns = [], width, height } = inColumns([phrase], look, font, measure, size)
      return { letters, columns, width, height }
    }
    const spacing = (look.spacing ?? 0) * size
    const wide = wideOf(phrase, font, spacing, measure)
    return { letters: [{ text: phrase, font, size, spacing, x: 0, y: size * LEADING / 2, width: wide }], columns: [], width: wide, height: size * LEADING }
  }
  /** One after another: down the frame, or in columns from the right; `step` farther each time. */
  const after = (blocks: readonly Block[], size: number, step = 0): Block => {
    const gap = APART * size
    let far = 0
    const most = Math.max(0, ...blocks.map(({ width }) => width))
    return together(blocks.map((block, index) => {
      const at = vertical ? { block, x: -far - block.width, y: index * step } : { block, x: step > 0 ? index * step : (most - block.width) * share, y: far }
      far += (vertical ? block.width : block.height) + gap
      return at
    }))
  }
  const whole = (size: number): Block => {
    if (arrange !== 'big' || phrases.length < 2) return after(phrases.map(phrase => block(phrase, size)), size, arrange === 'steps' ? STEP * size * (vertical ? 0.75 : 1) : 0)
    const [large, rest] = [block(phrases[0], size), after(phrases.slice(1).map(phrase => block(phrase, SMALL * size)), SMALL * size)]
    // They begin where the large one is well on, and end with it.
    return together([{ block: large, x: 0, y: 0 }, vertical ? { block: rest, x: -rest.width - APART * size / 2, y: Math.max(0, large.height - rest.height) } : { block: rest, x: Math.max(0, large.width - rest.width), y: large.height }])
  }
  const most = look.size * short
  /** As large as it is to be, or as goes in there. */
  const fitted = (make: (size: number) => Block, wide: number, high: number): number => {
    const { width, height } = make(most)
    return most * Math.min(1, wide / Math.max(1, width), high / Math.max(1, height))
  }
  /** What it means, where that has no place of its own. */
  const below = ((): Block => {
    if (!under?.trim()) return none
    const [language, size] = [languageOf(under), Math.min(look.size, 0.08) * short * UNDER]
    const rows = under.split('\n').filter(row => row.trim() !== '').map((row): Block => {
      const wide = (size: number) => wideOf(row.trim(), fontOf(look, size, language), (look.spacing ?? 0) * size, measure)
      const fit = size * Math.min(1, (width - 2 * margin) / Math.max(1, wide(size)))
      return { letters: [{ text: row.trim(), font: fontOf(look, fit, language), size: fit, spacing: (look.spacing ?? 0) * fit, x: 0, y: fit * LEADING / 2, width: wide(fit), under: true }], columns: [], width: wide(fit), height: fit * LEADING }
    })
    const wide = Math.max(0, ...rows.map(({ width }) => width))
    let down = 0
    return together(rows.map((block) => { const at = { block, x: (wide - block.width) * share, y: down }; down += block.height; return at }))
  })()
  const room = { width: width - 2 * margin, height: height - 2 * margin - below.height }

  let made: Block
  let way: number | undefined
  let [x, y] = [0, 0]
  if (arrange === 'sides' && phrases.length > 1) {
    const half = Math.ceil(phrases.length / 2)
    const free = (1 - BETWEEN) / 2 * width
    const zones: Zone[] = (head && roomAbout(head, [width, height])) ?? [{ x: 0, y: 0, w: free, h: height }, { x: width - free, y: 0, w: free, h: height }]
    // Columns are read from the right.
    const [first, second] = vertical && zones[0].h === zones[1].h && zones[0].y === zones[1].y ? [zones[1], zones[0]] : zones
    const halves = [{ said: phrases.slice(0, half), zone: first }, { said: phrases.slice(half), zone: second }]
    const inside = ({ x, y, w, h }: Zone) => ({ x: x + margin, y: y + margin, w: Math.max(1, w - 2 * margin), h: Math.max(1, h - 2 * margin - (y + h >= height - 1 ? below.height : 0)) })
    const make = (said: readonly string[]) => (size: number) => after(said.map(phrase => block(phrase, size)), size)
    const size = Math.min(...halves.map(({ said, zone }) => { const { w, h } = inside(zone); return fitted(make(said), w, h) }))
    way = Infinity
    const both = together(halves.map(({ said, zone }) => {
      const [block, { x, y, w, h }] = [make(said)(size), inside(zone)]
      way = Math.min(way!, zone.h === height ? h - block.height : 0)
      return { block, x: x + (w - block.width) / 2, y: y + (h - block.height) * (zone.h === height ? look.y : 0.5) }
    }))
    // At the bottom, where faces are the least.
    const all = below.height === 0 ? both : together([{ block: both, x: both.left, y: both.top }, { block: below, x: (width - below.width) / 2, y: height - margin - below.height }])
    ;[made, x, y] = [all, all.left, all.top]
  } else {
    made = whole(fitted(whole, room.width, room.height))
    if (below.height > 0) made = together([{ block: made, x: Math.max(0, below.width - made.width) * share, y: 0 }, { block: below, x: Math.max(0, made.width - below.width) * share, y: made.height }])
    ;[x, y] = [margin + (width - 2 * margin - made.width) * look.x, margin + (height - 2 * margin - made.height) * look.y]
  }
  const { letters, columns } = put(made, x, y)
  return { x, y, width: made.width, height: made.height, rows: letters, ...(vertical ? { columns } : {}), ...(way === undefined ? {} : { way }) }
}
