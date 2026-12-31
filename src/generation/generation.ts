import type { CharacterJob, CharacterRequest, CharacterResult, JobAccess, JobProblem } from './types'

export type Call = (request: CharacterRequest, workspace?: string) => Promise<CharacterResult>
export type Workspace = Extract<CharacterResult, { kind: 'workspaces' }>['workspaces'][number]
type Character = Extract<CharacterResult, { kind: 'library' }>['characters'][number]
export interface Choice { make: 'bust' | 'figure', version: string }
type Problem = JobProblem | 'image' | 'unsuitable' | 'uncertain'

interface Snapshot {
  tab: 'create' | 'tasks' | 'library'
  spaces: Workspace[]
  space?: Workspace
  library: Character[]
  more?: string | null
  choices: Choice[]
  loaded: boolean
  busy?: 'loading' | 'uploading' | 'checking' | 'sending' | 'cancelling' | 'importing'
  busyId?: string
  problem?: Problem
  preview?: string
  confirmed: boolean
  jobs: CharacterJob[]
  next?: string | null
  confirmCancel?: string
  imported?: string
}

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')

export const active = (job: CharacterJob) => ['queued', 'running'].includes(job.status)
export const cancellable = (job: CharacterJob) => job.source === 'app' && active(job) && !job.cancel_requested
export const canGenerate = (access: JobAccess) => access === 'generate' || access === 'both' || access === 'sync'
export const hasHistory = (access: JobAccess) => access === 'history' || access === 'both' || access === 'sync'

export function progress(job: CharacterJob): string {
  const { total, done } = job.progress ?? {}
  return total && done != null && done <= total ? ` · ${done}/${total}` : ''
}

