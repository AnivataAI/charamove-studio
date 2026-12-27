// A place that is set of a scene, a point or an area: kept as shares of the picture that is filmed, or beside a face, it
// is given to the scene in its own units, where the shot shows it at the moment. It is part of the program that runs
// inside the room, and the studio's page reads it as well.

/** So far beside the picture a place may be, in shares of it. */
export const BESIDE = 0.5
const isShare = value => typeof value === 'number' && Number.isFinite(value)
/** Whether `value` is one of `kind`: `x` and `y` of a point or of an area's upper left corner; `with` whom it goes. In shares, never pixels: only from a small face may it be far. */
export const isPlace = (value, kind = value?.width === undefined ? 'point' : 'area') => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const { x, y, width, height, with: whom } = value
  if (whom !== undefined && !(typeof whom === 'string' && whom.length <= 40)) return false
  if (kind === 'area' ? !(isShare(width) && isShare(height) && width > 0 && height > 0) : width !== undefined || height !== undefined) return false
  return [x, y, width ?? 0, height ?? 0].every(share => isShare(share) && Math.abs(share) <= (whom === undefined ? 4 : 10000))
}
/** Whether all of a place of the picture is in it, or no more than `beside` out of it. */
export const isWithin = ({ x, y, width = 0, height = 0 }, beside = BESIDE) => x >= -beside - 1e-6 && y >= -beside - 1e-6 && x + width <= 1 + beside + 1e-6 && y + height <= 1 + beside + 1e-6

/**
 * Where `value` is in a scene of `size`; null where whom it goes with is not there. `shot`: how what is filmed is seen by one
 * that stands before the camera, so many times larger (`by`), turned (`cos`, `sin`) and put elsewhere (`x`, `y`). `faces`: by whose they are, in the scene's units.
 * Beside a face, all is in shares of its height, from its middle on.
 */
export function placeOn(value, size, shot, faces) {
  const face = value.with === undefined ? null : faces && Object.hasOwn(faces, value.with) ? faces[value.with] : null
  if (value.with !== undefined && !face) return null
  const { width = 0, height = 0 } = value
  const middle = { x: value.x + width / 2, y: value.y + height / 2 }
  const { x, y, cos, sin, by } = shot ?? { x: 0, y: 0, cos: 1, sin: 0, by: 1 }
  const at = face
    ? { x: face.x + face.width / 2 + middle.x * face.height, y: face.y + face.height / 2 + middle.y * face.height }
    : { x: x + (middle.x * size.width * cos - middle.y * size.height * sin) * by, y: y + (middle.x * size.width * sin + middle.y * size.height * cos) * by }
  if (value.width === undefined) return { ...at, scale: by }
  const [wide, high] = face ? [width * face.height, height * face.height] : [width * size.width * by, height * size.height * by]
  return { x: at.x - wide / 2, y: at.y - high / 2, width: wide, height: high, scale: by }
}
