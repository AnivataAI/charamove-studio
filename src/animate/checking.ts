// What may be wrong with a film, measured on her as she moves: a part that jumps, a pose held too long
// while she talks, a mouth that does not go with the voice, a loop whose ends do not meet, a hand cut
// off where her picture ends, a caption that cannot be read or is over her face, a shot that is soft, gone too soon,
// hardly another than the last, with half of another at its side, or without her face or her hand, nods and sways that miss the music's beats, cuts that are
// meant to be one and are not. It is told of and nothing is
// changed; whether it matters is for whoever looks.

import type { Box, Drawn } from './camera.ts'
import type { Laid, Letters } from './captions.ts'
import { type Change, ONE, togetherIn } from './atOnce.ts'
import { TOGETHER } from './captions.ts'
import type { Who } from './cast.ts'
import type { Film, Part, Segment } from './document.ts'
import { fillsAt, opacityAt } from './changing.ts'
import { carriedAt, comesIn, cutsOthers, enlarged, faceIn, placeOf, shotsOf, SOFT, shotViewAt, shownIn } from './camera.ts'
import { everyone, filmOf, idOf, seenOf, showsOf, standing, wholeFilm } from './cast.ts'
import { endOf, isArranged, rises } from './document.ts'
import { carried, stays } from './entrances.ts'
import { around, onScreen } from './lens.ts'
import { nearest, pulseOf } from './pulse.ts'
import { NOD_PEAK } from './sample.ts'
import { behindAt, frontAt, worksOn } from './sides.ts'

/** Her controls at one moment, as she stands. */
export interface Stood { time: number, driver: Readonly<Record<string, unknown>> }

export interface Found {
  what: 'jump' | 'stiff' | 'mouth_shut' | 'mouth_moves' | 'seam' | 'cut_off' | 'caption_fast' | 'caption_large' | 'caption_on_face' | 'caption_on_caption' | 'lettering_on_face' | 'shot_soft' | 'shot_short' | 'cut_alike' | 'face_out' | 'other_cut' | 'hand_near' | 'off_beat' | 'cuts_apart'
  from: number
  to: number
  part?: Part | 'mouth'
  /** The segments it is about. */
  segments?: string[]
  how: string
}

/** What a part is seen by, and how fast (its whole way a second) it goes at most when it is moved as people move. */
const MOVED: readonly [Part, readonly string[], number][] = [
  ['head', ['headYaw', 'headPitch', 'headRoll'], 7],
  ['body', ['bodyLean', 'bodyPitch', 'bodyLift'], 5],
]
/** Two such within this long (s) are one. */
const NEAR = 0.25
/** She has done nothing for long after so many seconds; what is less than so much is not seen. */
const HELD = 8
const SEEN = 0.08
/** The voice is heard over the first share of the loudest of it all, and not under the second; it is so long before it matters. */
const [HEARD, SILENT] = [0.3, 0.04]
const OFF = 0.45
/** How far the mouth is open when it is seen to be, and when it is as good as shut. */
const [OPEN, SHUT] = [0.12, 0.03]

const round = (value: number) => Math.round(value * 100) / 100
const valueOf = ({ driver }: Stood, name: string) => (typeof driver[name] === 'number' ? driver[name] as number : 0)

const about = (film: Film, part: Part, from: number, to: number): string[] => film.segments
  .filter((segment: Segment) => (segment.part === part || segment.part === 'performance') && segment.start <= to + 0.1 && endOf(segment) >= from - 0.5).map(({ id }) => id)

/** How far a rise or a sink that goes past 1 is asked to go about `time`: its whole way, by which it is fast or not. */
const farAt = (film: Film, time: number): number => film.segments.reduce((most, segment) => (rises(segment.kind) && segment.amount > most && time > segment.start - 0.5 && (segment.then === 'hold' || time < endOf(segment) + 1) ? segment.amount : most), 1)

