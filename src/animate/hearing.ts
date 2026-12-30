// The page's side of listening to a film's voice (hearing.worker.ts), and of reading its words.

import type { StudioHost } from '../host.ts'
import type { Beats } from './beats.ts'
import type { Film, Words } from './document.ts'
import type { HearingAsked, HearingTold } from './hearing.worker.ts'
import type { Sounds } from './sounds.ts'
import type { Line, Readers, Said } from './speech.ts'
import { koreanSaid } from './korean.ts'
import { oneChannel, voiceOf } from './sounds.ts'
import { isKana, linesOf, saidIn, unitsOf } from './speech.ts'

/** How each line of `words` is read: kana, pinyin apart by spaces, or Korean by its sounds; what is in Latin letters as it is written. */
export const readingsOf = (host: Pick<StudioHost, 'readings'>, words: Words): Promise<string[]> => readLines(host, linesOf(words.text).map(({ text }) => text), words)

/** Which of `lines`, read as `read` has them, have kanji, or hanja, that no reading was found for: the mouth passes over those. */
export const unreadIn = (lines: readonly string[], read: readonly string[], { language }: Pick<Words, 'language'>): string[] => (language === 'ja' || language === 'ko' ? lines.filter((_, index) => /\p{Script=Han}/u.test(read[index] ?? '')) : [])

/** How each of `lines` is read. */
export async function readLines(host: Pick<StudioHost, 'readings'>, lines: string[], words: Omit<Words, 'text'>): Promise<string[]> {
  const own = words.readings ?? {}
  if (words.language === 'en') return lines
  if (words.language === 'zh') {
    const { pinyin } = await import('pinyin-pro')
    return lines.map(line => {
      if (own[line] !== undefined) return own[line]
      const read = pinyin(line, { toneType: 'none', type: 'array', v: true })
      for (const [written, said] of Object.entries(own)) {
        const syllables = said.trim().split(/\s+/)
        for (let at = line.indexOf(written); at >= 0 && written !== '' && syllables.length === [...written].length; at = line.indexOf(written, at + 1)) read.splice([...line.slice(0, at)].length, syllables.length, ...syllables)
      }
      // What is not Chinese comes letter by letter, or not at all alike: it is taken from the line itself.
      const letters = [...line]
      if (read.length !== letters.length) return read.map(one => one.trim()).filter(Boolean).join(' ')
      let at = 0
      return unitsOf(line).map(unit => {
        while (letters[at].trim() === '') at += 1
        const own = read[at]
        at += [...unit].length
        return [...unit].length > 1 ? unit : own
      }).join(' ')
    })
  }
  const asked = lines.map(line => {
    let said = line
    // The longest first: one word may be in another.
    if (own[line] === undefined) for (const written of Object.keys(own).sort((a, b) => b.length - a.length)) if (written !== '') said = said.replaceAll(written, own[written])
    return own[line] ?? said
  })
  if (words.language === 'ko') return asked.map((said, index) => own[lines[index]] ?? koreanSaid(said))
  const kanji = asked.filter(line => !isKana(line))
  const read = kanji.length > 0 ? await host.readings(kanji) : []
  return asked.map(line => (isKana(line) ? line : read[kanji.indexOf(line)] ?? line))
}

/** The sounds of a film's words, and its lines. */
export async function saidOf(host: Pick<StudioHost, 'readings'>, words: Omit<Words, 'text'>, lines: Line[]): Promise<{ said: Said[], lines: Line[] }> {
  const read = await readLines(host, lines.map(({ text }) => text), words)
  const readers: Readers = {}
  if (words.language === 'zh') readers.pinyin = text => read[lines.findIndex(line => line.text === text)]?.trim().split(/\s+/) ?? []
  if (words.language === 'en' || read.some(line => /[a-z]{2}/i.test(line))) {
    const { dictionary } = await import('cmu-pronouncing-dictionary')
    readers.word = word => (Object.hasOwn(dictionary, word) ? dictionary[word] : undefined)
  }
  return { said: saidIn(words.language === 'ja' || words.language === 'ko' ? lines.map((line, index) => ({ ...line, text: read[index] })) : lines, words.language, readers), lines }
}

const RATE = 24000

export class Hearing {
  private worker: Worker | null = null
  private readonly waiting = new Map<number, { resolve: (told: HearingTold) => void, reject: (error: Error) => void }>()
  private count = 0
  private sent: string | null = null

  /** Listens to `film`'s voice; null when it has none. `said`: null for by the sound alone. */
  async hear(film: Film, sounds: Sounds, ask: { said: Said[] | null, lines: Line[], mouth: boolean, captions: boolean }): Promise<HearingTold | null> {
    const segments = film.segments.filter(({ row, kind, media }) => row === 'sound' && kind === 'voice' && sounds.has(media!))
    if (segments.length === 0) return null
    const key = JSON.stringify([film.id, film.seconds, segments.map(({ media, start, duration, into }) => [film.media[media!].hash, start, duration, into ?? 0])])
    const samples = this.sent === key ? undefined : await voiceOf(film, sounds, RATE)
    const worker = this.worker ??= this.make()
    const id = ++this.count
    const asked: HearingAsked = { id, key, rate: RATE, ...ask, ...(samples ? { samples } : {}) }
    const told = new Promise<HearingTold>((resolve, reject) => this.waiting.set(id, { resolve, reject }))
    worker.postMessage(asked, samples ? [samples.buffer] : [])
    this.sent = key
    return told
  }

  /** The beats of a piece of music; null where there are none to be sure of. */
  async beatsOf(sound: AudioBuffer): Promise<Beats | null> {
    const samples = await oneChannel(sound, RATE)
    const worker = new Worker(new URL('./beats.worker.ts', import.meta.url), { type: 'module' })
    try {
      return await new Promise((resolve, reject) => {
        worker.onmessage = ({ data }: MessageEvent<Beats | null>) => resolve(data)
        worker.onerror = event => reject(new Error(event.message || 'the music could not be listened to'))
        worker.postMessage({ samples, rate: RATE }, [samples.buffer])
      })
    } finally {
      worker.terminate()
    }
  }

  private make(): Worker {
    const worker = new Worker(new URL('./hearing.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<HearingTold>) => {
      const waits = this.waiting.get(data.id)
      this.waiting.delete(data.id)
      if (data.error) waits?.reject(new Error(data.error))
      else waits?.resolve(data)
    }
    worker.onerror = event => {
      this.dispose(new Error(event.message || 'the voice could not be listened to'))
    }
    return worker
  }

  /** Stops what goes on; what waited for it is told. */
  dispose(why = new Error('stopped')): void {
    this.worker?.terminate()
    this.worker = null
    this.sent = null
    for (const { reject } of this.waiting.values()) reject(why)
    this.waiting.clear()
  }
}
