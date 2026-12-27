// Where AIs' calls come in from the shell, and who is there: kept until the film's workspace, which
// does them (agent.ts), has been taken up.

import type { AgentAnswer, AgentCall, AgentsPresent, StudioHost } from '../host.ts'
import { uncut } from '../updates.ts'

/** An AI's program by the name it goes by, where it gives another. */
export function nameOfClient(client: string): string {
  const known: [RegExp, string][] = [[/^claude[-_ ]?code/i, 'Claude Code'], [/^claude/i, 'Claude'], [/^codex/i, 'Codex'], [/^cursor/i, 'Cursor'], [/^(vscode|visual studio code)/i, 'VS Code']]
  return known.find(([pattern]) => pattern.test(client))?.[1] ?? (client.trim().slice(0, 40) || 'AI')
}

export class AgentDesk {
  /** What the page shows of it, a new one at every change. */
  state: AgentsPresent & { working: boolean } = { clients: [], cut: false, working: false }
  private readonly told = new Set<() => void>()
  private readonly waiting: AgentCall[] = []
  private serving: ((call: AgentCall) => Promise<AgentAnswer>) | null = null
  private stop: (() => void) | null = null
  /** Cut off: at once, before the shell has said so. */
  private off = false
  private onFirst: (() => void) | null = null
  private started = false
  private going = 0

  constructor(private readonly host: StudioHost) {}

  /** Listens from now on; `onFirst` is told when there is something to do and nothing to do it. */
  start(onFirst: () => void): void {
    this.onFirst = onFirst
    if (this.started) return
    this.started = true
    this.host.agents({ onCall: call => this.take(call), onPresent: present => this.put(present) }).then(present => this.put(present), error => console.error(error))
  }

  readonly subscribe = (tell: () => void) => {
    this.told.add(tell)
    return () => { this.told.delete(tell) }
  }

  readonly snapshot = () => this.state

  private put(change: Partial<AgentDesk['state']>) {
    this.state = { ...this.state, ...change }
    for (const tell of this.told) tell()
  }

  private take(call: AgentCall) {
    // On its way while they were cut off: the shell has answered it.
    if (this.off) return
    if (this.serving) return void this.do(call, this.serving)
    this.waiting.push(call)
    this.onFirst?.()
  }

  private async do(call: AgentCall, serving: (call: AgentCall) => Promise<AgentAnswer>) {
    this.going += 1
    this.put({ working: true })
    // What waits for the user's own word may wait for long.
    const answer = await (call.tool === 'ask_user' ? serving(call) : uncut(() => serving(call))).catch((error): AgentAnswer => ({ ok: false, code: 'failed', how: `It could not be done (${String(error).slice(0, 200)}).` }))
    this.going -= 1
    this.put({ working: this.going > 0 })
    await this.host.answerAgent(call.call, answer).catch(error => console.error(error))
  }

  /** Does the calls with `serving` from now on, until the function it gives is called; `stop` ends all that goes on. */
  serve(serving: (call: AgentCall) => Promise<AgentAnswer>, stop: () => void): () => void {
    this.serving = serving
    this.stop = stop
    for (const call of this.waiting.splice(0)) void this.do(call, serving)
    return () => { if (this.serving === serving) this.serving = null }
  }

  /** Cuts AIs off, what they have asked for and is not done yet too; or lets them in again. */
  async cut(cut: boolean): Promise<void> {
    if (cut) {
      this.off = true
      this.waiting.length = 0
      this.stop?.()
    }
    try {
      this.put(await this.host.cutAgents(cut))
    } finally {
      this.off = this.state.cut
    }
  }
}
