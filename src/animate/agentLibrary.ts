// What an AI does with figures beside changing one (agentFigure.ts): names them, puts them aside, goes back to a
// version, compares two, sees how full a package is and writes it out. What cannot be taken back, is seen by
// others or costs something it only asks for: the studio's own sheet asks the user, and they press.

import type { Draft, Playback } from '../edits.ts'
import type { Doing, Wanted } from '../exporting.ts'
import type { Asked, Managed } from '../figureDesk.ts'
import type { FrameChoice } from '../frames.ts'
import type { Figure, StudioHost } from '../host.ts'
import type { AgentFigure, Asked as Pose, Done } from './agentFigure.ts'
import type { By } from './filmStore.ts'
import { differencesBetween, pieceOf } from '../differences.ts'
import { draftFrom, named, withBoth } from '../edits.ts'
import { FIGURE_FRAME_CLIPS } from '@myriad-you/figure-player/workbench'
import { ALL_FRAMES, sizeOfFrames } from '../frames.ts'
import { healthOf } from '../health.ts'
import { characterOf } from '../characters.ts'
import { alikeIn, faceName, forbidsChanges, madeOf } from '../livliv/made.ts'
import { controlsOf, gesturesOf } from '../looking.ts'
import { looksOf } from '../looks.ts'
import { canvasOf } from '../newPiece.ts'
import { newerBy } from '../project.ts'
import { uncut } from '../updates.ts'
import { piecesOf, readVersion } from '../versionRead.ts'
import { heldOf, loaded, STEP_NAMES } from './agentFigure.ts'
import { NotDone, refuseElsewhere } from './notDone.ts'

/** Said of a file a newer studio made; `version`: that one's, when it is told. */
export const needsNewer = (version: string) => `This was made with a newer Charamove Studio${version ? ` (${version})` : ''} than this one, which does not open it. Ask the user to update the studio.`

/** Why a .chara or project file was not brought in, by what the shell says. */
const NOT_IN: Readonly<Record<string, string>> = {
  'chara-not-one': 'This file is not a Charamove figure: other programs end files of their own the same.',
  'chara-broken': 'This file is damaged: it has to be got again.',
  'chara-large': 'What is in this file is too large to open.',
  'project-not-one': 'This file is not a project of the studio’s.',
  'project-broken': 'This project file is damaged: it has to be got again.',
  'project-large': 'What is in this project is too large to open.',
  'package-older': 'It is in a format older than the studio reads: it has to be made again.',
  'library-changed': 'Something it goes with was removed meanwhile. Bring it in again.',
  'project-film': 'This project is a film’s: open it with open_project, file. Its figures come with it.',
}

export interface Managing { figure?: string, action: 'rename' | 'put_aside' | 'put_back' | 'use_version' | 'discard' | 'bring_in' | 'convert' | 'read_site', name?: string, version?: string, path?: string, base_rev?: string, label?: string }
export interface Asking { for: 'remove' | 'save_to_site' | 'use_version' | 'redraw', figure?: string, version?: string, piece?: string, layer?: string, words?: string, base_rev?: string }
export interface Exporting { what?: 'layers' | 'package' | 'project' | 'engine' | 'picture', name?: string, pose?: Pose, folder?: boolean, zip?: boolean, frames?: { groups?: FrameChoice['groups'], width?: number, fps?: number, none?: boolean } }

/** The most of what is otherwise that is told at once. */
const MOST = 200
/** Of how many versions, the latest ones, it is told what they changed. */
const MOST_READ = 30

const HEALTH: Record<string, string> = {
  whole: 'She is not split piece by piece: whole kinds of clothes are changed at once.',
  holdsSkin: 'Skin is drawn in one with these: they cannot be coloured or taken off. They can be drawn over (redraw), and what is not skin split off, which can then be coloured or taken off.',
  hidden: 'What lies under these is not drawn: taking off what covers them may show a hole.',
  noTurn: 'No turned pictures of her head were made: it turns less well.',
  noAnchors: 'Her points were not found: some movements are left out.',
}