/** Where she goes faster than anyone does. */
export function jumps(film: Film, stood: readonly Stood[]): Found[] {
  const found: Found[] = []
  const cuts = shotsOf(film).filter(shot => comesIn(film, shot) === 0).map(({ start }) => start)
  for (const [part, names, most] of MOVED) {
    for (let index = 1; index < stood.length; index += 1) {
      const [before, now] = [stood[index - 1], stood[index]]
      // Nobody sees her go from how she went off to how she comes again.
      if (!stays(film, before.time, now.time) || cuts.some(cut => cut > before.time + 0.001 && cut < now.time + 0.001)) continue
      const fast = Math.hypot(...names.map(name => (valueOf(now, name) - valueOf(before, name)) / (name === 'bodyLift' ? farAt(film, now.time) : 1))) / (now.time - before.time)
      if (fast <= most) continue
      const last = found.at(-1)
      if (last?.part === part && before.time - last.to < NEAR) last.to = now.time
      else found.push({ what: 'jump', part, from: before.time, to: now.time, how: `The ${part} moves too fast here. Give the segment a longer fadeIn or fadeOut, or a smaller amount, or leave more time between the two.` })
    }
  }
  return found.map(each => ({ ...each, from: round(each.from), to: round(each.to), segments: about(film, each.part as Part, each.from, each.to) }))
}

/** Runs of moments where `is` holds, `least` seconds long or more. */
function runsOf(stood: readonly Stood[], least: number, is: (at: Stood, index: number) => boolean): [number, number][] {
  const runs: [number, number][] = []
  let from: number | null = null
  for (const [index, at] of stood.entries()) {
    if (is(at, index)) from ??= at.time
    else if (from !== null) {
      if (at.time - from >= least) runs.push([from, at.time])
      from = null
    }
  }
  if (from !== null && stood.at(-1)!.time - from >= least) runs.push([from, stood.at(-1)!.time])
  return runs
}

/** Where she does nothing for long while she is heard: her own sway goes on, and is not enough. `loud`: the voice at a time, 0 to 1. */
export function stiff(film: Film, from: number, to: number, loud: (time: number) => number): Found[] {
  // A nod goes on all along; else it is the going there and back that is seen.
  const seen = film.segments.filter(({ part, amount }) => (part === 'performance' || part === 'head' || part === 'body' || part === 'gesture') && amount >= SEEN)
    .flatMap(segment => (['nod', 'shake', 'sway', 'wave', 'recorded'].includes(segment.kind) ? [[segment.start, endOf(segment)]] : [segment.start, endOf(segment)].map(at => [at, at])))
    .filter(([start, end]) => end > from && start < to).sort((a, b) => a[0] - b[0])
  const found: Found[] = []
  let last = from
  for (const [start, end] of [...seen, [to, to]]) {
    const times = Array.from({ length: Math.max(0, Math.ceil((start - last) * 10)) }, (_, index) => last + index / 10)
    if (start - last >= HELD && times.filter(time => loud(time) > HEARD).length > times.length / 4) {
      found.push({ what: 'stiff', from: round(last), to: round(start), how: 'She does nothing here for long while she is heard. A small nod or a slow lean would do.' })
    }
    last = Math.max(last, end)
  }
  return found
}

/** Where she is heard with her mouth shut, and where it is open with nothing heard. `loud`: the voice at a time, 0 to 1; null for no voice. A look that opens it by itself, as surprise does, says nothing. */
export function mouthAgainst(stood: readonly Stood[], loud: ((time: number) => number) | null, segments: readonly Segment[] = []): Found[] {
  if (!loud) return []
  const over = (from: number, to: number, is: (segment: Segment) => boolean) => segments.some(segment => is(segment) && segment.start < to && endOf(segment) > from)
  const only = (from: number, to: number) => over(from, to, ({ part }) => part === 'face') && !over(from, to, ({ row, part }) => row === 'mouth' || part === 'performance')
  const heard = stood.map(({ time }) => loud(time))
  const open = (at: Stood) => valueOf(at, 'jaw')
  return [
    ...runsOf(stood, OFF, (at, index) => heard[index] > HEARD && open(at) < SHUT).map(([from, to]): Found => ({ what: 'mouth_shut', part: 'mouth', from: round(from), to: round(to), how: 'The voice is heard and the mouth stays shut. Look whether the words are all there and read right (read_as), then fit_mouth from and to here; where it is a performance’s mouth, mouth: voice has the shapes move it.' })),
    ...runsOf(stood, OFF, (at, index) => heard[index] < SILENT && open(at) > OPEN).filter(([from, to]) => !only(from, to)).map(([from, to]): Found => ({ what: 'mouth_moves', part: 'mouth', from: round(from), to: round(to), how: 'The mouth is open and nothing is heard. Take away the shapes here, or fit_mouth from and to here.' })),
  ].sort((a, b) => a.from - b.from)
}

