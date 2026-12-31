// The window: the figure's workspace and the animation's, one shown at a time. Both stay as they
// are while the other is: the one behind keeps its size and its picture, so that coming back to it is at once.

import type { StudioHost } from './host'
import type { Given } from './project'
import type { Known } from './animate/MediaPanel'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { AgentDesk } from './animate/agentDesk'
import { AgentMark, AgentSheet } from './animate/AgentSheet'
import { words } from './animate/copy'
import { App } from './App'
import { Badge } from './Brand'
import { Segments } from './controls'
import { Account } from './account'
import { language, languageChosen, onLanguage } from './copy'
import { FigureDesk } from './figureDesk'
import { LivLivAccount } from './livlivAccount'
import { LivLivAccountSheet } from './LivLivAccountSheet'
import { bindLivLivShelf, livlivOpen, LivLivShelf, useLivLivShelf } from './livlivShelf'
import { useSignIn } from './signIn'
import { MenuHost } from './Menu'
import { useFronts } from './motion'
import { UpdateMark, UpdateSheet } from './UpdateField'
import { Updates, useLookingForUpdates } from './updates'
import { WindowBar } from './WindowBar'

type Animation = typeof import('./animate/AnimationWorkspace').AnimationWorkspace
type Adjust = typeof import('./livliv/adjust/AdjustWorkspace').AdjustWorkspace

