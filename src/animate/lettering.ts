// The captions as moving lettering: each is set as large type that comes, moves and goes with the words and the beats,
// with a ground of its own. It is drawn by JIZURA (vendor/jizura), which is told what is said and when, and one of its
// designs by a number: the same film is drawn the same each time.

import type { Context } from './backdrops.ts'
import type { Film, Lettering, Segment } from './document.ts'
import { headsIn, knownOf, largestAbout, liesOver, roomAbout, type Zone } from './aside.ts'
import { standsMost } from './cast.ts'
import { endOf } from './document.ts'
import { pulseOf } from './pulse.ts'
import { tonesOf, type Tone } from './tones.ts'

/** What of the engine is used here. */
interface Scheme { bg: string, fg: string, accent: string, accent2: string, sub: string, ink: string, dim: string, ghostA: string, ghostB: string, grad?: string[] }
interface Line { text: string, note: string | null, impact: boolean, emph: string[], manual: string[] | null, gapBefore: boolean, src: number, lrc: number, interlude?: true, secs?: number }
/** `companion`: the other half of the words, at the other side of her. */
interface Cut { index: number, morph?: { dur: number } | null, trans?: string | null, words: string[], line: number, start: number, end: number, dur: number, layout: string, scheme: number, inDur: number, outDur: number, companion?: Cut, zone?: Zone, text: string }
interface Plan { W: number, H: number, lines: { index: number, interlude?: boolean, end: number, visEnd: number }[], cuts: Cut[], beats: number[], styleKey: string, style: { schemes: Scheme[] } }
interface Face { family: string, weight: number, kind?: string, fb?: string, gf?: string }
interface Engine {
  FONTS: Record<string, Face>
  LANG_FACES: Record<string, { sans: Face, serif: Face, map: Record<string, Face> }>
  STYLES: Record<string, { schemes: Scheme[], extra?: boolean }>
  STYLE_ORDER: string[]
  LAYOUTS: Record<string, { special?: boolean }>
  TRANS: Record<string, { draw: (context: CanvasRenderingContext2D, from: CanvasImageSource, to: CanvasImageSource, ...more: unknown[]) => void }>
  designSize: (aspect: unknown) => [number, number]
  parseLyrics: (raw: unknown) => { lines: Line[], meta: Record<string, string> }
  detectLang: (text: string) => string
  h: (...keys: number[]) => number
  /** How well one is read on the other, 1 to 21; and a colour moved from `ground` until it is `least` so. */
  contrast: (one: string, other: string) => number
  fitContrast: (colour: string, ground: string, least: number) => string
  mix: (one: string, other: string, share: number) => string
  defaultProject: () => Record<string, unknown> & { fx: Record<string, unknown> }
  omakase: (project: object, random: () => number, theme: string | null) => Record<string, unknown> & { fx: Record<string, unknown>, colors: Record<string, unknown> }
  plan: (project: object, audio: object | null) => Plan
  sideZones: (width: number, height: number, way?: string) => Zone[]
  resolveStyle: (project: { colors?: { enabled?: boolean } }) => { schemes: Scheme[] }
  Renderer: new () => Renderer
}
interface Renderer {
  frame: (context: Context, plan: Plan, time: number, options: object) => void
  drawCut: (env: { layer?: string | null }) => unknown
  drawMorph: (...all: unknown[]) => void
  morphLogs: (...all: unknown[]) => object
  paper: (...all: unknown[]) => object
}
/** Where on the frame a half of a line is laid out. */

let engine: Engine | null = null
let coming: Promise<void> | null = null

/** Gets the engine, which is large, once there is something to draw with it. */
export function loadLettering(): Promise<void> {
  return coming ??= import('../../vendor/jizura/engine.js').then(({ default: made }) => {
    engine = prepared(made as unknown as Engine)
  }).catch(error => {
    coming = null
    throw error
  })
}

/** Settles once `film` can be drawn with its lettering. */
export const letteringFor = (film: Pick<Film, 'lettering'>): Promise<void> => (film.lettering ? loadLettering() : Promise.resolve())

/** The faces of this computer: nothing is got from the net. */
const SANS = '"Hiragino Sans","Yu Gothic","BIZ UDPGothic","Meiryo","Noto Sans CJK JP",sans-serif'
const SERIF = '"Hiragino Mincho ProN","Yu Mincho","BIZ UDPMincho","Noto Serif CJK JP",serif'
const ROUND = '"Hiragino Maru Gothic ProN","Arial Rounded MT Bold","UD Digi Kyokasho N-B","BIZ UDPGothic"'
const HAND = '"Klee","YuKyokasho","UD Digi Kyokasho N-B"'
const FACES: Record<string, string> = { round: ROUND, pop: ROUND, kiwi: ROUND, klee: HAND, brush: HAND, potta: HAND, mono: '"SF Mono","Menlo","Consolas"' }

