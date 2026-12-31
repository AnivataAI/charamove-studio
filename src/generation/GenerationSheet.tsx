import type { DragEvent } from 'react'
import type { Account } from '../account'
import type { Figure, StudioHost } from '../host'
import type { JobAccess } from './types'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useAccount } from '../account'
import { AccountSheet } from '../AccountSheet'
import { AnivataMark, Residents } from '../Anivata'
import point from '../brand/anivata/point.webp'
import { Button, Field, IconButton, Link, Segments, Select } from '../controls'
import { copy, language } from '../copy'
import { Icon } from '../Icon'
import { Sheet } from '../Sheet'
import { uncut } from '../updates'
import { active, canGenerate, cancellable, Generation, hasHistory, problemOf, progress, when, type Call } from './generation'
import { words } from './words'
import './generation.css'

export function GenerationSheet({ account, host, onClose, onReceived, onNewer, library }: {
  library?: boolean
  account: Account
  host: Pick<StudioHost, 'accountJobs' | 'accountImportJob'>
  onClose: () => void
  onReceived: (figure: Figure) => void
  onNewer: () => void
}) {
  const w = words()
  const { known, busy: accountBusy } = useAccount(account)
  const access = (!known?.ended && known?.job_access) || 'basic'
  const [entering, setEntering] = useState<JobAccess>()
  const [option, setOption] = useState(0)
  const [limit, setLimit] = useState('100')
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const target = useRef<'create' | 'tasks' | 'library'>(library ? 'library' : access === 'history' ? 'tasks' : 'create')
  const [grant, setGrant] = useState(0)
  const received = useRef(onReceived)
  received.current = onReceived
  const newer = useRef(onNewer)
  newer.current = onNewer

  const gen = useMemo(() => {
    const call: Call = async (request, workspace) => {
      try {
        if (request.action === 'import') {
          const figure = await uncut(() => host.accountImportJob(request.id, workspace))
          received.current(figure)
          return { kind: 'imported' }
        }
        return await host.accountJobs(request, workspace)
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error)
        if (why === 'package-newer') newer.current()
        if (why === 'account-ended') void account.look()
        return { kind: 'problem', code: problemOf(request.action, why) }
      }
    }
    return new Generation(access, call)
  }, [access, account, host, grant])

  const data = useSyncExternalStore(gen.subscribe, gen.snapshot)

  useEffect(() => {
    setOption(0)
    if (entering) return
    gen.start(target.current)
    const focus = () => { if (!gen.snapshot().more) void gen.sync() }
    window.addEventListener('focus', focus)
    return () => {
      window.removeEventListener('focus', focus)
      gen.stop()
    }
  }, [gen, entering])

  function authorize() {
    target.current = data.tab
    setEntering('sync')
    void account.signIn('sync')
  }

  const busy = !!data.busy || accountBusy || !!entering
  const capOK = /^\d+$/.test(limit) && Number(limit) <= 2147483647
  const submitting = data.busy === 'uploading' || data.busy === 'checking' || data.busy === 'sending'

  const submit = async () => {
    if (!capOK || busy) return
    await gen.submit(option, Number(limit))
    if (gen.snapshot().tab === 'tasks') void account.look()
  }

  const onDragOver = (event: DragEvent<HTMLButtonElement>) => {
    if (busy || !event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    if (!dragging) setDragging(true)
  }

  const onDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setDragging(false)
    if (busy) return
    const file = event.dataTransfer.files[0]
    if (file) gen.choose(file)
  }

  const showPoints = known && !known.ended && (access !== 'sync' || data.space?.personal) && known.points != null

  return (
    <>
      <Sheet title={data.tab === 'library' ? w.library : w.title} onClose={onClose} held={!!data.busy && data.busy !== 'loading'}>
        <div className="gen-panel">
          {access === 'sync' && (
            <div className="gen-space">
              {data.space && (
                <>
                  <span className="gen-space-label">{w.workspace}</span>
                  <div className="gen-space-select">
                    <Select
                      name={w.workspace}
                      value={data.space.id}
                      onChange={next => {
                        if (busy) return
                        gen.select(next)
                        setOption(0)
                        setLimit('100')
                      }}
                    >
                      {data.spaces.map(space => (
                        <option key={space.id} value={space.id} disabled={busy}>
                          {space.personal ? w.personal : space.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  {data.tab === 'create' && <span className="hint gen-payer">{w.payer}</span>}
                </>
              )}
              <Link disabled={busy} onClick={authorize}>{w.update}</Link>
            </div>
          )}

          <div className="gen-bar">
            <div className="gen-tabs">
              <Segments
                name={w.title}
                value={data.tab}
                choices={(['library', 'create', 'tasks'] as const).map(tab => ({
                  value: tab,
                  name: w[tab],
                  disabled: busy,
                }))}
                onPick={tab => gen.open(tab)}
              />
            </div>
            <div className="gen-bar-aside">
              {data.tab === 'library' && access === 'sync' && (
                <IconButton icon="rest" name={w.refresh} disabled={busy} onClick={() => void gen.sync()} />
              )}
              {data.tab === 'tasks' && access !== 'basic' && (
                <IconButton icon="rest" name={w.refresh} disabled={busy} onClick={() => void gen.refresh()} />
              )}
              {data.tab === 'create' && showPoints && (
                <span className="points">
                  <img src={point} alt="" draggable={false} />
                  {known.points!.toLocaleString(language)}
                  <small>{copy.accountPoints(known.points!)}</small>
                </span>
              )}
            </div>
          </div>

          {data.busy && (
            <div className="gen-progress" role="status">
              <div className="progress"><i /></div>
              <span className="hint">{w[data.busy]}</span>
            </div>
          )}

          {data.problem && (
            <p className="note gen-alert" role="alert">{w[data.problem]}</p>
          )}

          {data.tab === 'library'
            ? access !== 'sync'
              ? (
                  <div className="gen-permission">
                    <div className="gen-permission-art">
                      <AnivataMark width={120} />
                      <Residents mood="calm" />
                    </div>
                    <p className="hint">{w.syncHelp}</p>
                    <Button main disabled={busy} onClick={authorize}>{known && !known.ended ? w.update : w.loginSync}</Button>
                  </div>
                )
              : (
                  <>
                    {!data.library.length && !data.busy && !data.problem && (
                      <div className="gen-empty">
                        <Icon name="body" size={28} />
                        <p className="hint">{w.noCharacters}</p>
                      </div>
                    )}
                    {data.library.length > 0 && (
                      <div className="gen-library">
                        {data.library.map(item => (
                          <div className="gen-card" key={item.id}>
                            <span className="gen-avatar" aria-hidden>
                              <Icon name={item.make === 'figure' ? 'body' : 'face'} size={18} />
                            </span>
                            <div className="gen-info">
                              <strong>{item.make === 'figure' ? w.figure : w.bust} · {item.model}</strong>
                              <small>{when(item, language)} · {item.id.slice(0, 8)}</small>
                            </div>
                            <Button
                              busy={data.busy === 'importing' && data.busyId === item.id}
                              disabled={busy}
                              onClick={() => void gen.receive(item.id)}
                            >
                              {w.openCharacter}
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                    {data.more && (
                      <div className="gen-more">
                        <Button quiet disabled={busy} onClick={() => void gen.sync(data.more!)}>{w.more}</Button>
                      </div>
                    )}
                  </>
                )
            : data.tab === 'create'
              ? !canGenerate(access)
                  ? (
                      <div className="gen-permission">
                        <div className="gen-permission-art">
                          <AnivataMark width={120} />
                          <Residents mood="calm" />
                        </div>
                        <p className="hint">{w.explain}</p>
                        <Button main disabled={busy} onClick={authorize}>{w.grant}</Button>
                      </div>
                    )
                  : !data.choices.length
                      ? !data.busy && (
                          <div className="gen-empty">
                            <p className="hint">{data.loaded ? w.none : ''}</p>
                            <Button onClick={() => gen.open('create')}>{w.retry}</Button>
                          </div>
                        )
                      : (
                          <div className="gen-layout">
                            <input
                              hidden
                              ref={input}
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              aria-label={w.choose}
                              onChange={event => {
                                const file = event.currentTarget.files?.[0]
                                if (file) gen.choose(file)
                                event.currentTarget.value = ''
                              }}
                            />
                            <button
                              type="button"
                              className={dragging ? 'gen-image dragging' : 'gen-image'}
                              disabled={busy}
                              onClick={() => input.current?.click()}
                              onDragOver={onDragOver}
                              onDragLeave={() => setDragging(false)}
                              onDrop={onDrop}
                            >
                              {data.preview
                                ? (
                                    <>
                                      <img alt={w.choose} src={data.preview} onError={() => gen.choose()} />
                                      <span className="gen-replace">{w.replace}</span>
                                    </>
                                  )
                                : (
                                    <>
                                      <span className="gen-drop-icon" aria-hidden><Icon name="picture" size={28} /></span>
                                      <strong>{w.drop}</strong>
                                      <span className="hint">{w.hint}</span>
                                    </>
                                  )}
                            </button>
                            <div className="gen-options">
                              <Field name={w.what}>
                                <Select
                                  name={w.what}
                                  value={String(option)}
                                  onChange={next => { if (!busy) setOption(Number(next)) }}
                                >
                                  {data.choices.map((item, i) => (
                                    <option key={`${item.make}-${item.version}`} value={i} disabled={busy}>
                                      {w[item.make]} · {item.version}
                                    </option>
                                  ))}
                                </Select>
                              </Field>
                              <Field name={w.cap}>
                                <input
                                  className="input gen-cap"
                                  inputMode="numeric"
                                  value={limit}
                                  disabled={busy}
                                  aria-label={w.cap}
                                  aria-invalid={!capOK}
                                  onChange={event => setLimit(event.currentTarget.value)}
                                />
                                <p className={capOK ? 'hint' : 'hint gen-invalid'}>{capOK ? w.help : w.invalidCap}</p>
                              </Field>
                              <label className="labelled gen-rights">
                                <input
                                  type="checkbox"
                                  className="check"
                                  disabled={busy || !data.preview}
                                  checked={data.confirmed}
                                  onChange={event => gen.confirm(event.currentTarget.checked)}
                                />
                                <span className="hint">{w.agree}</span>
                              </label>
                              <Button
                                main
                                wide
                                busy={submitting}
                                disabled={busy || !data.preview || !data.confirmed || !capOK}
                                onClick={() => void submit()}
                              >
                                {submitting && data.busy ? w[data.busy] : w.send}
                              </Button>
                            </div>
                          </div>
                        )
              : (
                  <>
                    {!hasHistory(access) && (
                      <div className="note with-button gen-read-banner">
                        <span>{w.read}</span>
                        <Button disabled={busy} onClick={authorize}>{w.history}</Button>
                      </div>
                    )}
                    {access !== 'basic' && !data.jobs.length && !data.busy && !data.problem && (
                      <div className="gen-empty">
                        <Icon name="history" size={28} />
                        <p className="hint">{w.empty}</p>
                      </div>
                    )}
                    {data.jobs.length > 0 && (
                      <div className="gen-list">
                        {data.jobs.map(job => {
                          const statusLabel = w[job.status as keyof typeof w] ?? job.status
                          const running = active(job)
                          const cancelling = job.cancel_requested && running
                          return (
                            <div className="gen-task" key={job.id}>
                              <div className="gen-info">
                                <strong>{job.make === 'figure' ? w.figure : job.make === 'bust' ? w.bust : job.make || w.title} · {job.model}</strong>
                                <small>{job.source === 'app' ? w.app : w.web} · {when(job, language)} · {job.id.slice(0, 8)}</small>
                              </div>
                              <span className="gen-status" data-status={job.status}>
                                {running && <span className="spin" aria-hidden />}
                                {cancelling ? w.cancelling : statusLabel}
                                {progress(job)}
                                {job.refunded_half ? ` · ${w.half}` : job.refunded ? ` · ${w.refund}` : ''}
                              </span>
                              <div className="gen-task-actions">
                                {job.package_available && (
                                  <Button
                                    main={data.imported !== job.id}
                                    busy={data.busy === 'importing' && data.busyId === job.id}
                                    disabled={busy}
                                    onClick={() => void gen.receive(job.id)}
                                  >
                                    {data.imported === job.id ? w.imported : w.get}
                                  </Button>
                                )}
                                {canGenerate(access) && cancellable(job) && data.confirmCancel !== job.id && (
                                  <Button quiet disabled={busy} onClick={() => gen.prompt(job.id)}>{w.cancel}</Button>
                                )}
                              </div>
                              {canGenerate(access) && cancellable(job) && data.confirmCancel === job.id && (
                                <div className="note with-button gen-confirm">
                                  <span>{w.warn}</span>
                                  <div className="gen-confirm-actions">
                                    <Button quiet disabled={busy} onClick={() => gen.prompt()}>{w.no}</Button>
                                    <span className="gen-danger">
                                      <Button
                                        busy={data.busy === 'cancelling' && data.busyId === job.id}
                                        disabled={busy}
                                        onClick={() => void gen.cancel(job.id)}
                                      >
                                        {w.yes}
                                      </Button>
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                    {data.next && (
                      <div className="gen-more">
                        <Button quiet disabled={busy} onClick={() => void gen.refresh(data.next!)}>{w.more}</Button>
                      </div>
                    )}
                  </>
                )}
        </div>
      </Sheet>
      {entering && (
        <AccountSheet
          account={account}
          access={entering}
          onAuthorized={() => {
            setGrant(v => v + 1)
            setEntering(undefined)
          }}
          onClose={() => setEntering(undefined)}
        />
      )}
    </>
  )
}
