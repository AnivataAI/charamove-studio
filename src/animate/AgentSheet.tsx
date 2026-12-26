// How an AI of the user's is let in to help, who is there, and cutting it off.

import type { StudioHost } from '../host'
import type { AgentDesk } from './agentDesk'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Button, Field } from '../controls'
import { Sheet } from '../Sheet'
import { nameOfClient } from './agentDesk'
import { askedOfAgent, setupsFor } from './agentSetups'
import { words } from './copy'
import './agents.css'

const named = (clients: readonly string[]) => [...new Set(clients.map(nameOfClient))].join('、')

/** Who is connected, in the window's top bar; without `always`, only when someone is. */
export function AgentMark({ desk, always, onOpen }: { desk: AgentDesk, always: boolean, onOpen: () => void }) {
  const { clients, working } = useSyncExternalStore(desk.subscribe, desk.snapshot)
  if (clients.length === 0) return always ? <Button quiet onClick={onOpen}>{words.agents}</Button> : null
  const who = named(clients)
  return (
    <Button quiet name={words.agentsThere(who)} tip={working ? words.agentsWorking(who) : words.agentsThere(who)} onClick={onOpen}>
      <span className={`agent-there${working ? ' working' : ''}${always ? '' : ' beside'}`}><span>{who}</span></span>
    </Button>
  )
}

export function AgentSheet({ host, desk, onClose }: { host: StudioHost, desk: AgentDesk, onClose: () => void }) {
  const { clients, cut } = useSyncExternalStore(desk.subscribe, desk.snapshot)
  const [program, setProgram] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const fail = (error: unknown) => {
    console.error(error)
    setFailed(error instanceof Error ? error.message : String(error))
  }
  useEffect(() => { host.agentProgram().then(setProgram, fail) }, [host])
  const copy = async (name: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(name)
    } catch (error) {
      fail(error)
    }
  }
  return (
    <Sheet title={words.agents} onClose={onClose}>
      <p>{words.agentsHow}</p>
      <div><Button main disabled={program === null} onClick={() => { if (program !== null) void copy('', askedOfAgent(program, words)) }}>{copied === '' ? words.copied : words.agentsAsk}</Button></div>
      {(clients.length > 0 || cut) && (
        <div className="agent-now">
          <span className={cut ? 'agent-there cut' : 'agent-there'}>{cut ? words.agentsCut : words.agentsThere(named(clients))}</span>
          <Button onClick={() => { desk.cut(!cut).catch(fail) }}>{cut ? words.agentsLetIn : words.agentsCutOff}</Button>
        </div>
      )}
      <Field name={words.agentsManual}>
        <ul className="agent-setups">
          {program !== null && setupsFor(program).map(({ name, where, text }) => (
            <li key={name}>
              <b>{name}</b>
              <span className="hint">{words.agentsWhere[where]}</span>
              <Button name={words.copyFor(name)} onClick={() => void copy(name, text)}>{copied === name ? words.copied : words.copy}</Button>
            </li>
          ))}
        </ul>
      </Field>
      <p className="hint">{words.agentsNot}</p>
      {failed !== null && <p className="error" role="alert">{failed}</p>}
    </Sheet>
  )
}