function prepared(made: Engine): Engine {
  for (const [key, face] of Object.entries(made.FONTS)) {
    delete face.gf
    const serif = face.kind === 'mincho' || face.kind === 'brush' || face.kind === 'hand'
    if (FACES[key]) face.family = FACES[key]
    else if (serif) face.family = '"Hiragino Mincho ProN"'
    else face.family = '"Hiragino Sans"'
    if (!serif && face.kind !== 'mono' && face.weight < 700 && face.kind === 'display') face.weight = 900
    face.fb = serif ? SERIF : SANS
  }
  const { parseLyrics, designSize, sideZones, resolveStyle } = made
  // Colours that are chosen are those of the whole film, not of its first scheme alone.
  made.resolveStyle = (project) => {
    const style = resolveStyle(project)
    if (project.colors?.enabled) style.schemes = style.schemes.map(() => ({ ...style.schemes[0] }))
    return style
  }
  for (const way of Object.values(made.TRANS)) {
    const { draw } = way
    way.draw = (context, from, to, ...more) => (through ? overNothing(context, [from, to], () => draw.call(way, context, from, to, ...more)) : draw.call(way, context, from, to, ...more))
  }
  made.sideZones = (width, height, way) => beside ?? sideZones(width, height, way)
  made.parseLyrics = raw => (typeof raw === 'object' && raw !== null ? raw as ReturnType<Engine['parseLyrics']> : parseLyrics(raw))
  made.designSize = aspect => (Array.isArray(aspect) ? aspect as [number, number] : designSize(aspect))
  return made
}

/** Whether what is drawn is seen through where nothing is on it. */
let through = false

/** Draws, by `draw`, with what is under each of `pictures` taken away first: the engine counts on its ground to cover the words that go. */
function overNothing(context: CanvasRenderingContext2D, pictures: CanvasImageSource[], draw: () => void) {
  const lay = context.drawImage.bind(context) as (picture: CanvasImageSource, ...at: number[]) => void
  context.drawImage = (picture: CanvasImageSource, ...at: number[]) => {
    if (pictures.includes(picture) && context.globalCompositeOperation === 'source-over') {
      const { width, height } = picture as HTMLCanvasElement
      const [x, y, w = width, h = height] = at.length === 8 ? at.slice(4) : at
      context.save()
      context.globalCompositeOperation = 'destination-out'
      context.fillStyle = '#000'
      context.fillRect(x, y, w, h)
      context.restore()
    }
    lay(picture, ...at)
  }
  try { draw() } finally { delete (context as Partial<CanvasRenderingContext2D>).drawImage }
}

/** Where the lines go in the plan being made, when they go beside her. */
let beside: Zone[] | null = null

/** The room beside her: at both her sides, or where one has too little, the upper and the lower half of the other; in a tall frame above and below her, or else both under her face. */
export function roomBeside({ segments, seconds, stand }: Pick<Film, 'segments' | 'seconds' | 'stand'>, [width, height]: readonly [number, number]): Zone[] | null {
  if (height > width * 1.1) {
    const over = Math.min(0.5, stand.y - stand.size)
    const from = underFace(stand, [width, height])
    const above = Math.round(height * over)
    const half = Math.round((height - from) / 2)
    return over >= OVER
      ? [{ x: 0, y: 0, w: width, h: above, side: 'top' }, { x: 0, y: from, w: width, h: height - from, side: 'bottom' }]
      : [{ x: 0, y: from, w: width, h: half, side: 'top' }, { x: 0, y: height - half, w: width, h: half, side: 'bottom' }]
  }
  // A near shot has her in the middle, wherever she stands.
  const near = segments.filter(({ row, kind }) => row === 'camera' && kind !== 'whole').reduce((sum, { duration }) => sum + duration, 0)
  const middle = near > seconds / 2 ? 0.5 : Math.min(1, Math.max(0, stand.x))
  const [left, right] = [Math.min(0.42, middle - HERS), Math.min(0.42, 1 - middle - HERS)]
  const [w, h] = [Math.round, Math.round]
  if (left >= LEAST && right >= LEAST) return [{ x: 0, y: 0, w: w(left * width), h: height, side: 'left' }, { x: width - w(right * width), y: 0, w: w(right * width), h: height, side: 'right' }]
  const free = Math.min(0.6, Math.max(middle, 1 - middle) - HERS)
  const x = middle < 0.5 ? width - w(free * width) : 0
  return [{ x, y: 0, w: w(free * width), h: h(height / 2), side: 'top' }, { x, y: height - h(height / 2), w: w(free * width), h: h(height / 2), side: 'bottom' }]
}
/** Half as wide as she is taken to be, and the least room for half a line, in shares of the frame. */
const [HERS, LEAST] = [0.14, 0.26]
/** In a tall frame, the least room over her for half a line, and where her face is over. */
const [OVER, UNDER] = [0.2, 0.42]