/** So long (s) a voice is heard while only another is there, before it is told of. */
const ALONE = 1.5

/** Where the voice of someone who is not there is heard, and `who`, there without them, has no mouth shapes at all. `loudOf`: how loud someone's voice is. */
export function mouthless(whole: Film, who: Who, loudOf: (singer: Who) => ((time: number) => number) | null, from: number, to: number): Found[] {
  if (whole.segments.some(segment => segment.who === who && (segment.row === 'mouth' || segment.part === 'performance' || segment.kind === 'voice'))) return []
  const singers = [...new Set(whole.segments.filter(({ kind }) => kind === 'voice').map(segment => segment.who))].map(singer => ({ singer, loud: loudOf(singer) }))
  const shows = showsOf(whole, who)
  const spans = (shows.length > 0 ? shows.map((show): [number, number] => [show.start, endOf(show)]) : [[0, whole.seconds] as const]).flatMap(([first, last]): [number, number][] => {
    const [begin, end] = [Math.max(from, first), Math.min(to, last)]
    let heard = 0
    for (let time = begin; time < end; time += 0.1) {
      const now = singers.filter(({ loud }) => loud && loud(time) > HEARD)
      if (now.length > 0 && now.every(({ singer }) => seenOf(whole, singer, time) === 0)) heard += 0.1
    }
    return heard >= ALONE ? [[begin, end]] : []
  })
  return spans.map(([begin, end]) => ({ what: 'mouth_shut', part: 'mouth', from: round(begin), to: round(end), how: `The voice is heard, whose it is is not there, and ${idOf(who)} is with a shut mouth. Is it the same one in another drawing: fit_mouth with who ${idOf(who)}. If they only listen, it is right.` }))
}

/** How unlike two pictures are: the share of their pixels that are seen to differ. */
export function unlike(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let [other, all] = [0, 0]
  for (let at = 0; at < a.length; at += 4) {
    if (a[at + 3] === 0 && b[at + 3] === 0) continue
    all += 1
    if (Math.max(Math.abs(a[at] - b[at]), Math.abs(a[at + 1] - b[at + 1]), Math.abs(a[at + 2] - b[at + 2]), Math.abs(a[at + 3] - b[at + 3])) > 24) other += 1
  }
  return all === 0 ? 0 : other / all
}

/** So much of a side of her picture is looked at, of its width: she is cut off within it, when she is. */
export const SIDE = 0.03
/** So long a straight end, of the picture's height, is no fingertip and no hair. */
const CUT = 0.01
/** What ends so when she only stands moves up and down a little with her. */
const ABOUT = 0.06

/** Down a side of her picture, `strip`, its pixels: where she ends all at once, and farthest out. 1 for each row where. */
export function endsAt({ data, width, height }: Pick<ImageData, 'data' | 'width' | 'height'>, side: 'left' | 'right'): Uint8Array {
  const ends = new Int16Array(height).fill(-1)
  let farthest = width
  for (let y = 0; y < height; y += 1) {
    for (let out = 0; out < width; out += 1) {
      const alpha = data[(y * width + (side === 'left' ? out : width - 1 - out)) * 4 + 3]
      if (alpha < 16) continue
      farthest = Math.min(farthest, out)
      // Drawn ends are soft; one cut off is not.
      if (alpha > 240) ends[y] = out
      break
    }
  }
  return Uint8Array.from(ends, end => (end === farthest ? 1 : 0))
}

/** Where a hand or a sleeve goes over a side of her picture, and is cut off straight. `still`: how she ends as she only stands. */
export function cutOff(film: Film, still: Record<'left' | 'right', Uint8Array>, seen: readonly { time: number, side: 'left' | 'right', ends: Uint8Array }[]): Found[] {
  const found: Found[] = []
  for (const { time, side, ends } of seen) {
    const about = Math.ceil(ABOUT * ends.length)
    let [run, longest] = [0, 0]
    for (const [y, is] of ends.entries()) {
      run = is && !still[side].subarray(Math.max(0, y - about), y + about + 1).some(Boolean) ? run + 1 : 0
      longest = Math.max(longest, run)
    }
    if (longest <= CUT * ends.length) continue
    const last = found.at(-1)
    if (last && time - last.to < 0.4) last.to = time
    else found.push({ what: 'cut_off', from: time, to: time, how: `Her hand or sleeve goes over the ${side} side of her own picture and is cut off straight there. Look at it large. Have her lean the other way meanwhile, or make the gesture with the other hand, or place her (stand) so that this side is out of the frame.` })
  }
  return found.map(each => ({ ...each, from: round(each.from), to: round(each.to), segments: film.segments.filter(segment => (segment.part === 'gesture' || segment.part === 'body') && segment.start <= each.to && endOf(segment) >= each.from).map(({ id }) => id) }))
}

