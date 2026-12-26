// What an AI does with figures beside changing one (agentFigure.ts): names them, puts them aside, goes back to a
// version, compares two, sees how full a package is and writes it out. What cannot be taken back, is seen by
// others or costs something it only asks for: the studio's own sheet asks the user, and they press.

import type { Draft, Playback } from '../edits.ts'
import type { Wanted } from '../exporting.ts'
import type { Asked, Managed } from '../figureDesk.ts'
import type { FrameChoice } from '../frames.ts'
import type { Figure, StudioHost } from '../host.ts'
import type { AgentFigure, Asked as Pose, Done } from './agentFigure.ts'
import type { By } from './filmStore.ts'
import { differencesBetween, pieceOf } from '../differences.ts'
import { draftFrom, named } from '../edits.ts'
import { ALL_FRAMES } from '../frames.ts'
import { healthOf } from '../health.ts'
import { gesturesOf } from '../looking.ts'
import { piecesOf, readVersion } from '../versionRead.ts'
import { heldOf } from './agentFigure.ts'
import { NotDone, refuseElsewhere } from './notDone.ts'

export interface Managing { figure?: string, action: 'rename' | 'put_aside' | 'put_back' | 'use_version' | 'discard' | 'bring_in' | 'read_site', name?: string, version?: string, path?: string, base_rev?: string, label?: string }
export interface Asking { for: 'remove' | 'save_to_site' | 'use_version' | 'redraw', figure?: string, version?: string, piece?: string, layer?: string, words?: string, base_rev?: string }
export interface Exporting { what?: 'layers' | 'package' | 'engine' | 'picture', name?: string, pose?: Pose, zip?: boolean, frames?: { groups?: FrameChoice['groups'], width?: number, fps?: number, none?: boolean } }

/** The most of what is otherwise that is told at once. */
const MOST = 200

const HEALTH: Record<string, string> = {
  whole: 'She is not split piece by piece: whole kinds of clothes are changed at once.',
  holdsSkin: 'Skin is drawn in one with these: they cannot be taken off, only seen.',
  hidden: 'What lies under these is not drawn: taking off what covers them may show a hole.',
  noTurn: 'No turned pictures of her head were made: it turns less well.',
  noAnchors: 'Her points were not found: some movements are left out.',
}

export class AgentLibrary {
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
      if (path === undefined) throw new NotDone('bad_value', 'path is needed: the folder of a figure’s package.')
      refuseElsewhere(path)
      await this.her.free(by, true)
      const figure = await does({ do: 'import', path }).catch(error => { throw new NotDone('bad_value', `It could not be brought in (${String(error instanceof Error ? error.message : error).slice(0, 160)}). path must be the whole path of a folder that is a figure’s package.`) })
      return { data: { key: figure!.key, source_name: figure!.name, versions: figure!.versions.length, how: 'Open her with open_figure to change her, or put her in a film with open_project.' } }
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
      if (this.her.opened!.unsaved) throw new NotDone('cannot_do', 'Something of her is unsaved. Save it or discard it first.')
      await does({ do: 'use', version })
      return { data: { ...this.her.shortly(), version, how: 'All other versions are kept.' } }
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
    const answered = await hands.ask(by, asked)
    if (typeof answered === 'object') throw new NotDone('cannot_do', `The user was not asked: the layer holds part of ${answered.held.join(', ')}. Take that off, or split it off, first.`)
    const now = this.her.shortly()
    if (answered === 'failed') throw new NotDone('failed', 'The user agreed, but it did not go through to the end; the studio has told them why. Ask them what it says, and look at what there is now before you ask again: some of it may have been done.')
    return { data: { answered, ...(now ? { figure_open: now } : {}), how: answered === 'yes' ? what === 'redraw' ? 'The layer is drawn anew in her draft, with the words the user sent, which may be others than yours. Look at her.' : 'It is done.' : 'The user did not want it. Nothing was done. Do not ask again unless they say so.' } }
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
    return figure.versions.map((version, index) => ({ version, ...(times[index] ? { at: times[index] } : {}), ...(index === shown ? { shown: true } : {}) }))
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
    const called = new Map(named(rows, now.changes).map(({ target, label }) => [target, label]))
    const all = differencesBetween(was, now, rows)
    const plain = (steps: readonly object[]) => steps.map(step => Object.fromEntries(Object.entries(step).filter(([name]) => name !== 'op' && name !== 'target')))
    return {
      differences: all.slice(0, MOST).map(difference => {
        const piece = pieceOf(difference, rows)
        const label = called.get(piece)
        return { what: difference.aspect, of: difference.target, ...(piece === difference.target ? {} : { piece }), ...(label === undefined ? {} : { source_name: label }), first: plain(difference.a), second: plain(difference.b) }
      }),
      ...(all.length > MOST ? { more: all.length - MOST } : {}),
      how: all.length === 0 ? 'They are alike.' : 'An empty first or second: there it is as the package has it. Hue is in degrees; lengths are pixels on her canvas.',
    }
  }

  private async health(figure: Figure) {
    const id = figure.key === this.her.opened?.key ? this.her.opened.version : figure.versions[figure.shown ?? figure.versions.length - 1]
    if (figure.site) await this.host.fetchVersion(figure.key, id)
    const [manifest, url] = await Promise.all([this.host.manifest(id), this.host.atlasUrl(id)])
    const size = await fetch(url).then(got => got.blob()).then(createImageBitmap).finally(() => URL.revokeObjectURL(url))
    const { counts, notes, largest } = healthOf(manifest.anime25dPlayback as Playback, size)
    size.close()
    return {
      counts: counts.map(({ of, value, limit, close }) => ({ of: of === 'atlas' ? 'atlas, longer side' : of, value, limit, ...(close ? { close: true } : {}) })),
      notes: notes.map(note => ({ ...('rows' in note ? { pieces: note.rows.map(({ target }) => target) } : {}), how: HEALTH[note.kind] })),
      largest: largest.map(({ row, share }) => ({ piece: row.target, percent_of_atlas: Math.round(share * 1000) / 10 })),
      of: 'the version she is shown as; what is unsaved is not in it',
    }
  }

  /** Writes the version that is saved out: a package, a game engine's bundle, or a picture. */
  async export({ what, name, pose = {}, zip = true, frames = {} }: Exporting, dir: string, by: By): Promise<Done> {
    await this.her.free(by)
    const { out } = this.her.out()
    const wanted: Wanted = what === 'package' ? { what } : what === 'picture' ? { what, held: heldOf(pose, gesturesOf(out.playback)) } : {
      what: 'engine', zip,
      frames: frames.none ? null : { groups: frames.groups ?? ALL_FRAMES.groups, width: String(frames.width ?? ALL_FRAMES.width) as FrameChoice['width'], fps: String(frames.fps ?? ALL_FRAMES.fps) as FrameChoice['fps'] },
    }
    const { version, unsaved } = out
    const atlasUrl = await this.host.atlasUrl(version)
    try {
      const manifest = await this.host.manifest(version)
      const { writeOut } = await import('../exporting.ts')
      const path = await writeOut(this.host, { id: version, manifest, playback: manifest.anime25dPlayback as Playback, atlasUrl }, name?.trim() || out.name, dir, wanted, { gone: () => by.signal?.aborted ?? false }).catch(error => { throw by.signal?.aborted ? new Error('stopped') : error })
      return { data: { path, version, ...(unsaved ? { how: 'This is the version that was saved last: what is unsaved is not in it. save_figure first to have it.' } : {}) } }
    } finally {
      URL.revokeObjectURL(atlasUrl)
    }
  }
}