/** Where her face is over, taken as she usually stands. */
const underFace = (stand: Film['stand'], [width, height]: readonly [number, number]) => Math.round(height * (height <= width * 1.1 ? 0.6 : stand.y - stand.size >= OVER ? 1 - OVER * 1.4 : UNDER))

/** Numbers 0 to 1, the same for the same `seed`. */
function randomFrom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = state + 0x6d2b79f5 >>> 0
    let mixed = Math.imul(state ^ state >>> 15, state | 1)
    mixed ^= mixed + Math.imul(mixed ^ mixed >>> 7, mixed | 61)
    return ((mixed ^ mixed >>> 14) >>> 0) / 2 ** 32
  }
}

/** As large as its designs are made for, in the shape of `frame`. */
function designed({ width, height }: Film['frame']): [number, number] {
  const scale = Math.sqrt(1920 * 1080 / (width * height))
  return [Math.round(width * scale), Math.round(height * scale)]
}

/** Without words for longer than this (s), there is only what is behind them. */
const ALONE = 1.2

/** What is read, line by line, and the segment of each. */
export function linesFor(film: Pick<Film, 'segments' | 'seconds'>): { lines: Line[], of: (Segment | null)[] } {
  const lines: Line[] = []
  const of: (Segment | null)[] = []
  const put = (line: Partial<Line> & Pick<Line, 'text' | 'lrc'>, segment: Segment | null) => {
    of.push(segment)
    lines.push({ note: null, impact: false, emph: [], manual: null, gapBefore: false, src: lines.length, ...line })
  }
  const rest = (from: number, to: number) => { if (to - from > 0.05) put({ text: '', lrc: from, interlude: true, secs: to - from }, null) }
  let at = 0
  for (const segment of film.segments.filter(({ row }) => row === 'caption').sort((a, b) => a.start - b.start)) {
    if (segment.start - at > (at === 0 ? 0.05 : ALONE)) rest(at, segment.start)
    const rows = segment.text!.split('\n').map(row => row.trim()).filter(Boolean)
    const joined = rows.join(/[A-Za-z]/.test(rows.join('')) ? ' ' : '')
    put({ text: joined, lrc: segment.start, note: segment.under?.replace(/\s*\n\s*/g, ' ') || null, impact: segment.strong === true, manual: rows.length > 1 ? rows : null }, segment)
    at = endOf(segment)
  }
  rest(at, film.seconds)
  return { lines, of }
}

/** The engine's ways from one cut to the next that leave what is empty empty, but for a line; the others cover the whole frame, and her with it when they go before her. */
export const CLEAR = [
  'checker', 'xqHalftone', 'hzSlideDown', 'wipe', 'diagonalWipe', 'clockWipe', 'irisOpen', 'pushSlide', 'blinds',
  'blockDissolve', 'sliceShift', 'tyRuleWipe', 'tyGridCells', 'xqBladeRun', 'xqPropeller', 'xqPolyIris',
  'xqRingRipple', 'xqChevronPush', 'xqWaveWipe', 'tzRuleSplit', 'tzColumnReplace',
]

/** The engine's layouts that lay more than a third of the frame, or most of where she is, under their words: a board, a page, a screen. */
export const BOARDS = [
  'huge', 'diag', 'hrFlashlight', 'hrDoorGap', 'hrCctv', 'hrOuija', 'hrMissing', 'hrRisingDark', 'hrStaticTv',
  'hrSpiritPhoto', 'knGearWords', 'subtitleBar', 'splitScreen', 'filmstrip', 'ticket', 'zoomRepeat', 'dotMatrix',
  'kanjiFocus', 'vinyl', 'cassette', 'polaroid', 'stampSheet', 'calendar', 'stationSign', 'shoji', 'clapper',
  'warningLabel', 'nameTag', 'stickyNotes', 'cube', 'flipCards', 'flag', 'magnets', 'bulbs', 'ledScroll',
  'billboard', 'crossword', 'wordSearch', 'shadowPlay', 'kaleido', 'burst', 'wall', 'origami', 'zipper',
  'glitchGrid', 'mosaicTiles', 'contour', 'halftoneBig', 'hzKeyhole', 'hzHangSign', 'hzFogWindow', 'hzVoicemail',
  'hzStreetLamp', 'hzTornNote', 'hzSlats', 'hzCloser', 'hzStairs', 'xaReceipt', 'xaCatalogCard', 'xaHalfKnock',
  'xaWaybill', 'xaTriBand', 'xaAirmail', 'xaPunchCard', 'xaTearTabs', 'xaNutrition', 'xaDogEar', 'xaSwatchFan',
  'xbHalfDisc', 'xbDiagSplit', 'xbCompGrid', 'xbPrimitives', 'xbVenn', 'xbSlitDisc', 'xbStripeDisc', 'xbWedge',
  'xbGradBars', 'xbCircleFit', 'xbTriangleSet', 'xcBrowser', 'xcPlayer', 'xcLoading', 'xcMapPin', 'xcVending',
  'xcFolder', 'xcScoreboard', 'xcWeather', 'xcPopups', 'xcSheet', 'xcChipCard', 'xcPaperCup', 'xcTshirt',
  'xcHandheld', 'xcBlackboard', 'xcTruck', 'xcPlate', 'xcDropdown', 'xcRadio', 'xcFloppy', 'xcMegaphone',
  'xcDrawers', 'xcPoll', 'xcAwning', 'wzByobu', 'wzNobori', 'wzSenjafuda', 'wzAndon', 'wzTenugui', 'wzShogi',
  'wzNoshi', 'wzTorii', 'wzUchiwa', 'wzSudare',
  'curtain', 'condensed', 'puzzle', 'tiles', 'xbPolyTrack', 'xbIsoStack',
]

