// The code pictures of hers were drawn by, by the picture: so an AI can ask for it and go on from there, in this
// session or a later one. The picture itself is in the record; this is beside it, on this computer alone.

const KEY = 'studio-painted-by-code'
/** So many letters are kept in all, the last drawn: the page keeps its drafts in the same few megabytes, and those come first. */
const MOST = 500_000

/** Where a picture lay in the canvas it was drawn on: what is kept of it is cut to what is drawn. */
export interface Frame { width: number, height: number, left: number, top: number }
/** Of a picture drawn by code: `frame`, of a piece that was added; `from`, the one it had before any code drew over it, and where in the canvas that lay. */
export interface Drawing { frame?: Frame, from?: { image: string, left: number, top: number } }
/** `code` is null when it had to make room. */
export interface Painted extends Drawing { code: string | null }
interface Kept { code: string | null, images: Record<string, Drawing> }
/** So many pictures are still known to be drawn by code, and over what, when the code is gone. */
const MARKS = 400

/** Keeps `code` for the picture `image`. */
export function keepCode(image: string, code: string, drawing: Drawing = {}) {
  const others = all().map(kept => ({ ...kept, images: Object.fromEntries(Object.entries(kept.images).filter(([hash]) => hash !== image)) }))
  const same = others.find(kept => kept.code === code)
  const next = [...others.filter(kept => kept !== same && Object.keys(kept.images).length > 0), { code, images: { ...same?.images, [image]: drawing } }]
  const lettersOf = (all: readonly Kept[]) => all.reduce((many, kept) => many + (kept.code?.length ?? 0) + Object.keys(kept.images).length * 250, 0)
  let rest = next
  for (let gone = 1; gone < next.length && lettersOf(rest) > MOST; gone += 1) rest = withoutCode(next, gone)
  // No room, or nowhere to keep it: the picture is there all the same.
  if (!put(rest)) put(withoutCode(next))
}

/** `all`, the first `many` of them without their code. */
function withoutCode(all: readonly Kept[], many = all.length): Kept[] {
  const marks = all.slice(0, many).flatMap(({ images }) => Object.entries(images)).slice(-MARKS)
  return [...(marks.length > 0 ? [{ code: null, images: Object.fromEntries(marks) }] : []), ...all.slice(many)]
}

function put(all: readonly Kept[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
    return true
  } catch {
    return false
  }
}

/** The code `image` was drawn by, and how; undefined when it was not, or that is not known here. */
export function codeOf(image: string | undefined): Painted | undefined {
  const kept = image === undefined ? undefined : all().find(({ images }) => Object.hasOwn(images, image))
  return kept && { ...kept.images[image!], code: kept.code }
}

/** Forgets all code, to make room for what matters more; which pictures code drew, and over what, takes little and stays. */
export function forgetCode() {
  if (!all().some(({ code }) => code !== null)) return
  // Less than there is may not go where there is no room at all.
  if (!put(withoutCode(all()))) localStorage.removeItem(KEY)
}

function all(): Kept[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter(each => (typeof each?.code === 'string' || each?.code === null) && typeof each.images === 'object' && each.images !== null) : []
  } catch {
    return []
  }
}