/** A loop's ends do not meet when its beginning is further from what follows its end than any frame from the next. */
export function seam(film: Film, apart: number, most: number): Found[] {
  return apart > Math.max(0.002, most) ? [{ what: 'seam', from: film.seconds, to: film.seconds, how: 'The loop’s end does not lead to its beginning. Move what begins or ends near there further in.' }] : []
}

/** How much two places have in common. */
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))

/** Where a face of the picture is in the frame, seen as the shot at `time` sees it. */
export function faceSeen(film: Film, time: number, her: Drawn, who?: Who): Box | null {
  film = standing(film, time)
  const stood = shownIn(film, who, time) > 0 ? faceIn(film, her) : null
  if (!stood) return null
  const view = shotViewAt(film, time, her)
  const face = carried(film, her, placeOf(film, her.size), time, around(view))(stood)
  const by = carriedAt(film, time, her)
  return onScreen(view, { ...face, x: face.x + by.x, y: face.y + by.y }, film.frame)
}

/** A shot shorter (s) than this is gone before it is seen; one so little nearer or farther than the last looks like a mistake. */
const BRIEF = 1.2
const ALIKE = 1.25
/** Her face takes up so much of the frame's height, or of its width, when a hand may be out of it. */
const HANDS = { high: 0.32, wide: 0.42 }

/** Whether what is seen stays about the same from `last` to `shot`: they where they were, before the same place. */
function looksAlike(film: Film, last: Segment, shot: Segment, her: Drawn, who?: Who): boolean {
  const [before, after] = [Math.max(last.start, shot.start - 0.02), shot.start]
  const places = (time: number) => [...new Set(behindAt(film, time).map(({ media, scene }) => media ?? scene))].join()
  if (places(before) !== places(after)) return false
  // What works on all of the picture and is there on one side alone makes another of it.
  const works = (time: number) => [...new Set(frontAt(film, time).filter(segment => worksOn(film, segment).length > 0).map(({ scene }) => scene))].sort().join()
  if (works(before) !== works(after)) return false
  // Another who comes, goes or stands elsewhere from then on.
  const whole = wholeFilm(film)
  for (const other of everyone(whole)) {
    const [was, is] = [before, after].map(time => (shownIn(whole, other, time) > 0 ? standing(filmOf(whole, other), time).stand : null))
    if (!was !== !is || (was && is && (Math.max(was.size / is.size, is.size / was.size) > ALIKE || Math.abs(was.x - is.x) > 0.15 || Math.abs(was.y - is.y) > 0.25))) return false
  }
  const [one, other] = [before, after].map(time => faceSeen(film, time, her, who))
  if (!one || !other) return !one && !other
  return Math.max(one.height / other.height, other.height / one.height) < ALIKE && Math.hypot(one.x + one.width / 2 - other.x - other.width / 2, one.y + one.height / 2 - other.y - other.height / 2) < 0.25 * film.frame.width
}

