// A number, a colour or a place that is another as a scene goes on: what it is at some moments, and how it passes from each to
// the next. Moments are the scene's own (f.time). It is part of the program that runs inside the room, and the
// studio's page reads it as well.

export const EASES = ['soft', 'crisp', 'even', 'hold']
/** So many rounds a stretch is added up in: as it says itself it needs two, made something else of more. */
const [KEY_ROUNDS, KEY_ROUNDS_MADE] = [2, 32]

export const isKeyed = value => Array.isArray(value)

const easedBy = (ease, share) => (ease === 'hold' ? 0 : ease === 'even' ? share : ease === 'crisp' ? 1 - (1 - share) ** 3 : share * share * (3 - 2 * share))
const channelsOf = colour => [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16))
const keyBetween = (from, to, share) => {
  if (typeof from === 'number') return from + (to - from) * share
  if (from === null || to === null) return to ?? from
  if (typeof from === 'object') return Object.fromEntries(Object.entries(from).map(([name, value]) => [name, value + (to[name] - value) * share]))
  const [a, b] = [channelsOf(from), channelsOf(to)]
  return `#${a.map((value, index) => Math.round(value + (b[index] - value) * share).toString(16).padStart(2, '0')).join('')}`
}

/** What `keys` come to at `time`, each made what `as` says of it: before the first and after the last it stays as they are. */
export function keyedAt(keys, time, as = value => value) {
  const next = keys.findIndex(({ at }) => at > time)
  if (next === 0) return as(keys[0].value)
  const from = keys[next < 0 ? keys.length - 1 : next - 1]
  if (next < 0) return as(from.value)
  const to = keys[next]
  return keyBetween(as(from.value), as(to.value), easedBy(from.ease, (time - from.at) / (to.at - from.at)))
}

/** A number that goes by whole ones (`whole`: its code says so) is a whole one on its way too: so many of something. */
export const stepped = (value, whole) => (whole && typeof value === 'number' ? Math.round(value) : value)

/** What `keys` of numbers add up to from 0 to `time`, each made `made` of. */
export function keyedSum(keys, time, made) {
  let sum = 0
  const ends = [0, ...keys.map(({ at }) => at).filter(at => at > 0 && at < time), time]
  for (let index = 1; index < ends.length; index += 1) {
    const [from, to] = [ends[index - 1], ends[index]]
    // The one it goes by is taken where the stretch lies: at its ends one may leap.
    const [middle, rounds] = [(from + to) / 2, made ? KEY_ROUNDS_MADE : KEY_ROUNDS]
    const after = keys.findIndex(({ at }) => at > middle)
    const own = after <= 0 ? [keys[after < 0 ? keys.length - 1 : 0]] : [keys[after - 1], keys[after]]
    const at = time => { const value = own.length < 2 ? own[0].value : keyBetween(own[0].value, own[1].value, easedBy(own[0].ease, (time - own[0].at) / (own[1].at - own[0].at))); return made ? made(value) : value }
    const each = (to - from) / rounds
    for (let round = 0; round < rounds; round += 2) sum += (at(from + round * each) + 4 * at(from + (round + 1) * each) + at(from + (round + 2) * each)) * each / 3
  }
  return sum
}
