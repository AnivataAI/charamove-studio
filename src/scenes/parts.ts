// Which parts of the figures a scene is given a picture of (`parts` in guide.md), and which a segment before them can be
// masked by: a word for what is usually meant, or the kinds of layers by their own names.

const FACE = /^(?:face|facedetail|nose|ears|eyebrow|eyewhite|irides|eyelash|eye-.+|iris-.+|mouth-.+|maniac-.+|accent-blush)$/
const WORDS: Readonly<Record<string, (role: string) => boolean>> = {
  hair: role => role === 'front-hair' || role === 'back-hair',
  face: role => FACE.test(role),
  clothes: role => ['topwear', 'bottomwear', 'legwear', 'footwear', 'neckwear', 'collar-front', 'collar-back'].includes(role),
  // Sleeve and hand are one picture.
  arms: role => role === 'handwear',
  accessories: role => ['headwear', 'earwear', 'eyewear'].includes(role),
}
/** What a segment can be masked by, as the user reads it too. */
export const PART_WORDS = ['hair', 'face', 'clothes', 'arms', 'accessories'] as const
export type PartWord = (typeof PART_WORDS)[number]
export const isPart = (mask: string | undefined): mask is PartWord => PART_WORDS.includes(mask as never)

/** So many are told apart in one picture: by its red, green and blue. */
export const MOST_PARTS = 3
/** Those there are where `uses` has parts and nothing says which. */
const USUAL = ['hair', 'face', 'clothes']
const LINE = /^[ \t]*export\s+const\s+parts\s*=\s*(\[[^\]]*\]|'[^']*'|"[^"]*")/m

/** The parts the scene of `code` asks for, each a word, a kind of layer, or several with + between them. */
export function partsOf(code: string): readonly string[] {
  const named = [...(LINE.exec(code)?.[1] ?? '').matchAll(/'([^']*)'|"([^"]*)"/g)].map(([, one, two]) => one ?? two)
  return named.length > 0 ? named.slice(0, MOST_PARTS) : USUAL
}

/** The arm of a gesture is told apart as the arm is (the player's partRole). */
const roleOf = (role: string) => (/^arm-variant(?:-hand)?$/.test(role) ? 'handwear' : role)
/** What of a figure drawn in `layers` of these kinds can be asked for by name, besides what is of her face or comes with a look. */
export const askable = (roles: readonly string[]): string[] => [...new Set(roles.map(roleOf))].filter(role => !FACE.test(role) && !/^(?:accent|anger|lovestruck|speechless)-/.test(role))

/** The kinds of layers that `asked` means, of those there are in a figure. */
export const rolesOf = (asked: string, roles: readonly string[]): string[] => {
  const each = asked.split('+').map(name => name.trim())
  return roles.filter(role => each.some(name => (Object.hasOwn(WORDS, name) ? WORDS[name](role) : roleOf(name) === role)))
}
