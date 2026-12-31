// One frame of a film on a canvas: what stands behind her, then her, both as the shot there is sees them; then what is
// before all of it, and the words. A scene before it that works on the picture (../scenes/uses.ts) is given what is under it.
// The same for the preview at its size and for the export at the film's. An action is she alone, on nothing.

import type { Backdrops, Context, Still } from './backdrops.ts'
import type { Drawn } from './camera.ts'
import type { Blend, Film, Segment } from './document.ts'
import type { Who } from './cast.ts'
import type { Pictures } from '../scenes/room.ts'
import type { Placed } from './changing.ts'
import { dimAt, fillsAt, largeAs, opacityAt, placeAt } from './changing.ts'
import { type Box, highAt, leftIn, placeOf, viewAt } from './camera.ts'
import { drawCaptions } from './captions.ts'
import { carried } from './entrances.ts'
import { comes, filmOf, idOf, inOrder, seenOf, standing, visitBy, wholeFilm, whoOf } from './cast.ts'
import { along, type Covers } from './covers.ts'
import { endOf } from './document.ts'
import { around } from './lens.ts'
import { isPart, partsOf } from '../scenes/parts.ts'
import { alsoAt, behindAt, frontAt, isOnThem, maskFor, onlyOf, onSide, sidesFor, worksOn, type Of } from './sides.ts'
import { type Natural, textStill } from './texts.ts'
import { isTurned } from './turned.ts'
import { dropAlpha, redAlpha } from './redAlpha.ts'
import { drawLettering, type Pass } from './lettering.ts'

/** How long a backdrop takes to come over the one before, seconds, when they meet and it does not say. */
const MEETING = 0

/** She as she is drawn now, and what is known of her (figureRun.ts); `sign` puts the mark on the picture that her maker asks for, or only on `part` of it. */
export type Shown = Drawn & { readonly canvas: HTMLCanvasElement, readonly signKey?: string, sign?: (context: Context, film: Film, time: number, part?: boolean) => void, readonly cast?: ReadonlyMap<Who, Shown>, /** Where each of `asked` (../scenes/parts.ts) is seen on the canvas now, by red, green and blue, the others black: to be taken at once. Null while there is none; nobody has it whose parts are not known. */ parts?: (asked: readonly string[]) => CanvasImageSource | null }

/** Those of `run`'s film who are seen at `time`, or with `soon` come right after, the farthest back first, each with the film as it is of them, where they stand then. */
export function onStage<T extends Shown>(film: Film, run: T, time: number, soon = false): { who: Who, run: T, film: Film, share: number }[] {
  film = wholeFilm(film)
  if (film.action) return [{ who: undefined, run, film, share: 1 }]
  return inOrder(film).flatMap(who => {
    const one = who === undefined ? run : run.cast?.get(who) as T | undefined
    const there = seenOf(film, who, time)
    const share = there * leftIn(film, who, time)
    // Whom a shot leaves out moves on: the next one may have them again.
    return one && (share > 0 || (soon && (there > 0 || comes(film, who, time)))) ? [{ who, run: one, film: standing(filmOf(film, who), time), share }] : []
  })
}

/** Those who are to be drawn for `time`: seen then, or on a side of a cut that is shown with it; each as high (px) as the nearest of them needs in a picture `height` high. */
export function castFor<T extends Shown>(film: Film, run: T, time: number, height: number, soon = false): { who: Who, run: T, film: Film, share: number, high: number }[] {
  const all = new Map<Who, { who: Who, run: T, film: Film, share: number, high: number }>()
  for (const at of [time, ...alsoAt(film, time)]) {
    for (const one of onStage(film, run, at, soon && at === time)) {
      const high = highAt(one.film, at, one.run, height)
      const had = all.get(one.who)
      if (!had) all.set(one.who, { ...one, high })
      else Object.assign(had, { share: Math.max(had.share, one.share), high: Math.max(had.high, high) })
    }
  }
  return [...all.values()]
}

type Stills = Pick<Backdrops, 'still' | 'says'> & Partial<Pick<Backdrops, 'mask'>>