/** What may be wrong with the shots from `from` to `to`, looking at `who`: a shot of another need not have their face. */
export function shotsWrong(film: Film, from: number, to: number, her: Drawn, who?: Who): Found[] {
  const found: Found[] = []
  const shots = shotsOf(film)
  const { width, height } = film.frame
  for (const [index, shot] of shots.entries()) {
    if (shot.start >= to || endOf(shot) <= from) continue
    const at = { from: round(shot.start), to: round(endOf(shot)), segments: [shot.id] }
    if (enlarged(film, shot, her) > SOFT) found.push({ what: 'shot_soft', ...at, how: `She is seen ${enlarged(film, shot, her).toFixed(1)} times as large as she was drawn here: soft. A shot less near is sharper.` })
    if (shot.duration < BRIEF) found.push({ what: 'shot_short', ...at, how: 'This shot is gone before it is seen. Let it stay longer, or leave it out.' })
    const last = shots[index - 1]
    if (last && comesIn(film, shot) === 0 && Math.abs(endOf(last) - shot.start) < 0.05) {
      const [a, b] = [shotViewAt(film, Math.max(last.start, shot.start - 0.02), her), shotViewAt(film, shot.start, her)]
      if (Math.max(a.width / b.width, b.width / a.width) < ALIKE && Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) < 0.25 * a.width && looksAlike(film, last, shot, her, who)) {
        found.push({ what: 'cut_alike', ...at, from: round(shot.start), to: round(shot.start), segments: [last.id, shot.id], how: 'The shot before is nearly the same: cut from one to the other it looks like a mistake. Take one much nearer or farther, or give this one a fadeIn, which passes from one to the other.' })
      }
    }
    if (shot.who !== who) continue
    const middle = Math.max(from, Math.min(to, shot.start + shot.duration / 2))
    if (seenOf(wholeFilm(film), who, middle) === 0) {
      if (shot.kind !== 'whole') found.push({ what: 'face_out', ...at, how: 'Whom this shot is of is not on screen here. Have it be of another, or have them seen: a segment of the row show.' })
      continue
    }
    const face = faceSeen(film, middle, her, who)
    if (face && shared(face, { x: 0, y: 0, width, height }) < 0.5 * face.width * face.height) found.push({ what: 'face_out', ...at, how: 'Her face is mostly out of the picture here. Set x and y of the shot nearer to 0.' })
    if (!shot.alone && cutsOthers(film, her, shot)) found.push({ what: 'other_cut', ...at, how: 'Another figure is cut off at the side of this shot: half a face or a shoulder. Set alone true, which leaves the others out of it, or take one far enough to have both.' })
    // As near as the whole picture is, she stands so.
    const nearer = width / shotViewAt(film, middle, her).width > 1.1
    const hands = face && nearer && (face.height > HANDS.high * height || face.width > HANDS.wide * width)
      ? film.segments.filter(({ part, start, ...rest }) => part === 'gesture' && Math.min(endOf(shot), start + rest.duration) - Math.max(shot.start, start) > 0.3) : []
    if (hands.length > 0) found.push({ what: 'hand_near', ...at, segments: [shot.id, ...hands.map(({ id }) => id)], how: 'A hand is up in a shot this near: look whether it is in the picture. If not, a shot of the whole, or in a wide frame from the waist, has it.' })
  }
  return found
}

/** Two changes nearer (s) than this are hardly meant to be seen one after the other. */
const FLASHES = 0.05

/** Moments nearer (s) than this at which something is set anew and anew are meant so. */
const FLICKERS = 0.1

/** Whether it is there that it begins, and not that it ends. */
const isBegun = ({ time, segment }: Change) => time < segment.start + segment.duration / 2

/** Of what changes, that which is seen to: what passes over, or comes some way, does not, nor what something else covers. */
function seenToCut(film: Film, { time, segment, leaps }: Change, others: readonly Change[]): boolean {
  const { row } = segment
  if (row === 'front' || time < 0.01 || time > film.seconds - 0.01) return false
  if (leaps) return !others.some(each => each.leaps && each.segment === segment && Math.abs(each.time - time) > ONE && Math.abs(each.time - time) < FLICKERS)
  const begins = isBegun({ time, segment })
  if (row !== 'her' && (begins ? segment.fadeIn || segment.enter : segment.fadeOut || segment.leave)) return false
  // Where the next comes over it, it is that one that is seen to come.
  if (row === 'camera' && !begins && film.segments.some(each => each.row === row && each !== segment && each.fadeIn && Math.abs(each.start - time) < 0.002)) return false
  if (row !== 'backdrop') return true
  const over = (at: number) => { const all = behindAt(film, at); return all.slice(all.indexOf(segment) + 1).some(each => each.kind !== 'code' && opacityAt(each, at) === 1 && !each.blend && !each.mask && at - each.start >= (each.fadeIn ?? 0) && endOf(each) - at >= (each.fadeOut ?? 0) && fillsAt(film, each, at)) }
  return !over(begins ? time : time - 0.001)
}