export function when(job: Pick<CharacterJob, 'created_at'>, locale?: string): string {
  return new Date(job.created_at).toLocaleString(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function problemOf(action: CharacterRequest['action'], error: unknown): JobProblem {
  const why = error instanceof Error ? error.message : String(error)
  if (why === 'account-ended') return 'expired'
  if (why === 'account-refused 403') return 'forbidden'
  if (why === 'account-busy') return 'busy'
  if (why === 'account-transfer-gone') return 'not_found'
  if (why === 'account-transfer-large') return 'limit'
  if (why === 'account-transfer-interrupted' || why === 'account-unreachable' || why === 'account-down') return 'offline'
  return action === 'import' ? 'package' : 'offline'
}

class Failure {
  readonly problem: Problem
  constructor(problem: Problem) {
    this.problem = problem
  }
}

// A draft belongs to this window and this grant. No image, authorization or payment state in local storage.
export class Generation {
  private state: Snapshot = { tab: 'create', confirmed: false, choices: [], jobs: [], loaded: false, spaces: [], library: [] }
  private file?: File
  private attempt?: { spec: string, key: string }
  private timer?: ReturnType<typeof setTimeout>
  private epoch = 0
  private revision = 0
  private readonly listeners = new Set<() => void>()

  readonly snapshot = () => this.state
  readonly subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  readonly access: JobAccess
  private readonly call: Call

  constructor(access: JobAccess, call: Call) {
    this.access = access
    this.call = call
  }

  private put(patch: Partial<Snapshot>): void {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach(fn => fn())
  }

  start(tab: Snapshot['tab'] = this.access === 'sync' ? 'library' : 'create'): void {
    this.put({ busy: undefined, busyId: undefined })
    if (this.access !== 'sync') return this.open(tab)
    const epoch = ++this.epoch
    this.put({ tab, space: undefined, spaces: [], library: [], jobs: [], choices: [], loaded: false, more: null, next: null })
    void this.run('loading', async turn => {
      const result = await this.ask({ action: 'workspaces' }, turn)
      if (result.kind !== 'workspaces' || !Array.isArray(result.workspaces)) throw new Failure('invalid')
      const spaces = result.workspaces
      if (!spaces.length) throw new Failure('forbidden')
      this.put({ spaces, space: spaces.find(s => s.personal) ?? spaces[0] })
    }).then(() => {
      if (this.epoch === epoch && this.state.space) this.open(tab)
    })
  }

  select(id: string): void {
    const space = this.state.spaces.find(s => s.id === id)
    if (!space || this.state.space?.id === id || this.state.busy) return
    this.stop()
    this.put({
      space,
      choices: [],
      loaded: false,
      preview: undefined,
      confirmed: false,
      jobs: [],
      next: null,
      confirmCancel: undefined,
      imported: undefined,
      library: [],
      more: null,
    })
    this.open(this.state.tab)
  }

  stop(): void {
    ++this.epoch
    clearTimeout(this.timer)
    this.drop()
  }

  private drop(): void {
    if (this.state.preview) URL.revokeObjectURL(this.state.preview)
    this.file = undefined
    this.attempt = undefined
  }

  private async ask(request: CharacterRequest, epoch: number): Promise<CharacterResult> {
    if (epoch !== this.epoch) throw new Failure('expired')
    const workspace = request.action === 'workspaces' ? undefined : this.state.space?.id
    if (this.access === 'sync' && request.action !== 'workspaces' && !workspace) throw new Failure('forbidden')
    const value = await this.call(request, workspace)
    if (epoch !== this.epoch) throw new Failure('expired')
    if (value.kind === 'problem') throw new Failure(value.code)
    return value
  }

  private async run(busy: Snapshot['busy'], work: (epoch: number) => Promise<void>, busyId?: string): Promise<void> {
    if (this.state.busy) return
    clearTimeout(this.timer)
    const epoch = this.epoch
    ++this.revision
    this.put({ busy, busyId, problem: undefined, confirmCancel: undefined })
    try {
      await work(epoch)
    } catch (error) {
      if (epoch !== this.epoch) return
      const why = error instanceof Failure ? error.problem : 'offline'
      if (this.access === 'sync' && (why === 'expired' || why === 'forbidden')) {
        this.drop()
        this.put({ space: undefined, spaces: [], library: [], jobs: [], choices: [], loaded: false, preview: undefined, confirmed: false, more: null, next: null, imported: undefined })
      }
      const unclear = this.state.busy === 'sending' && ['offline', 'conflict', 'invalid'].includes(why)
      this.put({ problem: unclear ? 'uncertain' : why })
    } finally {
      if (epoch === this.epoch) {
        this.put({ busy: undefined, busyId: undefined })
        this.schedule()
      }
    }
  }

  private schedule(): void {
    clearTimeout(this.timer)
    if (this.state.tab !== 'tasks' || this.state.confirmCancel || this.state.problem || !this.state.jobs.some(active)) return
    this.timer = setTimeout(() => {
      if (document.hidden) this.schedule()
      else void this.updateActive()
    }, 10000)
  }

  // Poll just the running rows, without disabling the toolbar or resetting pagination.
  private async updateActive(): Promise<void> {
    const epoch = this.epoch
    const revision = this.revision
    const current = () => this.epoch === epoch && this.revision === revision && this.state.tab === 'tasks'
    try {
      for (const job of this.state.jobs.filter(active).slice(0, 5)) {
        if (!current() || this.state.confirmCancel) return
        const result = await this.ask({ action: 'get', id: job.id }, epoch)
        if (!current() || this.state.confirmCancel) return
        if (result.kind !== 'job' || result.job.id !== job.id) throw new Failure('invalid')
        this.put({ jobs: this.state.jobs.map(j => (j.id === job.id ? result.job : j)) })
      }
    } catch (error) {
      if (current()) this.put({ problem: error instanceof Failure ? error.problem : 'offline' })
    } finally {
      if (current()) this.schedule()
    }
  }

  open(tab: Snapshot['tab']): void {
    if (this.state.busy) return
    clearTimeout(this.timer)
    ++this.revision
    this.put({ tab, problem: undefined, confirmCancel: undefined })
    if (this.access === 'sync' && !this.state.space) return this.start(tab)
    if (tab === 'library') {
      void this.sync()
    } else if (tab === 'tasks') {
      if (this.access !== 'basic') void this.refresh()
    } else if (canGenerate(this.access) && !this.state.choices.length) {
      void this.run('loading', async epoch => {
        const data = await this.ask({ action: 'models' }, epoch)
        if (data.kind !== 'models') throw new Failure('invalid')
        const choices: Choice[] = []
        for (const make of ['bust', 'figure'] as const) {
          for (const model of data.models
            .filter(m => m.available && m.makes.includes(make))
            .sort((a, b) => Number(b.version === data.default) - Number(a.version === data.default))) {
            choices.push({ make, version: model.version })
          }
        }
        this.put({ choices, loaded: true })
      })
    }
  }

  choose(file?: File): void {
    if (this.state.busy) return
    this.drop()
    const valid = file && file.size > 0 && file.size <= 10 * 1024 * 1024 && ['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
    this.file = valid ? file : undefined
    this.put({ preview: this.file && URL.createObjectURL(this.file), confirmed: false, problem: file && !valid ? 'image' : undefined })
  }

  confirm(confirmed: boolean): void {
    if (!this.state.busy) this.put({ confirmed })
  }

  private async upload(file: File, epoch: number): Promise<string> {
    const batch = randomId()
    // 36 KiB binary leaves room for base64 plus the envelope within a 64 KiB IPC message.
    const size = 36 * 1024
    try {
      for (let offset = 0; offset < file.size; offset += size) {
        const bytes = new Uint8Array(await file.slice(offset, offset + size).arrayBuffer())
        let binary = ''
        for (let i = 0; i < bytes.length; i += 4096) binary += String.fromCharCode(...bytes.subarray(i, i + 4096))
        const chunk = btoa(binary)
        const last = offset + bytes.length === file.size
        const result = await this.ask({ action: 'upload', batch, offset, chunk, last }, epoch)
        if (last && result.kind === 'picture') return result.picture
        if (result.kind !== 'received') throw new Failure('invalid')
      }
      throw new Failure('invalid')
    } catch (error) {
      void this.call({ action: 'discard', batch }, this.state.space?.id).catch(() => {})
      throw error
    }
  }

  async submit(index: number, points: number): Promise<void> {
    const file = this.file
    const choice = this.state.choices[index]
    if (!file || !choice || !this.state.confirmed || this.state.tab !== 'create' || !canGenerate(this.access)
      || !Number.isInteger(points) || points < 0 || points > 2147483647) return
    await this.run('uploading', async epoch => {
      const picture = await this.upload(file, epoch)
      this.put({ busy: 'checking' })
      const check = await this.ask({ action: 'check', picture }, epoch)
      if (check.kind !== 'check') throw new Failure('invalid')
      if (check.checked && !check.suitable) throw new Failure('unsuitable')
      const input = { make: choice.make, model: choice.version, picture, max_points: points, rights_statement: '2026-12-28' }
      const spec = JSON.stringify(input)
      if (this.attempt?.spec !== spec) this.attempt = { spec, key: randomId() }
      this.put({ busy: 'sending' })
      const result = await this.ask({ action: 'create', ...input, key: this.attempt.key }, epoch)
      if (result.kind !== 'job') throw new Failure('invalid')
      this.drop()
      this.put({ tab: 'tasks', confirmed: false, preview: undefined, jobs: [result.job, ...this.state.jobs.filter(j => j.id !== result.job.id)] })
    })
    if (this.snapshot().tab === 'tasks' && !this.state.busy) await this.refresh(undefined, this.state.jobs[0])
  }

  sync(after?: string): Promise<void> | undefined {
    if (this.access !== 'sync' || this.state.tab !== 'library' || this.state.busy) return
    if (!this.state.space) return this.start('library') as undefined
    return this.run('loading', async epoch => {
      const library = after ? [...this.state.library] : []
      let more: string | null | undefined = after
      for (let pages = 0; pages < 4; pages++) {
        const result = await this.ask({ action: 'library', after: more }, epoch)
        if (result.kind !== 'library' || !Array.isArray(result.characters)) throw new Failure('invalid')
        for (const c of result.characters) if (!library.some(item => item.id === c.id)) library.push(c)
        more = result.next
        if (result.characters.length || !more) break
      }
      this.put({ library, more })
    })
  }

  refresh(after?: string, justCreated?: CharacterJob): Promise<void> | undefined {
    if (this.access === 'basic') return
    return this.run('loading', async epoch => {
      const jobs = after ? [...this.state.jobs] : []
      let next: string | null | undefined = after
      for (let pages = 0; pages < 4; pages++) {
        const data = await this.ask({ action: 'list', after: next }, epoch)
        if (data.kind !== 'list') throw new Failure('invalid')
        for (const job of data.jobs) if (!jobs.some(j => j.id === job.id)) jobs.push(job)
        next = data.next
        if (data.jobs.length || !next) break
      }
      // The task feed may lag behind the create response.
      if (justCreated && !jobs.some(j => j.id === justCreated.id)) jobs.unshift(justCreated)
      this.put({ jobs, next })
    })
  }

  prompt(id?: string): void {
    ++this.revision
    this.put({ confirmCancel: id })
    this.schedule()
  }

  cancel(id: string): Promise<void> | undefined {
    if (!canGenerate(this.access) || this.state.confirmCancel !== id || !this.state.jobs.some(j => j.id === id && cancellable(j))) return
    return this.run('cancelling', async epoch => {
      const result = await this.ask({ action: 'cancel', id }, epoch)
      if (result.kind !== 'job' || result.job.id !== id) throw new Failure('invalid')
      this.put({ jobs: this.state.jobs.map(j => (j.id === id ? result.job : j)) })
    }, id)
  }

  receive(id: string): Promise<void> | undefined {
    if (this.state.tab === 'library'
      ? !this.state.library.some(c => c.id === id)
      : !this.state.jobs.some(j => j.id === id && j.package_available)) return
    return this.run('importing', async epoch => {
      const result = await this.ask({ action: 'import', id }, epoch)
      if (result.kind !== 'imported') throw new Failure('package')
      this.put({ imported: id })
    }, id)
  }
}