/** How much of `segment` there is at `time`, while it comes or goes. */
export function shareOf(segment: Segment, time: number): number {
  const [into, out] = [segment.fadeIn ?? MEETING, segment.fadeOut ?? 0]
  return Math.max(0, Math.min(1, into > 0 ? (time - segment.start) / into : 1, out > 0 ? (endOf(segment) - time) / out : 1))
}

const AS: Record<Blend, GlobalCompositeOperation> = { 'overlay': 'overlay', 'soft-light': 'soft-light', 'screen': 'screen', 'add': 'lighter', 'multiply': 'multiply' }
/** Whether one that covers the picture hides what is under it. */
const covers = (film: Film, segment: Segment, time: number) => opacityAt(segment, time) === 1 && !segment.blend && !maskFor(film, segment) && onlyOf(film, segment) === undefined

/** What is masked is drawn by itself first, and so are the figures it is masked by: a page for each, as large as the picture is. */
const pages = new Map<string, OffscreenCanvasRenderingContext2D>()
/** The preview and an export may go on at once, each of its own size. */
const MOST_PAGES = 16
/** Lets go of them: they are made again where they are needed. */
export const dropPages = (): void => { pages.clear(); dropAlpha() }
function pageFor(name: 'layer' | 'figures' | 'dark' | 'covers' | 'covered' | 'contact' | 'shape' | 'shaded', { width, height }: { width: number, height: number }): OffscreenCanvasRenderingContext2D {
  const key = `${name} ${width} ${height}`
  const page = pages.get(key) ?? new OffscreenCanvas(width, height).getContext('2d')!
  pages.delete(key)
  pages.set(key, page)
  if (pages.size > MOST_PAGES) pages.delete(pages.keys().next().value!)
  page.globalCompositeOperation = 'source-over'
  page.globalAlpha = 1
  page.imageSmoothingQuality = 'high'
  page.setTransform(1, 0, 0, 1, 0, 0)
  page.clearRect(0, 0, width, height)
  return page
}

/** Draws one so large as `still` lies: at `place`, or filling the frame; what is over is cut off evenly. `own`: how large what is drawn is, where that is not `still`. */
function drawn(into: Context, place: Placed | null, still: Natural, frame: Film['frame'], draw: (x: number, y: number, width: number, height: number) => void, own: { width: number, height: number } = still): void {
  const { width: wide, height: high } = place ? largeAs(place, still, frame) : frame
  const scale = Math.max(wide / own.width, high / own.height)
  const [width, height] = [own.width * scale, own.height * scale]
  if (!place) return draw((frame.width - width) / 2, (frame.height - height) / 2, width, height)
  const seen = into.getTransform()
  into.translate(place.x * frame.width, place.y * frame.height)
  into.rotate((place.angle ?? 0) * Math.PI / 180)
  if (place.flip) into.scale(-1, 1)
  draw(-width / 2, -height / 2, width, height)
  into.setTransform(seen)
}

/** How far (heights of the frame) the shadow of the figures goes on what stands before them, and how far down it is. */
const [CONTACT, LOWER] = [0.11, 0.02]
/** Their shadow, as dark as `shaded` takes it, on a page of its own; `visible`: they as far as what stands before them leaves them free, a height of the frame `high` px. */
function contactOf(visible: OffscreenCanvas, shaded: CanvasImageSource, high: number): CanvasImageSource {
  const { width, height } = visible
  const page = pageFor('contact', visible)
  // A shadow alone, soft: what throws it is beside the page.
  page.shadowColor = '#000'
  page.shadowBlur = CONTACT * high
  page.shadowOffsetX = width
  page.shadowOffsetY = LOWER * high
  // Along the edge half of a soft shadow is gone: twice, it is as dark there as is said.
  for (let time = 0; time < 2; time += 1) page.drawImage(visible, -width, 0, width, height)
  page.shadowColor = 'transparent'
  page.shadowBlur = page.shadowOffsetX = page.shadowOffsetY = 0
  page.globalCompositeOperation = 'destination-in'
  page.drawImage(shaded, 0, 0)
  return page.canvas
}

/** Whether there is all of it wherever it lies: what is known without looking. */
const isSolid = (film: Film, { kind, media }: Segment): boolean => kind === 'video' || /^jpe?g$/.test(film.media[media!]?.ext ?? '')