/** The engine's layouts that write downwards. */
export const DOWNWARDS = [
  'vcols', 'gloss', 'circle', 'knRhythmCuts', 'knReflow', 'hanko', 'panels', 'rain', 'columnsBig', 'halfVertical',
  'magazine', 'contents', 'poster', 'ema', 'newspaper', 'bookSpine', 'postcard', 'letterPaper', 'chochin', 'noren',
  'tanzaku', 'omikuji', 'kakejiku', 'karuta', 'tyCropGiant', 'tyCross', 'tyVRuler', 'xdMirrorAxis', 'tzHook',
  'wzShikishi', 'wzBanzuke', 'wzChikkan',
]

/** `base`: as it is by where she stands; `plan`: with no face under it. */
interface Planned { segments: Film['segments'], media: Film['media'], looks: string, key: string, seen: string, base: Plan, plan: Plan }
/** The last ones: the page, an export and an agent may each look at another film, an agent at as many as a sheet has. */
let made: Planned[] = []
const KEPT = 30
/** How much of a cut its words take to come, and to go, at most. */
const [COMING, GOING] = [0.3, 0.2]

/** The design of `film`: as it is at `time`, else each cut as it is in its middle. */
const planned = (film: Film, J: Engine, time?: number): Plan => (film.lettering!.colours ? designOf(film, J) : suited(designOf(film, J), film, J, time))

function designOf(film: Film, J: Engine): Plan {
  const { lettering, frame } = film
  const stand = standsMost(film)
  const looks = JSON.stringify([lettering, frame.width, frame.height, frame.fps, film.seconds, film.words?.language, lettering!.place !== 'behind' && stand])
  const seen = lettering!.place === 'behind' ? '' : knownOf(film)
  const same = made.find(each => each.segments === film.segments && each.media === film.media && each.looks === looks && each.seen === seen)
  if (same) {
    if (made[0] !== same) made = [same, ...made.filter(each => each !== same)]
    return same.plan
  }
  const { lines, of } = linesFor(film)
  const beats = pulseOf(film)?.beats ?? []
  const [width, height] = designed(frame)
  beside = lettering!.place === 'sides' ? roomBeside({ ...film, stand }, [width, height]) : null
  // Before her the letters keep under her face, laid out for a frame that is only so high.
  const y = lettering!.place === 'front' ? underFace(stand, [width, height]) : 0
  const key = JSON.stringify([lines, of.map(segment => segment && [segment.id, segment.take, segment.layout]), beats, beside, y])
  const had = made.find(each => each.looks === looks && each.key === key)?.base
  const base = had ?? under(asOneself(J, projectOf(film, lettering!, lines, of, J, [width, height - y]), of, project => J.plan(project, beats.length > 1 ? { beats, duration: film.seconds } : null)), y)
  if (!had) read(base)
  const plan = lettering!.place === 'behind' ? base : besideFaces(base, film)
  made = [{ segments: film.segments, media: film.media, looks, key, seen, base, plan }, ...made.filter(each => each.base !== base)].slice(0, KEPT)
  return plan
}

/** `plan` with those of its cuts that would lie over a face, as the shots there see it, in the room beside that. */
function besideFaces(plan: Plan, film: Film): Plan {
  const size = [plan.W, plan.H] as const
  let moved = false
  const cuts = plan.cuts.map(cut => {
    if (cut.line < 0 || !cut.zone || cut.words.length === 0) return cut
    const head = headsIn(film, cut.start, cut.end)
    const own = [cut.zone, ...(cut.companion?.zone ? [cut.companion.zone] : [])]
    if (!head || !own.some(zone => liesOver(zone, head, size))) return cut
    const whole = film.lettering!.place === 'front' && largestAbout(head, size)
    const room = whole ? [whole, whole] : film.lettering!.place === 'front' ? null : roomAbout(head, size)
    if (!room) return cut
    moved = true
    // One half alone goes where there is more room, or by turns as the design has it.
    const at = cut.companion ? 0 : cut.zone.side === 'right' || cut.zone.side === 'bottom' ? 1 : 0
    return { ...cut, zone: room[at], ...(cut.companion ? { companion: { ...cut.companion, zone: room[1] } } : {}) }
  })
  return moved ? { ...plan, cuts } : plan
}

