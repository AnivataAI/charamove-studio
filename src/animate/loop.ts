// An action that goes round (document.ts): its end is its beginning, so what is over its end is still
// there at its beginning, and what begins there is on its way before its end.

import type { Film, Segment } from './document.ts'

type Round = Pick<Film, 'action' | 'seconds' | 'segments'>

export const loops = ({ action }: Pick<Film, 'action'>): boolean => action?.loop === true

/** `time` as it is the first time round. */
export const once = (film: Pick<Film, 'action' | 'seconds'>, time: number): number => (loops(film) ? ((time % film.seconds) + film.seconds) % film.seconds : time)

/** Its segments `before` times round before the first and `after` times after it; no more than they are when it does not go round. */
export function around(film: Round, before: number, after: number): readonly Segment[] {
  if (!loops(film)) return film.segments
  const own = film.segments.filter(({ start }) => start < film.seconds)
  return Array.from({ length: before + after + 1 }, (_, index) => (index - before) * film.seconds)
    .flatMap(by => own.map(segment => ({ ...segment, start: segment.start + by, duration: Math.min(segment.duration, film.seconds) })))
}