/** What there is of `segment`, or of it what `covers` says, on a page of its own; null while the picture that says so is not there. */
function shapeOf(context: Context, film: Film, segment: Segment, at: number, still: Still & Natural, backdrops: Stills, near: (page: Context) => void, covers: Covers = 'all'): Context | null {
  const by = typeof covers === 'string' && covers !== 'all' ? backdrops.mask?.(covers) ?? null : null
  if (typeof covers === 'string' && covers !== 'all' && !by) return null
  const mask = segment.mask === undefined ? null : backdrops.mask?.(segment.mask) ?? null
  const place = placeAt(segment, at)
  const page = pageFor('shape', context.canvas)
  near(page)
  drawn(page, place, still, film.frame, (...to) => {
    if (typeof covers === 'object') along(page, covers, ...to)
    else {
      page.beginPath()
      page.rect(...to)
    }
    // Of two frames of a video each is there in part: between them there is all of it.
    if (still.crossed || isSolid(film, segment)) page.fill()
    else {
      page.save()
      page.clip()
      still.draw(page, ...to)
      page.restore()
    }
    page.globalCompositeOperation = 'destination-in'
    if (by) page.drawImage(by, ...to)
  })
  if (mask) drawn(page, place, still, film.frame, (...to) => page.drawImage(mask, ...to), mask)
  page.setTransform(1, 0, 0, 1, 0, 0)
  return page
}

/** Of what lies higher only where there is all of it hides what is under it: a light or a haze there leaves the desk where it was. So often what is there in part is taken by itself. */
const SHARPER = 4

/** What of the backdrops at `at` stands before the figures (covers.ts), as large and leaning as `near` has a page see them, and of it as much as takes their shadow; null for nothing. */
function covering(context: Context, film: Film, at: number, side: boolean, backdrops: Stills | null, near: (page: Context) => void): { covers: CanvasImageSource, shaded: CanvasImageSource | null } | null {
  const behind = behindAt(film, at)
  if (!backdrops || !behind.some(({ covers }) => covers !== undefined)) return null
  const page = pageFor('covers', context.canvas)
  // Each takes the shadow by itself: a desk does where the railing over it does not.
  const shaded = behind.some(({ covers, contact }) => covers !== undefined && contact) ? pageFor('shaded', context.canvas) : null
  const put = (page: Context, shape: Context, as: GlobalCompositeOperation, much: number) => {
    page.globalCompositeOperation = as
    page.globalAlpha = much
    page.drawImage(shape.canvas, 0, 0)
  }
  /** Of what covers something: which layer it lies on. */
  let layer: number | null = null
  for (const segment of behind) {
    const still = backdrops.still(segment)
    if (!still) continue
    const { covers } = segment
    const [there, opacity] = [side ? 1 : shareOf(segment, at), opacityAt(segment, at)]
    if (layer !== null && !segment.blend && segment.kind !== 'text') {
      const shape = shapeOf(context, film, segment, at, still, backdrops, near)
      const higher = (segment.layer ?? 0) !== layer
      if (shape && higher && !(isSolid(film, segment) && segment.mask === undefined)) {
        shape.globalCompositeOperation = 'destination-in'
        for (let time = 0; time < SHARPER; time += 1) shape.drawImage(shape.canvas, 0, 0)
      }
      if (shape) for (const each of shaded ? [page, shaded] : [page]) put(each, shape, 'destination-out', there * (higher ? opacity ** 2 ** SHARPER : opacity))
    }
    if (covers === undefined) continue
    const shape = shapeOf(context, film, segment, at, still, backdrops, near, covers)
    if (!shape) continue
    layer = segment.layer ?? 0
    // Where one passes over into another, the two together are all of it.
    put(page, shape, 'lighter', there * opacity)
    if (shaded && segment.contact) put(shaded, shape, 'lighter', there * opacity * segment.contact)
  }
  return layer === null ? null : { covers: page.canvas, shaded: shaded?.canvas ?? null }
}

/** Of everyone who is seen: the one called `of` as far as those nearer than them leave them free, those farther back than that one, or those nearer. */
interface Some { of: string, take: 'one' | 'farther' | 'nearer' }

