// The workspace a LivLiv character is adjusted in as it is, without making a figure of it: how it moves, what it wears at
// first, how what hangs on it swings, and its layers. The one it is made from stays; what is changed is saved beside it.

import type { ReactNode } from 'react'
import type { Message } from '../../saying'
import type { StudioHost } from '../../host'
import type { Character } from '../about'
import type { Edited } from './changes'
import type { Opened } from './write'
import { open } from '@tauri-apps/plugin-dialog'
import { useCallback, useEffect, useRef, useState } from 'react'
import { said as wrongSaid } from '../../animate/copy'
import { characterIn } from '../../characters'
import { Button, IconButton } from '../../controls'
import { copy } from '../../copy'
import { Icon } from '../../Icon'
import { Messages } from '../../Messages'
import { useShortcuts } from '../../useShortcuts'
import { readCharacter } from '../about'
import { isMarket, rightsOf } from '../rights'
import { inTurn } from '../take'
import { AdjustPanel } from './AdjustPanel'
import { AdjustView } from './AdjustView'
import { countOf, redone, settled, UNCHANGED, UNTOUCHED, undone } from './changes'
import { said } from './copy'
import { draftOf, hasDraftOf, keepDraft } from './drafts'
import { openToAdjust, written } from './write'
import './adjust.css'

/** A character that is open, and what is changed of it. Each stays as it is while another is looked at. */
interface Work { opened: Opened, edited: Edited }

