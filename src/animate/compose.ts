// One frame of a film on a canvas: what stands behind her, then her, both as the shot there is sees them; then what is
// before all of it, and the words. A scene before it that works on the picture (../scenes/uses.ts) is given what is under it.
// The same for the preview at its size and for the export at the film's. An action is she alone, on nothing.

import type { Backdrops, Context, Still } from './backdrops.ts'
import type { Drawn } from './camera.ts'
import type { Blend, Film, Segment } from './document.ts'
import type { Who } from './cast.ts'
import type { Pictures } from '../scenes/room.ts'
import { fillsAt, largeAs, opacityAt, placeAt } from './changing.ts'
import { type Box, highAt, leftIn, placeOf, viewAt } from './camera.ts'
import { drawCaptions } from './captions.ts'
import { carried } from './entrances.ts'
import { comes, filmOf, idOf, inOrder, seenOf, standing, wholeFilm, whoOf } from './cast.ts'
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
export type Shown = Drawn & { readonly canvas: HTMLCanvasElement, sign?: (context: Context, film: Film, time: number, part?: boolean) => void, readonly cast?: ReadonlyMap<Who, Shown>, /** Where each of `asked` (../scenes/parts.ts) is seen on the canvas now, by red, green and blue, the others black: to be taken at once. Null while there is none; nobody has it whose parts are not known. */ parts?: (asked: readonly string[]) => CanvasImageSource | null }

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
const MOST_PAGES = 6
/** Lets go of them: they are made again where they are needed. */
export const dropPages = (): void => { pages.clear(); dropAlpha() }
function pageFor(name: 'layer' | 'figures' | 'dark', { width, height }: { width: number, height: number }): OffscreenCanvasRenderingContext2D {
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

/** Of everyone who is seen: the one called `of` as far as those nearer than them leave them free, those farther back than that one, or those nearer. */
interface Some { of: string, take: 'one' | 'farther' | 'nearer' }

/** Lays `segment` over what is there. `all`: it neither comes nor goes; `figures` draws them alone, for one masked by them, or that is for one of them: those nearer stand before it. */
function lay(context: Context, film: Film, segment: Segment, time: number, backdrops: Stills | null, { all = false, of, figures }: { all?: boolean, of?: Of, figures?: (context: Context, some?: Some, parts?: readonly string[]) => void } = {}): void {
  const { frame } = film
  const still: (Still & Natural) | null | undefined = segment.kind === 'text' ? textStill(film, segment) : backdrops?.still(segment, of)
  if (!still) return
  const place = placeAt(segment, time)
  // Filled, what is over cut off evenly: the frame, or where it lies.
  const fill = (into: Context, { width, height }: { width: number, height: number }, draw: (x: number, y: number, width: number, height: number) => void) => {
    if (place) {
      const { width: wide, height: high } = largeAs(place, still, frame)
      const [seen, scale] = [into.getTransform(), Math.max(wide / width, high / height)]
      into.translate(place.x * frame.width, place.y * frame.height)
      into.rotate((place.angle ?? 0) * Math.PI / 180)
      if (place.flip) into.scale(-1, 1)
      draw(-width * scale / 2, -height * scale / 2, width * scale, height * scale)
      into.setTransform(seen)
      return
    }
    const scale = Math.max(frame.width / width, frame.height / height)
    const [w, h] = [width * scale, height * scale]
    draw((frame.width - w) / 2, (frame.height - h) / 2, w, h)
  }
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
  const asOne = still.crossed || (segment.kind === 'text' && (context.globalAlpha < 1 || blend !== undefined))
  if (!byFigures && !byPart && !picture && !nearer && !onThem && !asOne) {
    fill(context, still, (...at) => still.draw(context, ...at))
  } else {
    const page = pageFor('layer', context.canvas)
    const seen = context.getTransform()
    page.setTransform(seen)
    fill(page, still, (...at) => still.draw(page, ...at))
    const by = (as: GlobalCompositeOperation, some?: Some, part?: string) => {
      const alone = pageFor('figures', context.canvas)
      figures?.(alone, some, part === undefined ? undefined : [part])
      page.globalCompositeOperation = as
      page.setTransform(1, 0, 0, 1, 0, 0)
      page.drawImage(part === undefined ? alone.canvas : redAlpha(alone), 0, 0)
    }
    if (picture) {
      page.globalCompositeOperation = 'destination-in'
      fill(page, picture, (...at) => page.drawImage(picture, ...at))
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

/** One whose parts are not known: they hide what is behind them all the same. */
function dark(canvas: HTMLCanvasElement): CanvasImageSource {
  const page = pageFor('dark', canvas)
  page.drawImage(canvas, 0, 0)
  page.globalCompositeOperation = 'source-in'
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
  /** The picture as large and leaning as it is seen by `box`. */
  const near = (box: Box) => {
    const [across, down] = [width / box.width, height / box.height]
    if (!view.roll) return context.setTransform(across, 0, 0, down, -box.x * across, -box.y * down)
    context.setTransform(1, 0, 0, 1, width / 2, height / 2)
    context.rotate(view.roll * Math.PI / 180)
    context.scale(across, down)
    context.translate(-box.x - box.width / 2, -box.y - box.height / 2)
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
    const behind = behindAt(film, at)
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
  if (only === 'behind' && !some) return
  near(view)
  const seen = around(view)
  const order = some && inOrder(wholeFilm(film))
  for (const { who, film: theirs, run: own, share } of run ? onStage(film, run, at) : []) {
    if (some) {
      const nearer = order!.indexOf(who) - order!.indexOf(whoOf(some.of))
      if (some.take === 'one' ? nearer < 0 : some.take === 'farther' ? nearer >= 0 : nearer <= 0) continue
      context.globalCompositeOperation = some.take === 'one' && nearer > 0 ? 'destination-out' : 'source-over'
    }
    const { canvas } = own
    const stands = placeOf(theirs, canvas)
    const place = carried(theirs, own, stands, at, seen)(stands)
    context.globalAlpha = share
    const picture = parts ? own.parts?.(parts) ?? dark(canvas) : canvas
    drawTurned(context, theirs, picture, place)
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
  // Over all else, and of the whole picture: a near shot would cut it off with her. Once for each file that asks for it.
  const signed = new Set<string | undefined>()
  for (const { film: theirs, run: own } of run ? onStage(film, run, time) : []) {
    if (signed.has(theirs.figure?.package)) continue
    signed.add(theirs.figure?.package)
    own.sign?.(context, theirs, time)
  }
}