/** Lays `segment` over what is there. `all`: it neither comes nor goes; `figures` draws them alone, for one masked by them, or that is for one of them: those nearer stand before it. */
function lay(context: Context, film: Film, segment: Segment, time: number, backdrops: Stills | null, { all = false, of, figures }: { all?: boolean, of?: Of, figures?: (context: Context, some?: Some, parts?: readonly string[]) => void } = {}): void {
  const { frame } = film
  const still: (Still & Natural) | null | undefined = segment.kind === 'text' ? textStill(film, segment) : backdrops?.still(segment, of)
  if (!still) return
  const place = placeAt(segment, time)
  const { blend } = segment
  const [mask, only] = [maskFor(film, segment), onlyOf(film, segment)]
  const byPart = isPart(mask)
  const byFigures = mask === 'figures' || mask === 'around'
  const nearer = only !== undefined && anyNearer(film, only)
  const onThem = isOnThem(film, segment)
  // One whose picture is not there is seen whole.
  const picture = mask === undefined || byFigures || byPart ? null : backdrops?.mask?.(mask) ?? null
  context.globalAlpha = (all ? 1 : shareOf(segment, time)) * opacityAt(segment, time)
  context.globalCompositeOperation = blend ? AS[blend] : 'source-over'
  // Letters lie over their own edges: seen in part, or blended, they are one. So are two frames of a video that pass over into each other.
  const dim = dimAt(segment, time)
  const asOne = dim > 0 || still.crossed || (segment.kind === 'text' && (context.globalAlpha < 1 || blend !== undefined))
  if (!byFigures && !byPart && !picture && !nearer && !onThem && !asOne) {
    drawn(context, place, still, frame, (...at) => still.draw(context, ...at))
  } else {
    const page = pageFor('layer', context.canvas)
    const seen = context.getTransform()
    page.setTransform(seen)
    drawn(page, place, still, frame, (...at) => still.draw(page, ...at))
    if (dim > 0) {
      page.setTransform(1, 0, 0, 1, 0, 0)
      page.globalCompositeOperation = 'source-atop'
      page.globalAlpha = dim
      page.fillStyle = '#000'
      page.fillRect(0, 0, page.canvas.width, page.canvas.height)
      page.globalAlpha = 1
      page.globalCompositeOperation = 'source-over'
      page.setTransform(seen)
    }
    const by = (as: GlobalCompositeOperation, some?: Some, part?: string) => {
      const alone = pageFor('figures', context.canvas)
      figures?.(alone, some, part === undefined ? undefined : [part])
      page.globalCompositeOperation = as
      page.setTransform(1, 0, 0, 1, 0, 0)
      page.drawImage(part === undefined ? alone.canvas : redAlpha(alone), 0, 0)
    }
    if (picture) {
      page.globalCompositeOperation = 'destination-in'
      drawn(page, place, still, frame, (...at) => page.drawImage(picture, ...at), picture)
    }
    if (byPart) by('destination-in', only === undefined ? undefined : { of: only, take: 'one' }, mask)
    else if (byFigures || onThem) by(mask === 'around' ? 'destination-out' : 'destination-in', only === undefined ? undefined : { of: only, take: 'one' })
    // On that one alone it is where the nearer ones leave them free already.
    if (nearer && !byPart && mask !== 'figures' && !onThem) by('destination-out', { of: only, take: 'nearer' })
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.drawImage(page.canvas, 0, 0)
    context.setTransform(seen)
  }
  context.globalAlpha = 1
  context.globalCompositeOperation = 'source-over'
}

/** Whether someone stands nearer than the one called `id`. */
const anyNearer = (film: Film, id: string): boolean => { const all = inOrder(wholeFilm(film)); return all.indexOf(whoOf(id)) < all.length - 1 }

const whole = (context: Context, { frame }: Film) => context.setTransform(context.canvas.width / frame.width, 0, 0, context.canvas.height / frame.height, 0, 0)

