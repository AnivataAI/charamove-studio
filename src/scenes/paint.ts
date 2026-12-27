// Draws one picture by code, in the room scenes run in (room.ts): no net, no files, and stopped when it takes too long.
// What is drawn is no moment of a film but a layer of the figure (../animate/figurePaint.ts): the code gets the pictures
// and places it is given as fields of `f`, beside what a scene has there.

import type { Sheet } from './sense.js'
import { Room } from './room.ts'

/** So long (ms) one picture may take: they are larger than a film's frame, and made once. */
const WITHIN = 20_000
/** What makes a scene what it is in a film; a picture has none of it, and two of them are taken up by what gives it its fields. */
const NOT_HERE = /^[ \t]*export\s+(?:async\s+)?(?:const|let|var|function|class)\s+(params|setup|step|uses|camera|light|captions)\b/m

/** Nothing is heard and nothing said. */
const SILENT = (width: number, height: number): Sheet => ({
  beats: [], bars: [], inBar: 4, each: 0.5, rate: 60, loud: new Uint8Array(2), bands: new Uint8Array(32), voice: new Uint8Array(2), lines: [],
  rooms: [{ x: width / 2, y: height / 2, width, height, side: 'all' }],
}) as unknown as Sheet

/** What one picture is drawn with: `f.<name>` of each, those that are null too. */
export interface Paints {
  width: number
  height: number
  /** They are given away: the room closes them. */
  pictures: Readonly<Record<string, ImageBitmap | null>>
  /** Numbers, words and lists. */
  told: Readonly<Record<string, unknown>>
}

/** `code` with what puts the fields in `f`, after its last line: its own lines keep their numbers. */
export function withFields(code: string, pictures: readonly string[]): string {
  const params = pictures.map(name => `${JSON.stringify(name)}: { type: 'image' }`).join(', ')
  const own = (name: string, value: string) => `Object.defineProperty(f, ${name}, { value: ${value}, enumerable: true, configurable: true })`
  return `${code}\n;const _studio_params = { ${params}${params ? ', ' : ''}_told: '{}' }; function _studio_setup(f) { for (const name of ${JSON.stringify(pictures)}) ${own('name', 'f.params[name]')}; for (const [name, value] of Object.entries(JSON.parse(f.params._told))) ${own('name', 'value')}; return {} } export { _studio_params as params, _studio_setup as setup }`
}

/** Why `code` cannot be run as one that draws a picture, before it is; null when nothing is seen. */
export function refusedCode(code: string): string | null {
  const other = NOT_HERE.exec(code)?.[1]
  if (other) return `leave out export ${other}: this draws one picture, so there is draw(f) alone`
  return /\bexport\b[^;{]*\bdraw\b|\bexport\s*\{[^}]*\bdraw\b/.test(code) ? null : 'the code must have: export function draw(f) { … }'
}

/** A room with `code` in it, to draw pictures one after another. */
export class Brush {
  private readonly room = new Room()

  private constructor(private readonly pictures: readonly string[]) {}

  /** `pictures`: the names of all it will be given. Throws as the room does (SceneWrong with its line, SceneSlow, RoomClosed). */
  static async of(code: string, pictures: readonly string[]): Promise<Brush> {
    const brush = new Brush(pictures)
    try {
      await brush.room.load(withFields(code, pictures))
      return brush
    } catch (error) {
      brush.close()
      throw error
    }
  }

  async paint({ width, height, pictures, told }: Paints): Promise<ImageBitmap> {
    const there = this.pictures.flatMap(name => (pictures[name] ? [[name, pictures[name]] as const] : []))
    const values = { _told: JSON.stringify(told), ...Object.fromEntries(there.map(([name]) => [name, name])) }
    await this.room.tune({ width, height, seed: 1, duration: 1, into: 0, offset: 0, sheet: SILENT(width, height), values, images: there })
    const { picture } = await this.room.draw({ time: 0, across: width, down: height, view: { x: 0, y: 0, width, height, zoom: 1 }, figures: [] }, WITHIN)
    return picture
  }

  /** What it wrote to its console. */
  get said(): readonly string[] {
    return this.room.said
  }

  close(): void {
    this.room.close()
  }
}