/** Where the picture cuts twice in a moment: some of what is new is seen with what is old, for a frame or two. Nearer yet they are drawn as one (atOnce.ts). */
export function cutsApart(film: Film, from: number, to: number): Found[] {
  if (film.action) return []
  const all = togetherIn(film)
  const changes = all.flatMap(each => each.all)
  const cuts = all.flatMap(({ first, last, all: those }) => {
    const seen = first > to + 1 || last < from - 1 ? [] : those.filter(each => seenToCut(film, each, changes))
    return seen.length > 0 ? [{ first: seen[0].time, last: seen.at(-1)!.time, seen }] : []
  })
  /** One after another, each a moment after the last. */
  const runs = cuts.reduce<(typeof cuts)[]>((runs, cut) => {
    const run = runs.at(-1)
    if (run && cut.first - run.at(-1)!.last < FLASHES) run.push(cut)
    else runs.push([cut])
    return runs
  }, [])
  return runs.flatMap((run): Found[] => {
    const [first, last] = [run[0].first, run.at(-1)!.last]
    const seen = run.flatMap(({ seen }) => seen)
    const ids = [...new Set(seen.map(({ segment }) => segment.id))]
    const lanes = new Set(seen.map(({ segment: { row, layer = 0 } }) => (row === 'camera' || row === 'backdrop' ? `${row} ${layer}` : '')))
    // Set at moments of one and the same, or one right after another in one place, it is meant.
    const follow = lanes.size === 1 && !lanes.has('') && run.every(({ seen }, index) => (seen.some(isBegun) || index === run.length - 1) && (!seen.every(isBegun) || index === 0))
    if (run.length < 2 || last < from || first > to || ids.length < 2 || seen.every(({ leaps }) => leaps) || follow) return []
    const at = Math.round(first * 1000) / 1000
    return [{ what: 'cuts_apart', from: round(first), to: round(last), segments: ids, how: `${run.length} changes within ${Math.round((last - first) * 1000) / 1000} s: for a frame or two some of the new is seen with some of the old, as a flash. Have all of them at ${at}.` }]
  })
}

/** What goes again and again is seen to miss the music so far (s) from its beats. */
const MISSED = 0.09

/** Nods and sways that go on, and not with the music. One nod by itself is on a word, as like as not. */
export function offBeat(film: Film, from: number, to: number): Found[] {
  const pulse = pulseOf(film)
  if (!pulse) return []
  return film.segments.flatMap((segment): Found[] => {
    const { id, part, kind, start, duration, repeat = 1, amount } = segment
    if ((kind !== 'nod' && kind !== 'sway') || (kind === 'nod' && repeat < 2) || amount < SEEN || start >= to || endOf(segment) <= from) return []
    const each = duration / repeat
    const peaks = Array.from({ length: repeat }, (_, index) => (kind === 'nod' ? [index + NOD_PEAK] : [index + 0.25, index + 0.75])).flat().map(way => start + way * each)
      .filter(at => at >= pulse.beats[0] && at <= pulse.beats.at(-1)!)
    const off = peaks.map(at => at - nearest(pulse.beats, at, Infinity)!)
    if (off.filter(by => Math.abs(by) > MISSED).length <= off.length / 4) return []
    const first = nearest(pulse.beats, peaks[0], Infinity)!
    // To one side and back: each on a beat.
    const beats = kind === 'sway' ? Math.max(2, 2 * Math.round(each / pulse.each / 2)) : Math.max(1, Math.round(each / pulse.each))
    return [{ what: 'off_beat', part, from: round(start), to: round(endOf(segment)), segments: [id], how: `This ${kind} goes on beside the music's beats. Have it take ${beats} beats each time (duration ${round(beats * pulse.each * repeat)}) and begin at ${round(Math.max(0, first - beats * pulse.each * (kind === 'nod' ? NOD_PEAK : 0.25)))}.` }]
  })
}

/** Where the letters are over her face: `over` tells what share of it at a time. What only passes is left out, unless it hides most of it. */
export function letteringOver(film: Film, from: number, to: number, over: (time: number) => number): Found[] {
  const found: Found[] = []
  for (const segment of film.segments) {
    if (segment.row !== 'caption') continue
    const [begin, end] = [Math.max(from, segment.start), Math.min(to, endOf(segment))]
    const times: number[] = []
    let most = 0
    for (let time = begin; time < end; time += 0.1) {
      const share = over(time)
      if (share <= STROKES) continue
      times.push(time)
      most = Math.max(most, share)
    }
    if (times.length > 3 || most > 0.5) found.push({ what: 'lettering_on_face', from: round(times[0]), to: round(Math.min(end, times.at(-1)! + 0.1)), segments: [segment.id], how: 'The lettering, or how it comes, is over her face here. Give this caption another take or layout (look with tries shows several), or leave more room beside her face in this shot: less near, or its x further to one side.' })
  }
  return found
}