/** Read less well than this, letters want other colours; so well those are read without doubt. */
const [LEAST_READ, WELL_READ] = [3, 4.5]
/** The colours a cut has from a time on. */
type Turn = { at: number, scheme: number }
const suitedTo = new WeakMap<Plan, { tones: readonly Tone[], turns: Turn[][], turnsOf: (tones: readonly Tone[]) => Turn[][], style: Plan['style'], plans: Map<string, Plan> }>()

/**
 * The colours of a design are chosen to be read on its own ground. Where a backdrop covers that and they are not read on
 * it, they are those the same style has for such a ground; the rest of the design stays. Each cut as it is at `time`,
 * else in its middle.
 */
function suited(plan: Plan, film: Film, J: Engine, time?: number): Plan {
  const tones = tonesOf(film)
  if (tones.length === 0) return plan
  let had = suitedTo.get(plan)
  if (!had) {
    const schemes = [...plan.style.schemes]
    suitedTo.set(plan, had = { tones: [], turns: [], turnsOf: turnsFor(plan, schemes, J), style: { ...plan.style, schemes }, plans: new Map() })
  }
  if (had.tones !== tones) Object.assign(had, { tones, turns: had.turnsOf(tones) })
  const { style, turns, plans } = had
  const now = plan.cuts.map(({ start, end }, index) => turns[index].findLast(({ at }) => at <= (time ?? (start + end) / 2))!.scheme)
  if (now.every((scheme, index) => scheme === plan.cuts[index].scheme % plan.style.schemes.length)) return plan
  const key = now.join()
  let made = plans.get(key)
  if (!made) {
    made = { ...plan, style, cuts: plan.cuts.map((cut, index) => (now[index] === cut.scheme ? cut : { ...cut, scheme: now[index], ...(cut.companion ? { companion: { ...cut.companion, scheme: now[index] } } : {}) })) }
    plans.set(key, made)
  }
  return made
}