const PUT_ON = ' The mark its file asks for is put on films, pictures and frames.'
export const MARKS = { none: '', livliv: PUT_ON, text: PUT_ON, other: ' It asks for a mark to be shown that the studio cannot draw: the user adds it before anything is published.' }

/** Of a figure made of a character in another format, LivLiv's as a rule: on what terms it is, and what of the character it has not. */
export function madeTold(playback: object) {
  const made = madeOf(playback)
  if (!made) return {}
  const { format, about, lost } = made
  return {
    made_from: {
      source_format: format,
      source_name: about.name,
      source_author: about.author ?? null,
      source_license: about.license ?? null,
      terms: `${forbidsChanges(about) ? 'This licence forbids passing on what was changed: the figure is for the user alone.' : 'The licence of the character is that of the figure too: before it is published or passed on, the user checks that it allows changes and passing on.'}${MARKS[about.watermark.kind]}`,
      ...(format !== 'livliv' ? {} : { lost: {
        source_faces_only_alike: alikeIn(lost).alike.map(face => faceName(face, 'en')),
        source_faces_gone: alikeIn(lost).gone.map(face => faceName(face, 'en')),
        laugh_as_drawn: lost.laugh,
        switches_fixed: lost.toggles,
        parts_no_longer_moving_alone: lost.parts,
        ornaments_no_longer_swaying: lost.chains,
        also: `${(playback as { layers?: { strands?: unknown[] }[] }).layers?.some(layer => layer.strands?.length) ? '' : 'Her hair goes with her head and does not swing by itself. '}The clothes are one layer with the skin: what is not skin is split off (edit_figure: split) before it can be coloured or taken off, and where it is taken off nothing is drawn under it. The layer can also be drawn over (redraw). She has no hand gestures. A wide turn or tilt of the head may show small marks along the hair and clothes.`,
      } }),
    },
  }
}

export class AgentLibrary {
  /** How much of the frames for a game engine is recorded, 0 to 1, while they are. */
  recorded: number | null = null

  constructor(
    private readonly host: StudioHost,
    private readonly her: AgentFigure,
    /** All figures there are, those put aside too. */
    private readonly figures: () => Promise<Figure[]>,
  ) {}

  private async named(key: string | undefined): Promise<Figure> {
    const wanted = key ?? this.her.opened?.key
    if (wanted === undefined) throw new NotDone('bad_value', 'figure is needed: a key from get_project.')
    const figure = (await this.figures()).find(({ key }) => key === wanted)
    if (!figure) throw new NotDone('not_found', `There is no figure ${wanted}. get_project lists them.`)
    return figure
  }