/** So many letters a second are read: of Chinese and Japanese, and of others. */
const [READ, READ_LATIN] = [12, 22]
/** A caption is on so many rows at most, and over so much of her face. */
const ROWS = 3
const OVER = 0.12
/** Lettering is strokes with her seen between them: so much of her face under those is as bad. */
const STROKES = 0.05

/** Where letters are. */
const boxOf = ({ x, y, width, size, turned }: Letters): Box => (turned ? { x: x + (width - size) / 2, y: y - width / 2, width: size, height: width } : { x, y: y - size / 2, width, height: size })

/** Captions from `from` to `to` that are gone before they are read, too large, or over her face. `laid`: where one is in the frame, and `faceAt` where her face is. */
export function captionsWrong(film: Film, from: number, to: number, laid: (segment: Segment) => Laid | null, faceAt: (time: number) => Box | null): Found[] {
  const found: Found[] = []
  for (const segment of film.segments) {
    if (segment.row !== 'caption' || segment.start >= to || endOf(segment) <= from) continue
    const at = { from: round(segment.start), to: round(endOf(segment)), segments: [segment.id] }
    const letters = [...(segment.text ?? '').replace(/\s/g, '')]
    const wide = letters.filter(letter => letter > '\u2E80').length
    if (wide / READ + (letters.length - wide) / READ_LATIN > segment.duration) found.push({ what: 'caption_fast', ...at, how: 'This caption is gone before it is read. Let it stay longer, or put it together with the one beside it.' })
    // As lettering they go by a design of their own.
    const place = film.lettering ? null : laid(segment)
    if (!place) continue
    const { behind } = { ...film.captions, ...segment.look }
    const arranged = isArranged(film, segment)
    // What it means goes under it, smaller.
    const rows = place.rows.filter(({ size }) => size === place.rows[0].size).length
    if (rows > ROWS && !arranged) found.push({ what: 'caption_large', ...at, how: `This caption is on ${rows} rows. Split it in two, or make ${segment.look?.size ? 'it smaller (its look.size)' : 'the captions smaller (film: captions.size)'}.` })
    // The picture may be nearer before it is over.
    if (!behind && [0.1, 0.3, 0.5, 0.7, 0.9].some((share) => {
      const face = faceAt(segment.start + share * segment.duration)
      return face !== null && (arranged ? place.rows.reduce((sum, row) => sum + shared(boxOf(row), face), 0) : shared(place, face)) > OVER * face.width * face.height
    })) found.push({ what: 'caption_on_face', ...at, how: `This caption is over her face. ${segment.look?.x !== undefined || segment.look?.y !== undefined ? 'It has a place of its own: set its look.y otherwise' : film.captions?.aside ? 'There is no better place for it in this shot: make them smaller (captions.size), split it' : 'Let them keep off faces (film: captions.aside), put them elsewhere (captions.y)'}, or put her elsewhere (stand).` })
  }
  // They are seen beside each other: not over them.
  const there = film.lettering ? [] : film.segments.filter(segment => segment.row === 'caption' && segment.start < to && endOf(segment) > from).sort((a, b) => a.start - b.start)
  for (const [index, one] of there.entries()) for (const other of there.slice(index + 1)) {
    const [begun, ended] = [other.start, Math.min(endOf(one), endOf(other))]
    if (ended - begun <= TOGETHER) continue
    const [a, b] = [laid(one), laid(other)]
    if (a?.rows.some(row => b?.rows.some(over => { const [first, second] = [boxOf(row), boxOf(over)]; return shared(first, second) > 0.1 * Math.min(first.width * first.height, second.width * second.height) }))) found.push({ what: 'caption_on_caption', from: round(begun), to: round(ended), segments: [one.id, other.id], how: 'These two captions lie over each other while both are there. Put one elsewhere (its look.x, look.y), or end the first sooner.' })
  }
  return found
}