/** Tells the colours of each cut of `plan` before the tones it is given, new ones put at the end of `schemes`. Those of a cut change once at the most: where that is not enough, they are such as are read on both. */
function turnsFor(plan: Plan, schemes: Scheme[], J: Engine): (tones: readonly Tone[]) => Turn[][] {
  const own = plan.style.schemes
  const made = new Map<string, number>()
  /** What the measure of contrast gives a dark ground too much by: a deep red on near black has 3 and is hardly read. */
  const over = (ground: string) => (J.contrast(ground, '#000000') < 4.6 ? 4 / 3 : 1)
  const contrast = (colour: string, ground: string) => J.contrast(colour, ground) / over(ground)
  const readOn = (colour: string, on: readonly Tone[]) => Math.min(...on.map(tone => contrast(colour, tone.colour)))
  /** `colour` neither dark nor light. */
  const between = (colour: string) => {
    const light = (one: string) => J.contrast(one, '#000000') / 4.6
    const end = light(colour) > 1 ? '#000000' : '#FFFFFF'
    let [low, high] = [0, 1]
    for (let step = 0; step < 8; step += 1) {
      const share = (low + high) / 2
      if (light(J.mix(colour, end, share)) > 1 === light(colour) > 1) low = share
      else high = share
    }
    return J.mix(colour, end, high)
  }
  /** What else is written or drawn with is seen there too; `share`: so much of what is usual is enough. */
  const fitted = (scheme: Scheme, on: readonly Tone[], share = 1): Scheme => {
    const seen = (colour: string, least: number) => {
      if (readOn(colour, on) >= least * share) return colour
      const worst = on.reduce((worst, tone) => (contrast(colour, tone.colour) < contrast(colour, worst.colour) ? tone : worst))
      const moved = J.fitContrast(colour, worst.colour, least * over(worst.colour))
      return readOn(moved, on) >= least * 0.98 ? moved : between(colour)
    }
    const { sub, accent, accent2, ghostA, ghostB, grad } = scheme
    return { ...scheme, sub: seen(sub, 3), accent: seen(accent, 2.4), accent2: seen(accent2, 2.4), ghostA: seen(ghostA, 1.35), ghostB: seen(ghostB, 1.35), ...(grad ? { grad: grad.map(colour => seen(colour, 2.4)) } : {}) }
  }
  const put = (scheme: Scheme) => {
    const key = JSON.stringify(scheme)
    if (!made.has(key)) made.set(key, schemes.push(scheme) - 1)
    return made.get(key)!
  }
  const turned = ({ bg: fg, fg: bg, ...rest }: Scheme): Scheme => ({ ...rest, bg, fg, sub: J.mix(fg, bg, 0.25), dim: J.mix(bg, fg, 0.12), ink: rest.ink === bg ? fg : rest.ink })
  /** The colours that are read on all of `on`: those it has; others of the style; words in the colour of a ground on that of the words. */
  const chosen = (first: number, on: readonly Tone[]): { read: number, scheme: () => number } | null => {
    // On its own ground a style is as it was made.
    const covered = on.filter(({ colour }) => colour !== own[first].bg)
    const read = readOn(own[first].fg, covered)
    if (read >= LEAST_READ) {
      return { read: Math.min(WELL_READ, read), scheme: () => {
        // Some of its words are in its other colours: only what is hardly seen is made to be.
        const seen = fitted(own[first], covered, 0.8)
        return JSON.stringify(seen) === JSON.stringify(own[first]) ? first : put(seen)
      } }
    }
    const well = (one: Scheme) => Math.min(WELL_READ, readOn(one.fg, on))
    const best = [...own, turned(own[first]), ...own.map(turned)].reduce((best, each) => (well(each) > well(best) ? each : best))
    return well(best) >= LEAST_READ ? { read: well(best), scheme: () => put(fitted(best, on)) } : null
  }
  const turnsBefore = ({ scheme, start, end }: Plan['cuts'][number], there: readonly Tone[]): Turn[] => {
    const first = scheme % own.length
    const always = (scheme: number) => [{ at: -Infinity, scheme }]
    if (there.length === 0) return always(first)
    // Between them its own ground is seen.
    const on: Tone[] = []
    let until = start
    for (const tone of [...there, { from: end, to: end, colour: own[first].bg }]) {
      if (tone.from > until + 0.01) on.push({ from: until, to: tone.from, colour: own[first].bg })
      if (tone.to > tone.from) on.push(tone)
      until = tone.to
    }
    const one = chosen(first, on)
    if (one) return always(one.scheme())
    const two = on.slice(1).flatMap((tone, index) => {
      const [before, after] = [chosen(first, on.slice(0, index + 1)), chosen(first, on.slice(index + 1))]
      return before && after ? [{ read: Math.min(before.read, after.read), at: tone.from, before, after }] : []
    })
    if (two.length > 0) {
      const { at, before, after } = two.reduce((best, each) => (each.read > best.read ? each : best))
      return [{ at: -Infinity, scheme: before.scheme() }, { at, scheme: after.scheme() }]
    }
    // It goes to and fro, or is neither dark nor light. Where no colour is read on all, the one that is for the longest.
    const { bg, fg, ...rest } = own[first]
    const both: Scheme = { ...rest, bg, fg: between(fg), ink: rest.ink === fg ? between(fg) : rest.ink }
    const long = (one: Scheme) => on.reduce((sum, tone) => sum + (contrast(one.fg, tone.colour) >= LEAST_READ ? Math.min(end, tone.to) - Math.max(start, tone.from) : 0), 0)
    // Before what is neither dark nor light it takes a little more.
    const more = on.map(({ colour }): Scheme => ({ ...own[first], fg: J.fitContrast(own[first].fg, colour, (LEAST_READ + 0.1) * over(colour)) }))
    const best = [both, own[first], ...own, ...own.map(turned), ...more].reduce((best, each) => (long(each) > long(best) + 0.01 ? each : best))
    return always(best === own[first] ? first : put(fitted(best, on)))
  }
  // The tones of a long film come to be known bit by bit: only the cuts before those that are new are done anew.
  const had = plan.cuts.map(() => ({ by: '', turns: [] as Turn[] }))
  return tones => plan.cuts.map((cut, index) => {
    const there = tones.filter(({ from, to }) => from < cut.end && to > cut.start)
    const by = JSON.stringify(there)
    if (had[index].by !== by) had[index] = { by, turns: turnsBefore(cut, there) }
    return had[index].turns
  })
}

/**
 * Plans, by `plan`, with the design of each line drawn by what the line is, not by the how manieth: one put in or taken
 * out leaves the others theirs.
 */
function asOneself(J: Engine, project: object & { seed?: unknown }, of: (Segment | null)[], plan: (project: object) => Plan): Plan {
  const { h } = J
  const numbers = of.map((segment, index) => numberOf(segment?.id ?? `before ${of[index + 1]?.id}`))
  J.h = (seed, line, ...more) => h(seed, seed === project.seed && more.length > 0 ? numbers[line - 1] ?? line : line, ...more)
  try { return plan(project) } finally { J.h = h }
}
const numberOf = (text: string) => [...text].reduce((sum, letter) => Math.imul(sum ^ letter.codePointAt(0)!, 16777619) >>> 0, 2166136261)

/** Has the letters of `plan` in the frame it was made for, `y` down in one that is so much higher; what is behind them fills that. */
function under(plan: Plan, y: number): Plan {
  if (!y) return plan
  const zone = { x: 0, y, w: plan.W, h: plan.H }
  for (const cut of plan.cuts) cut.zone = { ...zone }
  return Object.assign(plan, { H: plan.H + y, centerFree: true })
}