  async manage({ figure: key, action, name, version, path, base_rev, label }: Managing, by: By): Promise<Done> {
    const { hands } = this.her.desked(by)
    const does = (what: Managed) => hands.manage(by, label?.trim() || action.replaceAll('_', ' '), what)
    if (action === 'read_site') {
      await this.her.free(by, true)
      const site = await hands.refresh()
      if (site.state === 'failed') throw new Error(site.why)
      if (site.state === 'none') throw new NotDone('cannot_do', 'The studio is connected to no site. The user connects it in the studio’s settings.')
      if (site.state === 'looking') throw new NotDone('busy', 'The site is being read already. Try again in a few seconds.')
      return { data: { figures: site.shown.figures.map(({ key, name, versions, site }) => ({ key, source_name: name, worn: site!.worn, versions: versions.length })) } }
    }
    if (action === 'bring_in') {
      if (path === undefined) throw new NotDone('bad_value', 'path is needed: a figure’s .chara file or project (.charaproj), or the folder of its package.')
      refuseElsewhere(path)
      await this.her.free(by, true)
      const figure = await does({ do: 'import', path }).catch((error) => {
        const said = String(error instanceof Error ? error.message : error)
        const newer = newerBy(said)
        if (newer !== null) throw new NotDone('needs_update', needsNewer(newer))
        throw new NotDone('bad_value', NOT_IN[said] ?? `It could not be brought in (${said.slice(0, 160)}). path must be the whole path of a figure’s .chara file or project (.charaproj), or of the folder of its package.`)
      })
      return { data: { key: figure!.key, source_name: figure!.name, versions: figure!.versions.length, ...(figure!.draftLeft ? { unsaved_not_brought: figure!.draftLeft === 'mine' ? 'Something else is unsaved on her here, and stays; what was unsaved in the project was left out.' : 'What was unsaved in the project was left out: there is no room for it.' } : {}), how: 'Open her with open_figure to change her, or put her in a film with open_project.' } }
    }
    if (action === 'convert') {
      const one = characterOf(key)
      const kept = one?.kind === 'livliv' ? one.hash : null
      if (kept === null && path === undefined) throw new NotDone('bad_value', 'figure (the key of a LivLiv character, from get_project) or path (its .livliv file) is needed.')
      if (kept === null) refuseElsewhere(path!)
      await this.her.free(by, true)
      const figure = (await does({ do: 'convert', whence: kept === null ? { path: path! } : { hash: kept } }))!
      const { anime25dPlayback } = await this.host.manifest(figure.versions[0])
      return { data: { key: figure.key, source_name: figure.name, versions: figure.versions.length, ...madeTold(anime25dPlayback as object), how: 'Tell the user what is lost and the terms. Open her with open_figure to change her, or put her in a film with open_project. The LivLiv character itself is as it was.' } }
    }
    const named = await this.named(key)
    // Waited for before anything is looked at: from here on the user does nothing in between.
    await this.her.free(by, true)
    if (action === 'use_version' || action === 'discard') {
      const { figure } = this.her.out().out
      if (named.key !== figure.key) throw new NotDone('cannot_do', 'That is done with the figure that is open: open_figure first.')
      if (base_rev === undefined) throw new NotDone('bad_value', 'base_rev is needed: the rev of the figure you last read.')
      this.her.refuseChanged(base_rev, by)
      if (action === 'discard') {
        if (!this.her.opened!.unsaved) throw new NotDone('cannot_do', 'Nothing of her is unsaved.')
        await does({ do: 'discard' })
        return { data: { ...this.her.shortly(), how: 'She is as she was saved last. undo with of figure brings back what was unsaved.' } }
      }
      if (version === undefined || !figure.versions.includes(version)) throw new NotDone(version === undefined ? 'bad_value' : 'not_found', 'version must be one of hers: get_figure with versions lists them.')
      if (figure.site) throw new NotDone('cannot_do', 'On the site a version is seen by others at once: ask_user for use_version.')
      if (version === this.her.opened!.version) throw new NotDone('cannot_do', 'She is shown as that version already.')
      const { unsaved } = this.her.opened!
      await does({ do: 'use', version })
      return { data: { ...this.her.shortly(), version, how: `All other versions are kept.${unsaved ? ' What was unsaved is off her now, and is not saved: undo with of figure brings it back.' : ''}` } }
    }
    const figure = named
    if (figure.site) throw new NotDone('cannot_do', 'She is one of the site’s: that is done on the website.')
    if (action === 'rename') {
      if (!name?.trim()) throw new NotDone('bad_value', 'name is needed.')
      await does({ do: 'rename', figure, name: name.trim() })
      return { data: { key: figure.key, source_name: name.trim() } }
    }
    const aside = action === 'put_aside'
    if (Boolean(figure.aside) === aside) throw new NotDone('cannot_do', aside ? 'She is put aside already.' : 'She is not put aside.')
    await does({ do: 'aside', figure, aside })
    return { data: { key: figure.key, source_name: figure.name, put_aside: aside, how: aside ? 'She is off the list, with all her versions. put_back brings her back.' : 'She is on the list again.' } }
  }