export function AdjustWorkspace({ host, shown, covered, switcher, agents, onSettings }: {
  host: StudioHost
  /** It is the workspace in front. */
  shown: boolean
  /** Something of the window's lies over it. */
  covered: boolean
  switcher: ReactNode
  agents: ReactNode
  onSettings: () => void
}) {
  const [characters, setCharacters] = useState<readonly Character[]>([])
  const [works, setWorks] = useState<ReadonlyMap<string, Work>>(new Map())
  const [chosen, setChosen] = useState<string | null>(null)
  const [layer, setLayer] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState<readonly Message[]>([])
  const work = chosen === null ? undefined : works.get(chosen)
  const count = work ? countOf(work.edited.now) : 0
  const free = !busy

  const wrong = useCallback((error: unknown) => {
    console.error(error)
    setMessages([{ text: wrongSaid(error) ?? copy.livliv.errors[String(error instanceof Error ? error.message : error)] ?? copy.failed(String(error instanceof Error ? error.message : error)), bad: true }])
  }, [])
  /** One thing at a time; what goes wrong is said. */
  const during = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await work()
    } catch (error) {
      wrong(error)
    } finally {
      setBusy(false)
    }
  }

  const listed = useCallback(async () => {
    const found = (await host.characters()).flatMap(each => readCharacter(each) ?? []).filter(({ kind }) => kind === undefined)
    setCharacters(found)
    // One opened from its file may have been fetched from the Market since: what may be done with it goes by that. Never the
    // other way: one that is not on this computer any more stays what it was.
    setWorks(works => new Map([...works].map(([hash, work]) => {
      const { from } = found.find(each => each.hash === hash) ?? {}
      return [hash, isMarket(work.opened.file.about, from) && !work.opened.rights.keep ? { ...work, opened: { ...work.opened, from, rights: rightsOf(work.opened.file.about, from) } } : work]
    })))
    return found
  }, [host])
  /** There is nothing to do before one is open: the first is opened, once. */
  const begun = useRef(false)
  const begin = useRef<(first: Character) => void>(undefined)
  useEffect(() => {
    if (!shown) return
    listed().then(([first]) => {
      if (begun.current || !first) return
      begun.current = true
      begin.current!(first)
    }).catch(wrong)
  }, [shown, listed, wrong])

  const show = async ({ hash, from }: Pick<Character, 'hash' | 'from'>) => {
    if (!works.has(hash)) {
      const opened = await openToAdjust(new Uint8Array(await host.characterBytes(hash)), from)
      setWorks(works => new Map([...works, [hash, { opened, edited: draftOf(hash, opened.file.model) }]]))
    }
    setChosen(hash)
    setLayer(null)
    setMessages([])
  }
  begin.current = first => void during(() => show(first))
  /** Keeps the file with this content, once it is seen what it is; gives the character that is kept. */
  const kept = (hash: string, name: string) => inTurn(async () => {
    const had = (await listed()).find(each => each.hash === hash)
    if (had) return had
    try {
      await host.keepCharacter(await characterIn(await host.characterBytes(hash), { hash }, name))
    } catch (error) {
      await host.removeCharacter(hash).catch(() => {})
      throw error
    }
    return (await listed()).find(each => each.hash === hash)!
  })

  const bring = () => during(async () => {
    const path = await open({ title: copy.livliv.file, filters: [{ name: copy.livliv.file, extensions: ['livliv'] }] })
    if (typeof path === 'string') await show(await kept(await host.importCharacter(path), path))
  })
  const edit = useCallback((next: (edited: Edited) => Edited) => {
    setWorks(works => {
      const work = chosen === null ? undefined : works.get(chosen)
      return work ? new Map([...works, [chosen!, { ...work, edited: next(work.edited) }]]) : works
    })
  }, [chosen])
  useEffect(() => { if (chosen !== null && work) keepDraft(chosen, work.edited.now) }, [chosen, work])

  /** Refuses what may not be done with the one that is open: it may have been fetched from the Market while this was. */
  const allow = async (what: 'keep' | 'export') => {
    const { opened: { file: { about }, rights } } = work!
    const from = (await listed()).find(({ hash }) => hash === chosen)?.from
    const refused = rights[what] ?? rightsOf(about, from)[what]
    if (refused) throw new Error(refused)
  }

  const save = () => during(async () => {
    const { opened, edited } = work!
    const bytes = await written(opened, edited.now, await host.version())
    await allow('keep')
    // One of its own from here on: what LivLiv has under the other's name is not this.
    const made = await kept(await host.importCharacterBytes(bytes), `${opened.file.about.name}.livliv`)
    keepDraft(chosen!, UNCHANGED)
    setWorks(works => new Map([...works].filter(([hash]) => hash !== chosen)))
    await show(made)
    setMessages([{ text: said.saved, good: true }])
  })
  const write = () => during(async () => {
    const { opened, edited } = work!
    const dir = await open({ directory: true, title: copy.exportHint })
    if (typeof dir !== 'string') return
    const bytes = count > 0 ? await written(opened, edited.now, await host.version()) : opened.bytes
    await allow('export')
    const path = await host.exportLivLiv(dir, opened.file.about.name, bytes)
    setMessages([{ text: copy.exported(path), good: true, stays: true }])
  })
  /** The picture at `path`, whole: a layer is as large as its picture, with what is clear about it. */
  const pictureAt = async (path: string) => {
    const { png, part, size } = await host.readPicture(path)
    const canvas = new OffscreenCanvas(size.width, size.height)
    canvas.getContext('2d')!.drawImage(await createImageBitmap(new Blob([png])), part.left, part.top)
    return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
  }

  const can = {
    save: free && count > 0 && !work!.opened.rights.keep,
    write: free && work !== undefined && !work.opened.rights.export,
    undo: free && work !== undefined && work.edited.past.length > 0,
    redo: free && work !== undefined && work.edited.future.length > 0,
  }
  useShortcuts(command => {
    if (command === 'undo' && can.undo) edit(undone)
    else if (command === 'redo' && can.redo) edit(redone)
    else if (command === 'save' && can.save) void save()
    else if (command === 'export' && can.write) void write()
    else return false
    return true
  }, shown && !covered)

  const refused = work?.opened.rights.export
  // Two that are held one after the other are two steps.
  const latest = useRef(edit)
  latest.current = edit
  useEffect(() => () => latest.current(settled), [chosen])
  return (
    <div className="studio adjust" inert={!shown || undefined}>
      <header className="top">
        <div>
          {switcher}
          {work && <h1>{work.opened.file.about.name}</h1>}
          {count > 0 && <span className="unsaved">{said.unsaved(count)}</span>}
        </div>
        <div>
          {work && (
            <>
              <IconButton icon="undo" name={copy.undo} command="undo" disabled={!can.undo} onClick={() => edit(undone)} />
              <IconButton icon="redo" name={copy.redo} command="redo" disabled={!can.redo} onClick={() => edit(redone)} />
              {count > 0 && <Button quiet disabled={!free} onClick={() => edit(({ now, past }) => ({ ...UNTOUCHED, past: [...past, now] }))}>{copy.discard}</Button>}
              <Button disabled={!can.write} tip={refused ? copy.livliv.errors[refused] : undefined} command="export" onClick={() => void write()}>{said.write}</Button>
              <Button main busy={busy} disabled={!can.save} command="save" onClick={() => void save()}>{said.save}</Button>
            </>
          )}
          {agents}
          <IconButton icon="settings" name={copy.settings} command="settings" onClick={onSettings} />
        </div>
      </header>
      <aside className="library" aria-label={said.characters}>
        <header>
          <h2>{said.characters}</h2>
          <Button disabled={!free} onClick={() => void bring()}>{said.import}</Button>
        </header>
        <div className="lists">
                <ul>
                  {characters.map(({ hash, about, portrait, from }) => (
                    <li key={hash}>
                      <button type="button" className="row" aria-pressed={hash === chosen} disabled={!free} onClick={() => void during(() => show({ hash, from }))}>
                        <span className="portrait" style={portrait ? { backgroundImage: `url(${portrait})` } : undefined} aria-hidden>{!portrait && <Icon name="body" />}</span>
                        <span className="name">{about.name}<small>{(works.has(hash) ? countOf(works.get(hash)!.edited.now) > 0 : hasDraftOf(hash)) ? copy.hasDraft : about.author?.name}</small></span>
                      </button>
                    </li>
                  ))}
                </ul>
        </div>
      </aside>
      <main className={work ? 'stage' : 'stage empty'}>
        {work && <AdjustView opened={work.opened} changes={work.edited.now} moving={shown && !covered} onLayer={setLayer} onWrong={wrong} />}
        <Messages messages={messages} shown={shown} onGone={gone => setMessages(messages => messages.filter(message => message !== gone))} />
      </main>
      {work && <AdjustPanel key={chosen} opened={work.opened} edited={work.edited} busy={busy} layer={layer} onLayer={setLayer} onEdit={edit} onPicture={pictureAt} onWrong={wrong} />}
    </div>
  )
}