/**
 * Words are there to be read, for as long as their caption is there: the engine takes a long one off early, with only
 * what is behind it after; and what comes slowly and goes early in a short cut leaves the words most of it.
 */
function read(plan: Plan) {
  for (const { index, interlude, end, visEnd } of plan.lines) {
    if (interlude || visEnd >= end) continue
    plan.cuts = plan.cuts.filter(cut => cut.line !== index || cut.layout !== 'interlude')
    const last = plan.cuts.filter(cut => cut.line === index).at(-1)
    if (last) for (const cut of [last, last.companion]) if (cut) Object.assign(cut, { end, dur: end - cut.start })
  }
  plan.cuts.forEach((cut, index) => {
    cut.index = index
    if (cut.line >= 0) for (const each of [cut, cut.companion]) if (each) [each.inDur, each.outDur] = [Math.min(each.inDur, Math.max(0.12, each.dur * COMING)), Math.min(each.outDur, each.dur * GOING)]
  })
}

function projectOf(film: Film, look: Lettering, lines: Line[], of: (Segment | null)[], J: Engine, size: [number, number]) {
  const usual = J.defaultProject()
  const text = lines.map(({ text }) => text).join(' ')
  const said = film.words?.language
  const seen = J.detectLang(text)
  // Chinese that could be of either kind is taken to be simplified.
  const lang = said === 'ja' ? 'ja' : seen.startsWith('zh') || (said === 'zh' && seen === 'ja') ? J.detectLang(`${text}们`) : seen
  const base = { ...usual, extra: true, extra2: true, typo: true, kinetic: true, wa: true }
  const random = randomFrom(look.take * 7919 + 17)
  const rolled = J.omakase(base, random, look.direction === 'free' ? null : look.direction)
  const much = look.much * 2
  const fx = { ...rolled.fx }
  for (const name of ['motion', 'glitch', 'chroma', 'decor', 'density', 'bgSwitch']) fx[name] = Math.min(1, Number(fx[name]) * much)
  const enabled = rolled.enabled as Record<string, Record<string, boolean>>
  if (look.place !== 'behind') for (const name of Object.keys(J.TRANS)) if (!CLEAR.includes(name)) (enabled.trans ??= {})[name] = false
  // Beside her there is no room for letters that go over the edges.
  if (look.place === 'sides') Object.assign(enabled.layout, { huge: false })
  // Nor where the room is low, for those written downwards; and over the whole frame those are where she is, hidden.
  if (look.place !== 'sides' || beside?.some(({ w, h }) => w > h * 1.4)) for (const name of DOWNWARDS) enabled.layout[name] = false
  if (look.place === 'front') {
    for (const name of BOARDS) enabled.layout[name] = false
    // The one that shows the words themselves.
    ;(enabled.bg ??= {}).bigChar = false
  }
  const colours = look.colours && { enabled: true, bg: look.colours.ground, fg: look.colours.text, sub: look.colours.text, accentOn: true, accent: look.colours.accent, ghostA: look.colours.accent, ghostB: look.colours.text }
  return {
    ...base, ...rolled,
    ...(look.style && Object.hasOwn(J.STYLES, look.style) ? { style: look.style } : {}),
    // Each cut comes on the beat, not on the next drawing of twelve a second; none of a camera's marks.
    fx: { ...fx, koma: 0, onTwos: false, hud: 'off', flash: look.much > 0.25 && fx.flash === true },
    colors: colours ?? (look.style ? { enabled: false } : rolled.colors),
    lyrics: { lines, meta: {} },
    lang,
    aspect: size,
    fps: film.frame.fps,
    centerFree: look.place === 'sides',
    unify: true,
    typeset: false,
    timing: { bpm: 0, offset: 0, snap: true, tail: 0, lineTimes: {}, lastDur: film.seconds - (lines.at(-1)?.lrc ?? 0) },
    overrides: Object.fromEntries(of.flatMap((segment, index) => (segment && (segment.take || segment.layout) ? [[index, { ...(segment.take ? { reroll: segment.take } : {}), ...(segment.layout && Object.hasOwn(J.LAYOUTS, segment.layout) ? { layout: segment.layout } : {}) }]] : []))),
  }
}