  /** Has the user asked, and waits for what they say. */
  async ask({ for: what, figure: key, version, piece, layer, words, base_rev }: Asking, by: By): Promise<Done> {
    const { hands } = this.her.desked(by)
    if (what === 'remove' && key === undefined) throw new NotDone('bad_value', 'figure is needed: whom to delete.')
    const figure = what === 'remove' ? await this.named(key) : null
    // Waited for before anything is looked at: from here on the user does nothing in between.
    await this.her.free(by, what === 'remove')
    const asked = ((): Asked => {
      if (figure) {
        if (figure.site) throw new NotDone('cannot_do', 'She is one of the site’s: she is deleted on the website.')
        return { what: 'remove', figure }
      }
      const { out } = this.her.out()
      if (key !== undefined && key !== out.figure.key) throw new NotDone('cannot_do', 'That is done with the figure that is open: open_figure first.')
      if (base_rev === undefined) throw new NotDone('bad_value', 'base_rev is needed: the rev of the figure you last read.')
      this.her.refuseChanged(base_rev, by)
      if (what === 'redraw') {
        const row = out.rows.find(({ target }) => target === piece)
        if (!row || !words?.trim()) throw new NotDone('bad_value', !row ? 'piece must be one of hers, from get_figure.' : 'words are needed: what the image service is to draw.')
        const named = layer ?? row.layers[0]
        if (layer === undefined && row.layers.length > 1) throw new NotDone('bad_value', `${piece} has several layers; say which: ${row.layers.join(', ')}.`)
        if (!row.layers.includes(named)) throw new NotDone('bad_value', `${piece} has no layer ${layer}: ${row.layers.join(', ')}.`)
        if (!out.editable) throw new NotDone('cannot_do', 'She can only be looked at.')
        if (out.draft.changes[row.target]?.removed) throw new NotDone('cannot_do', `${piece} is taken off: put_on first.`)
        return { what: 'repaint', row, layer: named, words: words.trim() }
      }
      if (!out.figure.site) throw new NotDone('cannot_do', what === 'save_to_site' ? 'She is not one of the site’s. save_figure saves her on this computer.' : 'She is on this computer: manage_figure, use_version, does it.')
      if (what === 'save_to_site') {
        if (!out.unsaved) throw new NotDone('cannot_do', 'Nothing of her is unsaved.')
        return { what: 'save-to-site' }
      }
      if (version === undefined || !out.figure.versions.includes(version)) throw new NotDone(version === undefined ? 'bad_value' : 'not_found', 'version must be one of hers: get_figure with versions lists them.')
      if (version === out.version) throw new NotDone('cannot_do', 'She is shown as that version already.')
      if (out.unsaved) throw new NotDone('cannot_do', 'Something of her is unsaved. Save it or discard it first.')
      return { what: 'use-on-site', version }
    })()
    const said = await hands.ask(by, asked)
    if ('held' in said) throw new NotDone('cannot_do', `The user was not asked: the layer holds part of ${said.held.join(', ')}. Take that off, or split it off, first.`)
    const now = this.her.shortly()
    const { why, words: sent } = said
    if (said.answered === 'failed') throw new NotDone('failed', `The user agreed, but it did not go through to the end${why === undefined ? '; the studio has told them why. Ask them what it says' : `. The studio told them: ${why.slice(0, 300)}`}. Look at what there is now before you ask again: some of it may have been done.`)
    const { answered } = said
    return { data: { answered, ...(answered === 'yes' && sent !== undefined ? { words_sent: sent } : {}), ...(now ? { figure_open: now } : {}), how: answered === 'yes' ? what === 'redraw' ? 'The layer is drawn anew in her draft, by words_sent, which may be others than yours. Look at her.' : 'It is done.' : 'The user did not want it. Nothing was done. Do not ask again unless they say so.' } }
  }

