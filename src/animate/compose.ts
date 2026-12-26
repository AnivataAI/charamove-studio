// One frame of a film on a canvas: what stands behind her, then her, both as the shot there is sees them; then what is
// before all of it, and the words. The same for the preview at its size and for the export at the film's. An action is she alone, on nothing.

import type { Backdrops, Context } from './backdrops.ts'
import type { Drawn } from './camera.ts'
import type { Film, Segment } from './document.ts'
import type { Who } from './cast.ts'
import { placeOf, viewAt } from './camera.ts'
import { drawCaption } from './captions.ts'
import { carried } from './entrances.ts'
import { comes, filmOf, inOrder, seenOf, standing, wholeFilm } from './cast.ts'
import { endOf } from './document.ts'
import { drawLettering, type Pass } from './lettering.ts'

/** How long a backdrop takes to come over the one before, seconds, when they meet and it does not say. */
const MEETING = 0

/** She as she is drawn now, and what is known of her (figureRun.ts); `sign` puts the mark on the picture that her maker asks for, or only on `part` of it. */
export type Shown = Drawn & { readonly canvas: HTMLCanvasElement, sign?: (context: Context, film: Film, time: number, part?: boolean) => void, readonly cast?: ReadonlyMap<Who, Shown> }

/** Those of `run`'s film who are seen at `time`, or with `soon` come right after, the farthest back first, each with the film as it is of them, where they stand then. */
export function onStage<T extends Shown>(film: Film, run: T, time: number, soon = false): { who: Who, run: T, film: Film, share: number }[] {
  film = wholeFilm(film)
  if (film.action) return [{ who: undefined, run, film, share: 1 }]
  return inOrder(film).flatMap(who => {
    const one = who === undefined ? run : run.cast?.get(who) as T | undefined
    const share = seenOf(film, who, time)
    return one && (share > 0 || (soon && comes(film, who, time))) ? [{ who, run: one, film: standing(filmOf(film, who), time), share }] : []
  })
}

export function compose(context: Context, film: Film, time: number, run: Shown | null, backdrops: Pick<Backdrops, 'still' | 'says'> | null): void {
  const { width, height } = context.canvas
  const { frame } = film
  const her = run?.canvas
  context.setTransform(width / frame.width, 0, 0, height / frame.height, 0, 0)
  context.globalAlpha = 1
  context.imageSmoothingQuality = 'high'
  if (film.action) {
    context.clearRect(0, 0, frame.width, frame.height)
    if (!her || !run) return
    const place = placeOf(film, her)
    // Drawn as large as she is seen, she is laid on whole pixels: between them she would be blurred.
    const scale = height / frame.height
    if (Math.abs(place.height * scale - her.height) >= 1) context.drawImage(her, place.x, place.y, place.width, place.height)
    else {
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.drawImage(her, Math.round(place.x * scale), Math.round(place.y * scale))
    }
    return run.sign?.(context, film, time)
  }
  context.fillStyle = frame.background
  context.fillRect(0, 0, frame.width, frame.height)
  const view = viewAt(film, time, run)
  const [across, down] = [width / view.width, height / view.height]
  context.setTransform(across, 0, 0, down, -view.x * across, -view.y * down)
  const on = (row: Segment['row']) => film.segments.filter(segment => segment.row === row && time >= segment.start && time < endOf(segment)).sort((a, b) => a.start - b.start)
  const behind = on('backdrop')
  const share = (segment: Segment) => {
    const [into, out] = [segment.fadeIn ?? MEETING, segment.fadeOut ?? 0]
    return Math.max(0, Math.min(1, into > 0 ? (time - segment.start) / into : 1, out > 0 ? (endOf(segment) - time) / out : 1))
  }
  // Lettering has a ground of its own where no backdrop covers it. Beside or before her it goes in parts, her between.
  // Neither it nor captions where a scene shows the words itself.
  const says = backdrops?.says(film, time) ?? false
  const lettering = says ? undefined : film.lettering
  const letters = (pass: Pass, share?: number) => lettering && drawLettering(context, film, time, pass, share)
  const covered = Math.max(0, ...behind.map(segment => (backdrops?.still(segment) ? share(segment) : 0)))
  if (behind.length === 0 && lettering?.place === 'behind') letters('all')
  else if (covered < 1) letters('ground')
  const lay = (segment: Segment) => {
    const still = backdrops?.still(segment)
    if (!still) return
    context.globalAlpha = share(segment)
    // Filled, what is over cut off evenly.
    const scale = Math.max(frame.width / still.width, frame.height / still.height)
    const [w, h] = [still.width * scale, still.height * scale]
    still.draw(context, (frame.width - w) / 2, (frame.height - h) / 2, w, h)
  }
  for (const segment of behind) lay(segment)
  context.globalAlpha = 1
  if (covered > 0) letters('back', covered)
  if (behind.length > 0 && lettering?.place === 'behind') letters('front')
  const seen = run ? onStage(film, run, time) : []
  for (const { film, run, share } of seen) {
    const { canvas } = run
    const stands = placeOf(film, canvas)
    const place = carried(film, run, stands, time, view)(stands)
    context.globalAlpha = share
    context.drawImage(canvas, place.x, place.y, place.width, place.height)
  }
  context.globalAlpha = 1
  context.setTransform(width / frame.width, 0, 0, height / frame.height, 0, 0)
  for (const segment of on('front')) lay(segment)
  context.globalAlpha = 1
  if (!lettering) { if (!says) drawCaption(context, film, time) }
  else if (lettering.place !== 'behind') letters('front')
  // Over all else, and of the whole picture: a near shot would cut it off with her. Once for each file that asks for it.
  const signed = new Set<string | undefined>()
  for (const { film, run } of seen) {
    if (signed.has(film.figure?.package)) continue
    signed.add(film.figure?.package)
    run.sign?.(context, film, time)
  }
}
