// The code pictures of hers were drawn by, by the picture: so an AI can ask for it and go on from there, in this
// session or a later one. The picture itself is in the record; this is beside it, on this computer alone.

const KEY = 'studio-painted-by-code'
/** So many letters are kept in all, the last drawn: the page keeps its drafts in the same few megabytes, and those come first. */
const MOST = 500_000

/** Where a picture lay in the canvas it was drawn on: what is kept of it is cut to what is drawn. */
export interface Frame { width: number, height: number, left: number, top: number }
interface Kept { code: string, images: Record<string, Frame | null> }

/** Keeps `code` for the picture `image`. `frame`: of a piece that was added. */
export function keepCode(image: string, code: string, frame: Frame | null = null) {
  const others = all().map(kept => ({ ...kept, images: Object.fromEntries(Object.entries(kept.images).filter(([hash]) => hash !== image)) }))
  const same = others.find(kept => kept.code === code)
  const next = [...others.filter(kept => kept !== same && Object.keys(kept.images).length > 0), { code, images: { ...same?.images, [image]: frame } }]
  while (next.length > 1 && next.reduce((many, kept) => many + kept.code.length + Object.keys(kept.images).length * 120, 0) > MOST) next.shift()
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // No room, or nowhere to keep it: the picture is there all the same.
  }
}

/** The code `image` was drawn by, and its frame; undefined when it was not, or it is not known here. */
export function codeOf(image: string | undefined): { code: string, frame: Frame | null } | undefined {
  const kept = image === undefined ? undefined : all().find(({ images }) => Object.hasOwn(images, image))
  return kept && { code: kept.code, frame: kept.images[image!] }
}

function all(): Kept[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter(each => typeof each?.code === 'string' && typeof each.images === 'object' && each.images !== null) : []
  } catch {
    return []
  }
}