/** Draws `picture` of one at `place`, as they stand. */
function drawTurned(context: Context, film: Film, picture: CanvasImageSource, { x, y, width, height }: Box): void {
  if (!isTurned(film)) return context.drawImage(picture, x, y, width, height)
  const seenAs = context.getTransform()
  context.translate(x + width / 2, y + height / 2)
  context.rotate((film.stand.angle ?? 0) * Math.PI / 180)
  if (film.stand.flip) context.scale(-1, 1)
  context.drawImage(picture, -width / 2, -height / 2, width, height)
  context.setTransform(seenAs)
}

/** How dark the one called `who` is made at `at`. */
function dimOf(film: Film, who: Who, at: number): number {
  const visit = visitBy(film, who, at)
  return visit ? dimAt(visit, at) : 0
}

/** One made so `much` darker; all black where their parts are not known: they hide what is behind them all the same. */
function dark(canvas: HTMLCanvasElement, much = 1): CanvasImageSource {
  const page = pageFor('dark', canvas)
  page.drawImage(canvas, 0, 0)
  page.globalCompositeOperation = 'source-atop'
  page.globalAlpha = much
  page.fillStyle = '#000'
  page.fillRect(0, 0, canvas.width, canvas.height)
  return page.canvas
}

/**
 * What the shot sees of what stands behind them and of them, with nothing before it. `at`: when that side of a cut is
 * looked at, while they are as they are at `time`; `side`: what goes over the cut is how one backdrop comes after
 * another, so none fades by itself; `only`: one of the two, they on nothing; `some`: of them only those;
 * `parts`: where these are seen, in place of them as they are.
 */
function under(context: Context, film: Film, time: number, run: Shown | null, backdrops: Stills | null, { at = time, side = false, only, some, parts }: { at?: number, side?: boolean, only?: 'behind' | 'people', some?: Some, parts?: readonly string[] } = {}): void {
  const { width, height } = context.canvas
  const { frame } = film
  const view = viewAt(film, at, run)
  const behind = behindAt(film, at)
  /** The picture as large and leaning as it is seen by `box`. */
  const near = (box: Box, into: Context = context) => {
    const [across, down] = [width / box.width, height / box.height]
    if (!view.roll) return into.setTransform(across, 0, 0, down, -box.x * across, -box.y * down)
    into.setTransform(1, 0, 0, 1, width / 2, height / 2)
    into.rotate(view.roll * Math.PI / 180)
    into.scale(across, down)
    into.translate(-box.x - box.width / 2, -box.y - box.height / 2)
  }
  context.globalAlpha = 1
  context.imageSmoothingQuality = 'high'
  if (only === 'people') {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, width, height)
  } else {
    whole(context, film)
    context.fillStyle = frame.background
    context.fillRect(0, 0, frame.width, frame.height)
    near(view.behind ?? view)
    // Lettering has a ground of its own where no backdrop covers it. Beside or before her it goes in parts, her between.
    // Neither it nor captions where a scene shows the words itself.
    const lettering = backdrops?.says(film, time) ? undefined : film.lettering
    const letters = (pass: Pass, share?: number) => lettering && drawLettering(context, film, time, pass, share, at)
    const covered = Math.max(0, ...behind.map(segment => (backdrops?.still(segment) && !segment.blend && !segment.mask && fillsAt(film, segment, at) ? (side ? 1 : shareOf(segment, at)) * opacityAt(segment, at) : 0)))
    if (behind.length === 0 && lettering?.place === 'behind') letters('all')
    else if (covered < 1) letters('ground')
    for (const segment of behind) lay(context, film, segment, at, backdrops, { all: side })
    if (covered > 0) letters('back', covered)
    if (behind.length > 0 && lettering?.place === 'behind') letters('front')
    if (!film.lettering && film.captions && !backdrops?.says(film, time)) {
      whole(context, film)
      drawCaptions(context, film, time, true)
    }
  }
  const shades = only !== 'people' && behind.some(({ covers, contact }) => covers !== undefined && contact)
  if (only === 'behind' && !some && !shades) return
  const those = run ? onStage(film, run, at) : []
  // What stands before them is taken out of them all, on a page of their own.
  const { covers, shaded } = (those.length > 0 ? covering(context, film, at, side, backdrops, page => near(view.behind ?? view, page)) : null) ?? { covers: null, shaded: null }
  const seen = around(view)
  /** Draws `some` of them, or their `parts`, on `page`, all but what stands before them. */
  const people = (page: Context, some?: Some, parts?: readonly string[]) => {
    near(view, page)
    const order = some && inOrder(wholeFilm(film))
    for (const { who, film: theirs, run: own, share } of those) {
      if (some) {
        const nearer = order!.indexOf(who) - order!.indexOf(whoOf(some.of))
        if (some.take === 'one' ? nearer < 0 : some.take === 'farther' ? nearer >= 0 : nearer <= 0) continue
        page.globalCompositeOperation = some.take === 'one' && nearer > 0 ? 'destination-out' : 'source-over'
      }
      const { canvas } = own
      const stands = placeOf(theirs, canvas)
      const place = carried(theirs, own, stands, at, seen)(stands)
      page.globalAlpha = share
      const dim = parts ? 0 : dimOf(film, who, at)
      const picture = parts ? own.parts?.(parts) ?? dark(canvas) : dim > 0 ? dark(canvas, dim) : canvas
      drawTurned(page, theirs, picture, place)
    }
    page.globalAlpha = 1
    page.globalCompositeOperation = 'source-over'
    if (!covers) return
    page.setTransform(1, 0, 0, 1, 0, 0)
    page.globalCompositeOperation = 'destination-out'
    page.drawImage(covers, 0, 0)
    page.globalCompositeOperation = 'source-over'
  }
  const laid = (picture: CanvasImageSource) => {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalAlpha = 1
    context.globalCompositeOperation = 'source-over'
    context.drawImage(picture, 0, 0)
  }
  if (shades && shaded) {
    const page = pageFor('covered', context.canvas)
    people(page)
    laid(contactOf(page.canvas, shaded, height * frame.height / view.height))
  }
  if (only === 'behind' && !some) return
  if (!covers) people(context, some, parts)
  else {
    const page = pageFor('covered', context.canvas)
    people(page, some, parts)
    laid(page.canvas)
  }
  context.globalAlpha = 1
  context.globalCompositeOperation = 'source-over'
}

