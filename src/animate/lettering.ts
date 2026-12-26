// The captions as moving lettering: each is set as large type that comes, moves and goes with the words and the beats,
// with a ground of its own. It is drawn by JIZURA (vendor/jizura), which is told what is said and when, and one of its
// designs by a number: the same film is drawn the same each time.

import type { Context } from './backdrops.ts'
import type { Film, Lettering, Segment } from './document.ts'
import { standsMost } from './cast.ts'
import { endOf } from './document.ts'
import { pulseOf } from './pulse.ts'

/** What of the engine is used here. */
interface Scheme { bg: string, fg: string, accent: string }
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
interface Zone { x: number, y: number, w: number, h: number, side?: string }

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

interface Planned { segments: Film['segments'], media: Film['media'], looks: string, key: string, plan: Plan }
/** The last ones: the page, an export and an agent may each look at another film, an agent at as many as a sheet has. */
let made: Planned[] = []
const KEPT = 30
/** How much of a cut its words take to come, and to go, at most. */
const [COMING, GOING] = [0.3, 0.2]

function planned(film: Film, J: Engine): Plan {
  const { lettering, frame } = film
  const stand = standsMost(film)
  const looks = JSON.stringify([lettering, frame.width, frame.height, frame.fps, film.seconds, film.words?.language, lettering!.place !== 'behind' && stand])
  const same = made.find(each => each.segments === film.segments && each.media === film.media && each.looks === looks)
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
  const plan = made.find(each => each.looks === looks && each.key === key)?.plan ?? under(asOneself(J, projectOf(film, lettering!, lines, of, J, [width, height - y]), of, project => J.plan(project, beats.length > 1 ? { beats, duration: film.seconds } : null)), y)
  read(plan)
  made = [{ segments: film.segments, media: film.media, looks, key, plan }, ...made.filter(each => each.plan !== plan)].slice(0, KEPT)
  return plan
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

export function drawLettering(context: Context, film: Film, time: number, pass: Pass, share = 1): void {
  if (!engine || !film.lettering) return
  const plan = planned(film, engine)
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
export const planOf = (film: Film): Plan | null => (engine && film.lettering ? planned(film, engine) : null)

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