  /** What get_figure says beside what she can do: her versions with their times, two compared, how full she is. */
  async more(key: string, { versions, compare, health }: { versions?: boolean, compare?: string[], health?: boolean }): Promise<Record<string, unknown>> {
    if (!versions && !compare && !health) return {}
    const figure = await this.named(key)
    return {
      ...(versions ? { made: await this.made(figure) } : {}),
      ...(compare ? { compared: await this.compared(figure, compare as [string, string]) } : {}),
      ...(health ? { health: await this.health(figure) } : {}),
    }
  }

  private async made(figure: Figure) {
    const times = figure.site ? figure.site.made : (await this.host.versionTimes(figure.key)).map(time => (time === null ? null : new Date(time).toISOString()))
    const shown = figure.shown ?? figure.versions.length - 1
    const changed = await this.changedBy(figure)
    return figure.versions.map((version, index) => ({ version, ...(times[index] ? { at: times[index] } : {}), ...(index === shown ? { shown: true } : {}), ...(changed.has(version) ? { changed: changed.get(version) } : {}) }))
  }

  /** How much each version changed of the one before it, by the steps' names; those that cannot be told are left out. */
  private async changedBy(figure: Figure): Promise<Map<string, Record<string, number>>> {
    const changed = new Map<string, Record<string, number>>()
    for (const [index, version] of figure.versions.entries()) {
      if (index === 0 || index < figure.versions.length - MOST_READ) continue
      const [was, now] = await Promise.all([figure.versions[index - 1], version].map(id => readVersion(this.host, figure.key, id, false).catch(() => null)))
      const rows = was && now && was.base === now.base ? await piecesOf(this.host, figure.key, now.base) : null
      if (!rows) continue
      const counts: Record<string, number> = {}
      for (const { aspect } of differencesBetween(draftFrom(was!.record, rows), draftFrom(now!.record, rows), rows)) counts[STEP_NAMES[aspect] ?? aspect] = (counts[STEP_NAMES[aspect] ?? aspect] ?? 0) + 1
      changed.set(version, counts)
    }
    return changed
  }

  private async compared(figure: Figure, [first, second]: [string, string]) {
    const isOpen = figure.key === this.her.opened?.key
    const read = async (which: string): Promise<{ base: string, draft: (rows: Parameters<typeof draftFrom>[1]) => Draft }> => {
      if (which === 'draft') {
        if (!isOpen) throw new NotDone('cannot_do', 'Only the figure that is open has a draft: open_figure first.')
        const { out } = this.her.out()
        return { base: out.base, draft: () => out.draft }
      }
      if (!figure.versions.includes(which)) throw new NotDone('not_found', `She has no version ${which}. get_figure with versions lists them.`)
      const { base, record } = await readVersion(this.host, figure.key, which, figure.site !== undefined)
      return { base, draft: rows => draftFrom(record, rows) }
    }
    const [a, b] = [await read(first), await read(second)]
    const rows = a.base === b.base ? await piecesOf(this.host, figure.key, a.base) : null
    if (!rows) return { how: 'They were not made on one package, so what is otherwise cannot be listed. Look at each: look_figure with version.' }
    const [was, now] = [a.draft(rows), b.draft(rows)]
    const called = new Map(named(withBoth(rows, was, now), now.changes).map(({ target, label }) => [target, label]))
    const all = differencesBetween(was, now, rows)
    const plain = (steps: readonly object[]) => steps.map(step => Object.fromEntries(Object.entries(step).filter(([name]) => name !== 'op' && name !== 'target')))
    return {
      differences: all.slice(0, MOST).map(difference => {
        const piece = pieceOf(difference, rows)
        const label = called.get(piece)
        return { what: STEP_NAMES[difference.aspect] ?? difference.aspect, of: difference.target, ...(piece === difference.target ? {} : { piece }), ...(label === undefined ? {} : { source_name: label }), first: plain(difference.a), second: plain(difference.b) }
      }),
      ...(all.length > MOST ? { more: all.length - MOST } : {}),
      how: all.length === 0 ? 'No change of one is not in the other. The pictures can still differ, when the package was made anew: look_figure with against shows it.' : 'An empty first or second: there it is as the package has it. Hue is in degrees; lengths are pixels on her canvas.',
    }
  }