/** The picture without words and marks, up to the scene `before` where there is one; `of`: as that side of a cut has it. */
function upTo(context: Context, film: Film, time: number, run: Shown | null, backdrops: Stills | null, { before, of }: { before?: string, of?: Of } = {}): void {
  const at = of?.at ?? time
  const all = of ? onSide(film, of) : frontAt(film, time)
  const front = before === undefined ? all : all.slice(0, all.findIndex(({ id }) => id === before))
  // One that works on the picture gives all of it: nothing under it is drawn again.
  const from = front.findLastIndex(segment => worksOn(film, segment).length > 0 && covers(film, segment, at) && shareOf(segment, at) === 1 && backdrops?.still(segment, of))
  if (from < 0) under(context, film, time, run, backdrops, { at, side: of !== undefined })
  whole(context, film)
  for (const segment of front.slice(Math.max(0, from))) lay(context, film, segment, at, backdrops, { of, figures: (into, some, parts) => under(into, film, time, run, backdrops, { at, side: of !== undefined, only: 'people', some, parts }) })
}

/** Whether that side of the cut is what is seen anyway: it is on, and nothing is before it that is not of it. */
export const isSeen = (film: Film, of: Of, time: number): boolean =>
  of.at === time && behindAt(film, time).every(each => shareOf(each, time) === 1) && frontAt(film, time).findIndex(({ id }) => id === of.over.id) === onSide(film, of).length