/** One that draws what is behind the letters alone when it is told to, with all that goes over the whole frame. */
let renderer: Renderer & { ground: boolean } | null = null
function rendererOf(J: Engine) {
  if (renderer) return renderer
  // Its grain and its paper are the same each time the studio is open.
  const steady = <T,>(draw: () => T): T => {
    const { random } = Math
    Math.random = randomFrom(1)
    try { return draw() } finally { Math.random = random }
  }
  class Layered extends J.Renderer {
    ground = false
    drawCut = (env: { layer?: string | null }) => super.drawCut(this.ground ? Object.assign(env, { layer: 'back' }) : env)
    drawMorph = (...all: unknown[]) => { if (!this.ground) super.drawMorph(...all) }
    // Where the letters are is asked, and kept, by the first who draws; the ground has none.
    morphLogs = (...all: unknown[]) => (this.ground ? { A: [], B: [] } : super.morphLogs(...all))
    paper = (...all: unknown[]) => steady(() => super.paper(...all))
  }
  return renderer = steady(() => new Layered())
}

/** Of the page's own canvases: the engine lays its effects on others of these, by this one's ways. */
let sheet: CanvasRenderingContext2D | null = null

/**
 * What of it is drawn over all of `context`: `all` at once, or in parts the `ground` with what is behind the letters,
 * or that alone (`back`), and the letters (`front`).
 */
export type Pass = 'all' | 'ground' | 'back' | 'front'

export function drawLettering(context: Context, film: Film, time: number, pass: Pass, share = 1, at = time): void {
  if (!engine || !film.lettering) return
  // Its own ground stays as it is: only what covers it asks for other colours. Where nothing does and none of the words
  // that are seen have others, all is as it was made; else the words go over that.
  const design = designOf(film, engine)
  let plan = pass === 'ground' ? design : planned(film, engine, at)
  if (pass === 'all' && plan !== design) {
    if (plan.cuts.some((cut, index) => cut !== design.cuts[index] && isNear(cut, at) && cut.scheme !== design.cuts[index].scheme % design.style.schemes.length)) {
      for (const part of ['ground', 'front'] as const) drawLettering(context, film, time, part, share, at)
      return
    }
    plan = design
  }
  const { width, height } = context.canvas
  sheet ??= document.createElement('canvas').getContext('2d')!
  if (sheet.canvas.width !== width || sheet.canvas.height !== height) Object.assign(sheet.canvas, { width, height })
  const drawer = rendererOf(engine)
  drawer.ground = pass === 'ground'
  through = pass !== 'all' && pass !== 'ground'
  drawer.frame(sheet, plan, time, { scale: height / plan.H, transparent: through, ...(pass === 'back' || pass === 'front' ? { layer: pass } : {}) })
  context.save()
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalAlpha = share
  context.drawImage(sheet.canvas, 0, 0)
  context.restore()
}

/** The styles there are, each with its colours; none before the engine is there. */
export const stylesThere = (): { key: string, colours: Scheme }[] => engine?.STYLE_ORDER.map(key => ({ key, colours: engine!.STYLES[key].schemes[0] })) ?? []

/** All of `film`'s design; null before the engine is there. */
export const planOf = (film: Film, time?: number): Plan | null => (engine && film.lettering ? planned(film, engine, time) : null)

/** When the cuts are that are seen at `times`, so that what is behind them is looked at (tones.ts); none before the engine is there. */
export const spansAt = (film: Film, times: readonly number[]): (readonly [number, number])[] => planOf(film)?.cuts.filter(cut => times.some(time => isNear(cut, time))).map(({ start, end }) => [start, end] as const) ?? []
/** So long (s) one cut may still be seen beside the next. */
const AROUND = 1.5
const isNear = ({ start, end }: { start: number, end: number }, time: number) => time > start - AROUND && time < end + AROUND

/** What became of one caption: its cuts one after the other, each with the engine's name of how it is laid out and what is on it, beside her in two halves; and how it takes the place of the one before, when not at once. */
export interface CutTold { from: number, to: number, pattern: string, words: string[], comes?: string }

/** The cuts of `film`'s design by the caption they are of; none before the engine is there. */
export function cutsOf(film: Film): Map<string, CutTold[]> {
  const told = new Map<string, CutTold[]>()
  if (!engine || !film.lettering) return told
  const { of } = linesFor(film)
  for (const { line, start, end, layout, text, companion, trans } of planned(film, engine).cuts) {
    const id = of[line]?.id
    if (id === undefined) continue
    const cut = { from: Math.round(start * 100) / 100, to: Math.round(end * 100) / 100, pattern: layout, words: [text, ...(companion ? [companion.text] : [])], ...(trans ? { comes: trans } : {}) }
    told.set(id, [...told.get(id) ?? [], cut])
  }
  return told
}

/** What style `film`'s design has, and the colours of it that are seen the longest; null before the engine is there. */
export function styleOf(film: Film): { key: string, colours: Scheme } | null {
  if (!engine || !film.lettering) return null
  const { styleKey, style: { schemes }, cuts } = planned(film, engine)
  const seen = schemes.map((_, index) => cuts.reduce((sum, cut) => sum + (cut.line >= 0 && cut.scheme === index ? cut.end - cut.start : 0), 0))
  return { key: styleKey, colours: schemes[Math.max(0, seen.indexOf(Math.max(...seen)))] }
}