  private async health(figure: Figure) {
    const { opened } = this.her
    const draft = figure.key === opened?.key && opened.unsaved
    const id = draft ? null : figure.key === opened?.key ? opened.version : figure.versions[figure.shown ?? figure.versions.length - 1]
    if (figure.site && id !== null) await this.host.fetchVersion(figure.key, id)
    const { manifest, url } = await (id === null ? this.her.drafted() : loaded(this.host, id))
    const size = await fetch(url).then(got => got.blob()).then(createImageBitmap).finally(() => URL.revokeObjectURL(url))
    const { counts, notes, largest } = healthOf(manifest.anime25dPlayback as Playback, size)
    size.close()
    return {
      counts: counts.map(({ of, value, limit, close }) => ({ of: of === 'atlas' ? 'atlas, longer side' : of, value, limit, ...(close ? { close: true } : {}) })),
      notes: notes.map(note => ({ ...('rows' in note ? { pieces: note.rows.map(({ target }) => target) } : {}), how: HEALTH[note.kind] })),
      largest: largest.map(({ row, share }) => ({ piece: row.target, percent_of_atlas: Math.round(share * 1000) / 10 })),
      of: draft ? 'her with what is unsaved, as a save would make her' : 'the version she is shown as',
    }
  }

  /** Writes the version that is saved out: a package, a game engine's bundle, or a picture; or all of her, as a project. */
  async export({ what, name, pose = {}, folder = false, zip = false, frames }: Exporting, dir: string, by: By): Promise<Done> {
    await this.her.free(by)
    const { hands, out } = this.her.out()
    if (what === 'project') {
      try {
        const { path, left } = await uncut(() => hands.project(dir, { onShare: (share) => { this.recorded = share }, signal: by.signal ?? new AbortController().signal }))
        return { data: { path, versions: out.figure.versions.length - left, ...(left > 0 ? { versions_left_out: left } : {}), with_unsaved: out.unsaved, how: 'manage_figure, bring_in opens it in another studio, where she can be changed on. For a player or an engine write package or engine.' } }
      } finally {
        this.recorded = null
      }
    }
    const wanted: Wanted = what === 'package' ? { what, folder } : what === 'picture' ? { what, held: heldOf(pose, gesturesOf(out.playback), out.onScreen.held, looksOf(out.playback), controlsOf(out.playback)) } : {
      what: 'engine', zip,
      frames: !frames || frames.none ? null : { groups: frames.groups ?? ALL_FRAMES.groups, width: String(frames.width ?? ALL_FRAMES.width) as FrameChoice['width'], fps: String(frames.fps ?? ALL_FRAMES.fps) as FrameChoice['fps'] },
    }
    const { version, unsaved } = out
    const atlasUrl = await this.host.atlasUrl(version)
    try {
      const manifest = await this.host.manifest(version)
      const { writeOut } = await import('../exporting.ts')
      const size = wanted.what === 'engine' && wanted.frames ? sizeOfFrames(FIGURE_FRAME_CLIPS, wanted.frames, canvasOf(manifest.anime25dPlayback as Playback)) : null
      const onDoing = (doing: Doing) => { this.recorded = size && typeof doing === 'object' ? doing.recorded / size.frames : null }
      const path = await uncut(() => writeOut(this.host, { id: version, manifest, playback: manifest.anime25dPlayback as Playback, atlasUrl }, name?.trim() || out.name, dir, wanted, { gone: () => by.signal?.aborted ?? false, onDoing }).catch(error => { throw by.signal?.aborted ? new Error('stopped') : error }))
      return { data: { path, version, ...(size ? { frames: size.frames, frames_mb_about: size.megabytes } : {}), ...madeTold(out.playback), ...(unsaved ? { how: 'This is the version that was saved last: what is unsaved is not in it. save_figure first to have it.' } : {}) } }
    } finally {
      this.recorded = null
      URL.revokeObjectURL(atlasUrl)
    }
  }
}