/** What the scene on `segment` works on at `time`, each drawn on `page` (`clear`: one that is see-through) and taken from it; `of`: for that side of a cut. */
export function givenTo(segment: Segment, film: Film, time: number, run: Shown | null, backdrops: Stills | null, page: (clear: boolean) => OffscreenCanvasRenderingContext2D, of?: Of): Pictures {
  const uses = worksOn(film, segment)
  const taken = (draw: (context: Context) => void, clear = false) => {
    const context = page(clear)
    draw(context)
    return context.canvas.transferToImageBitmap()
  }
  const how = { at: of?.at ?? time, side: of !== undefined }
  const only = onlyOf(film, segment)
  const alone = (id: string, parts?: readonly string[]) => taken(context => under(context, film, time, run, backdrops, { ...how, only: 'people', some: { of: id, take: 'one' }, parts }), true)
  const each = uses.includes('each') && run ? onStage(film, run, how.at).map(({ who }) => idOf(who)).filter(id => only === undefined || id === only) : []
  const parts = uses.includes('parts') ? partsOf(film.scenes![segment.scene!].code) : undefined
  return {
    // What it leaves free stays as it was: it always has that. A side that is not given is that too.
    picture: taken(context => upTo(context, film, time, run, backdrops, { before: segment.id, of })),
    ...Object.fromEntries((of ? [] : sidesFor(film, segment, time)).filter(each => !isSeen(film, each, time)).map(each => [each.side, taken(context => upTo(context, film, time, run, backdrops, { of: each }))])),
    ...(uses.includes('behind') ? { behind: taken(context => under(context, film, time, run, backdrops, { ...how, only: 'behind', ...(only === undefined ? {} : { some: { of: only, take: 'farther' } }) })) } : {}),
    ...(uses.includes('people') ? { people: only === undefined ? taken(context => under(context, film, time, run, backdrops, { ...how, only: 'people' }), true) : alone(only) } : {}),
    ...(parts ? { parts: only === undefined ? taken(context => under(context, film, time, run, backdrops, { ...how, only: 'people', parts }), true) : alone(only, parts) } : {}),
    ...Object.fromEntries(each.flatMap(id => [[`each ${id}`, alone(id)], ...(parts ? [[`parts ${id}`, alone(id, parts)]] : [])])),
  }
}

/** The least frames a second a film is written with (written.ts), but for one that has fewer itself. */
const LEAST_RATE = 24
/** How much of the colour it comes from, and goes into, there is over all of it at `time`; its first frame and its last are that alone. */
export function fadedAt({ fades, seconds, frame }: Pick<Film, 'fades' | 'seconds' | 'frame'>, time: number): number {
  const { in: into = 0, out = 0 } = fades ?? {}
  const gone = (long: number, since: number) => (long > 0 ? Math.max(0, Math.min(1, 1 - since / long)) : 0)
  const over = Math.max(gone(into, time), gone(out, seconds - 1 / Math.min(LEAST_RATE, frame.fps) - time))
  return over * over * (3 - 2 * over)
}

export function compose(context: Context, film: Film, time: number, run: Shown | null, backdrops: Stills | null): void {
  const { height } = context.canvas
  const { frame } = film
  const her = run?.canvas
  whole(context, film)
  context.globalAlpha = 1
  context.imageSmoothingQuality = 'high'
  if (film.action) {
    context.clearRect(0, 0, frame.width, frame.height)
    if (!her || !run) return
    const place = placeOf(film, her)
    // Drawn as large as she is seen, she is laid on whole pixels: between them she would be blurred.
    const scale = height / frame.height
    if (Math.abs(place.height * scale - her.height) >= 1 || isTurned(film)) drawTurned(context, film, her, place)
    else {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.drawImage(her, Math.round(place.x * scale), Math.round(place.y * scale))
    }
    return run.sign?.(context, film, time)
  }
  upTo(context, film, time, run, backdrops)
  if (!backdrops?.says(film, time)) {
    if (!film.lettering) drawCaptions(context, film, time)
    else if (film.lettering.place !== 'behind') drawLettering(context, film, time, 'front')
  }
  const faded = fadedAt(film, time)
  if (faded > 0) {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.globalAlpha = faded
    context.fillStyle = film.fades!.colour ?? '#000000'
    context.fillRect(0, 0, context.canvas.width, height)
    context.globalAlpha = 1
    whole(context, film)
  }
  // Over all else, and of the whole picture: a near shot would cut it off with her. Once for each distinct mark asked for.
  const signed = new Set<string | undefined>()
  for (const { film: theirs, run: own } of run ? onStage(film, run, time) : []) {
    if (!own.sign) continue
    const key = own.signKey ?? theirs.figure?.package
    if (signed.has(key)) continue
    signed.add(key)
    own.sign(context, theirs, time)
  }
}
