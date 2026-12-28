// Text that lies somewhere in the picture, as a picture does: how its letters are laid out, in rows or in columns, and
// drawn. It is as large as its letters are said to be, whatever it says.

import type { Context, Still } from './backdrops.ts'
import type { Box } from './camera.ts'
import type { Film, Look, Segment } from './document.ts'
import { drawLetters, fontOf, LEADING, type Letters, lettersOf, measureOn, type Measure, spokenIn, wideOf } from './captions.ts'

/** How many pixels a letter is high as it is laid out. */
const EM = 100
/** What of the picture one is, in pixels; `unit`: how many are one of its place's size, all of its height where it is not said. */
export interface Natural { width: number, height: number, unit?: number }

/** How a text looks where nothing is said of it. */
export const usualLook: Look = { font: 'sans', colour: '#ffffff', edge: 'outline' }
/** How large its letters are to begin with, in heights of the frame. */
export const TEXT_SIZE = 0.12

/** Written down a column these are turned with it. */
const TURNS = /^[ー〜～…‥—–―「」『』（）〈〉《》【】〔〕［］｛｝：；＝→←()[\]{}<>\-=~|:;]$/u
/** These stand at the upper right of their place there, and these a little that way. */
const MARKS = /^[、。，．]$/u
const SMALL = /^[ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ]$/u
/** What is read along the row, not down: Latin words and long numbers; those as wide as a kana stand as it does. */
const ALONG = /[\dA-Za-z\u00C0-\u024F\u1E00-\u1EFF][\dA-Za-z\u00C0-\u024F\u1E00-\u1EFF\p{M}'’.,!?&%+/-]*(?: +[\dA-Za-z\u00C0-\u024F\u1E00-\u1EFF][\dA-Za-z\u00C0-\u024F\u1E00-\u1EFF\p{M}'’.,!?&%+/-]*)*/gu
/** So many digits or letters at most stand upright beside each other. */
const BESIDE = 2

interface LaidOut extends Natural { letters: Letters[], unit: number, columns?: Box[] }

function inRows(rows: readonly string[], look: Look, font: string, measure: Measure): LaidOut {
  const spacing = (look.spacing ?? 0) * EM
  const wides = rows.map(row => wideOf(row, font, spacing, measure))
  const width = Math.max(1, ...wides)
  const share = look.align === 'left' ? 0 : look.align === 'right' ? 1 : 0.5
  const letters = rows.map((text, index) => ({ text, x: (width - wides[index]) * share, y: (index + 0.5) * LEADING * EM, width: wides[index], font, size: EM, spacing }))
  return { width, height: rows.length * LEADING * EM, unit: EM, letters: letters.filter(({ text }) => text !== '') }
}

/** `em`: how many pixels a letter is high, as `font` has it. */
export function inColumns(rows: readonly string[], look: Look, font: string, measure: Measure, em = EM): LaidOut {
  const spacing = (look.spacing ?? 0) * em
  const columns = rows.map((row) => {
    const parts: string[] = []
    let from = 0
    for (const { 0: word, index } of row.matchAll(ALONG)) {
      parts.push(...lettersOf(row.slice(from, index)), word)
      from = index + word.length
    }
    parts.push(...lettersOf(row.slice(from)))
    let down = 0
    const own = parts.map((text, index) => {
      if (index > 0) down += spacing
      const letters = lettersOf(text).length
      const alone = letters <= (/^\D/.test(text) ? 1 : BESIDE)
      const wide = wideOf(text, font, alone ? 0 : spacing, measure)
      const turned = TURNS.test(text) || !alone
      const long = turned ? wide : text.trim() === '' ? em / 2 : em
      const aside = MARKS.test(text) ? 0.6 * em : SMALL.test(text) ? 0.1 * em : 0
      const at = down + long / 2
      down += long
      return { text, across: aside, y: at - aside, width: wide, font, size: em, spacing: turned ? spacing : 0, turned }
    })
    return { own, long: down }
  })
  const [width, height] = [rows.length * LEADING * em, Math.max(1, ...columns.map(({ long }) => long))]
  const share = look.align === 'middle' ? 0.5 : look.align === 'right' ? 1 : 0
  return {
    width, height, unit: em,
    columns: columns.flatMap(({ long }, index) => (long > 0 ? [{ x: width - (index + 1) * LEADING * em, y: (height - long) * share, width: LEADING * em, height: long }] : [])),
    letters: columns.flatMap(({ own, long }, index) => own.filter(({ text }) => text.trim() !== '').map(({ across, y, ...each }) => {
      const middle = width - (index + 0.5) * LEADING * em + across
      return { ...each, x: middle - each.width / 2, y: y + (height - long) * share }
    })),
  }
}

let page: OffscreenCanvasRenderingContext2D | null = null
/** As wide as it is; where there is no canvas to know by, about. */
const measured: Measure = (text, font) => {
  if (!page && typeof OffscreenCanvas !== 'undefined') page = new OffscreenCanvas(1, 1).getContext('2d')
  return page ? measureOn(page)(text, font) : [...text].reduce((sum, letter) => sum + (letter > '\u2E80' ? 1 : 0.55), 0) * EM
}

const kept = new Map<string, LaidOut>()
/** How the text on `segment` is laid out. */
export function laidText(film: Pick<Film, 'words'>, { text = '', look }: Pick<Segment, 'text' | 'look'>): LaidOut {
  const all: Look = { ...usualLook, ...look }
  const font = fontOf(all, EM, spokenIn(film, text))
  const key = JSON.stringify([text, font, all.spacing, all.align, all.vertical])
  let laid = kept.get(key)
  if (!laid) {
    if (kept.size > 300) kept.clear()
    kept.set(key, laid = (all.vertical ? inColumns : inRows)(text.split('\n').map(row => row.trimEnd()), all, font, measured))
  }
  return laid
}

/** How large the picture, the video or the text on `segment` is of itself; null where it is not known. */
export function naturalOf(film: Pick<Film, 'media' | 'words'>, segment: Pick<Segment, 'kind' | 'media' | 'text' | 'look'>): Natural | null {
  if (segment.kind === 'text') return laidText(film, segment)
  const { width, height } = film.media[segment.media!] ?? {}
  return width && height ? { width, height } : null
}

/** The text on `segment`, to be drawn as a picture is. */
export function textStill(film: Pick<Film, 'words'>, segment: Pick<Segment, 'text' | 'look'>): Still & Natural {
  const { width, height, unit, letters, columns } = laidText(film, segment)
  return {
    width, height, unit,
    draw(context: Context, x, y, wide, high) {
      context.save()
      context.translate(x, y)
      context.scale(wide / width, high / height)
      drawLetters(context, { ...usualLook, ...segment.look }, letters, columns)
      context.restore()
    },
  }
}