export function Shell({ host }: { host: StudioHost }) {
  // Everything on the window is said anew in another language; nothing of it is begun again.
  useSyncExternalStore(onLanguage, () => `${languageChosen} ${language}`)
  const [settings, setSettings] = useState(false)
  const [workspace, setWorkspace] = useState<'figure' | 'livliv' | 'animation'>('figure')
  /** Taken up once it is first asked for, and there from then on. */
  const [begun, setBegun] = useState(false)
  const [begunLivLiv, setBegunLivLiv] = useState(false)
  /** There is a character of LivLiv's here: what it is adjusted in is shown from then on. */
  const [theirs, setTheirs] = useState(false)
  useEffect(() => { host.characters().then(all => setTheirs(all.some(each => (each as { kind?: string }).kind === undefined)), console.error) }, [host])
  /** Fetched once the window is there. */
  const [AnimationWorkspace, setAnimation] = useState<Animation | null>(null)
  const [AdjustWorkspace, setAdjust] = useState<Adjust | null>(null)
  useEffect(() => { import('./animate/AnimationWorkspace').then(it => setAnimation(() => it.AnimationWorkspace), console.error) }, [])
  useEffect(() => { import('./livliv/adjust/AdjustWorkspace').then(it => setAdjust(() => it.AdjustWorkspace), console.error) }, [])
  /** The animation's has something to show. The figure's stays in front until it does. */
  const [ready, setReady] = useState(false)
  const animating = workspace === 'animation' && ready
  const adjustingLivLiv = workspace === 'livliv' && AdjustWorkspace !== null
  useFronts(animating ? 'animation' : adjustingLivLiv ? 'livliv' : 'figure')
  const [known, setKnown] = useState<Known>({ figures: [] })
  /** A project opened in the workspace of the other kind. */
  const [given, setGiven] = useState<(Given & { to: 'figure' | 'animation' }) | null>(null)
  const [helping, setHelping] = useState(false)
  const [desk] = useState(() => new AgentDesk(host))
  const [figureDesk] = useState(() => new FigureDesk())
  const [updates] = useState(() => new Updates(host))
  const [account] = useState(() => new Account(host))
  const [livlivAccount] = useState(() => new LivLivAccount(host))
  const [livlivShelf] = useState(() => new LivLivShelf(host, () => livlivAccount.markEnded()))
  useEffect(() => bindLivLivShelf(livlivAccount, livlivShelf), [livlivAccount, livlivShelf])
  const livlivTakesUs = livlivOpen(useSignIn(livlivAccount).known, useLivLivShelf(livlivShelf))
  useEffect(() => { if (settings) void livlivShelf.open('sample') }, [settings, livlivShelf])
  const [enteringLivLiv, setEnteringLivLiv] = useState(false)
  const connectLivLiv = () => {
    void livlivAccount.signIn()
    setEnteringLivLiv(true)
  }
  useEffect(() => account.watch(), [account])
  useLookingForUpdates(updates)
  const [updating, setUpdating] = useState(false)
  // An AI's first call takes the animation up, not to the front: it may only ask what there is.
  useEffect(() => desk.start(() => setBegun(true)), [desk])
  const show = (next: 'figure' | 'livliv' | 'animation') => {
    setBegun(begun => begun || next === 'animation')
    setBegunLivLiv(begun => begun || next === 'livliv')
    setWorkspace(next)
  }
  const give = (to: 'figure' | 'animation') => (path: string) => {
    setGiven({ path, to })
    show(to)
  }
  // Asked for by an AI: not from under something the user has open, which would go on holding the window unseen.
  const ask = (next: 'figure' | 'animation') => {
    if (document.querySelector('dialog[open]')) return false
    show(next)
    return true
  }
  figureDesk.onShow = () => ask('figure')
  figureDesk.about = () => ({ front: animating ? 'film' : 'figure', language })
  // Nor once it is ready, when something was opened while it was waited for.
  const begin = () => {
    if (document.querySelector('dialog[open]')) setWorkspace('figure')
    setReady(true)
  }
  const segments = (
    <div className="workspaces">
      <Badge />
      <Segments
        name={words.workspace}
        value={workspace}
        choices={[
          { value: 'figure', name: words.figure },
          ...(theirs || workspace === 'livliv' ? [{ value: 'livliv' as const, name: words.livlivAdjust }] : []),
          { value: 'animation', name: words.animation },
        ]}
        onPick={show}
      />
    </div>
  )
  const alone = useSyncExternalStore(desk.subscribe, () => desk.snapshot().clients.length === 0)
  const connect = alone ? () => setHelping(true) : null
  const mark = (always: boolean) => (
    <>
      <UpdateMark updates={updates} onOpen={() => setUpdating(true)} />
      <AgentMark desk={desk} always={always} onOpen={() => setHelping(true)} />
    </>
  )
  return (
    <>
      <App host={host} desk={figureDesk} updates={updates} account={account} livlivAccount={livlivTakesUs ? livlivAccount : null} onConnectLivLiv={connectLivLiv} shown={!animating && !adjustingLivLiv} covered={helping || updating || enteringLivLiv} settings={settings} switcher={segments} agents={mark(false)} onConnect={connect} onSettings={setSettings} onFigures={() => show('figure')} onKnown={setKnown} handed={given?.to === 'figure' ? given : null} onFilmProject={give('animation')} />
      {begunLivLiv && AdjustWorkspace && (
        <AdjustWorkspace host={host} shown={adjustingLivLiv} covered={helping || updating || settings || enteringLivLiv} switcher={segments} agents={mark(false)} onSettings={() => setSettings(true)} />
      )}
      {begun && AnimationWorkspace && (
        <AnimationWorkspace host={host} desk={desk} figureDesk={figureDesk} livlivAccount={livlivAccount} livlivShelf={livlivShelf} onConnectLivLiv={connectLivLiv} onLivLiv={setTheirs} known={known} shown={animating} covered={helping || updating || settings || enteringLivLiv} switcher={segments} agents={mark(true)} onConnect={connect} onFigures={() => show('figure')} handed={given?.to === 'animation' ? given : null} onFigureProject={give('figure')} onSettings={() => setSettings(true)} onReady={begin} onShow={() => ask('animation')} />
      )}
      <WindowBar />
      <MenuHost />
      {updating && <UpdateSheet updates={updates} onClose={() => setUpdating(false)} />}
      {helping && <AgentSheet host={host} desk={desk} onClose={() => setHelping(false)} />}
      {enteringLivLiv && <LivLivAccountSheet account={livlivAccount} onClose={() => setEnteringLivLiv(false)} />}
    </>
  )
}
