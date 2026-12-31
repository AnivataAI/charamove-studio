import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useAccount, type Account } from '../account'
import { AccountSheet } from '../AccountSheet'
import { copy } from '../copy'
import { uncut } from '../updates'
import { Sheet } from '../Sheet'
import type { Figure, StudioHost } from '../host'
import type { JobAccess } from './types'
import { Generation, canGenerate, hasHistory, cancellable, problemOf, progress, when, type Call } from './generation'
import { words } from './words'
import './generation.css'

export function GenerationSheet({ account,host,onClose,onReceived,onNewer,library }: {
  library?: boolean
  account: Account
  host: Pick<StudioHost,'accountJobs'|'accountImportJob'>
  onClose: () => void
  onReceived: (figure: Figure) => void
  onNewer: () => void
}) {
  const w = words()
  const { known, busy: accountBusy } = useAccount(account)
  const access = (!known?.ended && known?.job_access) || 'basic'
  const [entering,setEntering] = useState<JobAccess>()
  const [option,setOption] = useState(0)
  const [limit,setLimit] = useState('100')
  const input = useRef<HTMLInputElement>(null)
  const target = useRef<'create'|'tasks'|'library'>(library?'library':access==='history'?'tasks':'create')
  const [grant, setGrant] = useState(0)
  const received = useRef(onReceived)
  received.current = onReceived
  const newer = useRef(onNewer)
  newer.current = onNewer
  const gen = useMemo(()=>{
    const call: Call = async (request,workspace) => {
      try {
        if (request.action==='import') {
          const figure = await uncut(() => host.accountImportJob(request.id,workspace))
          received.current(figure)
          return {kind:'imported'}
        }
        return await host.accountJobs(request,workspace)
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error)
        if (why === 'package-newer') newer.current()
        if (why === 'account-ended') void account.look()
        return {kind:'problem',code:problemOf(request.action, why)}
      }
    }
    return new Generation(access,call)
  },[access,account,host,grant])
  const data = useSyncExternalStore(gen.subscribe,gen.snapshot)
  useEffect(()=>{
    setOption(0)
    if (entering) return
    gen.start(target.current)
    const focus = () => { if (!gen.snapshot().more) void gen.sync() }
    window.addEventListener('focus',focus)
    return ()=>{ window.removeEventListener('focus',focus); gen.stop() }
  },[gen, entering])
  function authorize() {
    target.current = data.tab
    setEntering('sync')
    void account.signIn('sync')
  }
  const busy = !!data.busy || accountBusy || !!entering
  const capOK = /^\d+$/.test(limit) && Number(limit)<=2147483647
  const submit = async () => {
    if (!capOK || busy) return
    await gen.submit(option,Number(limit))
    if (gen.snapshot().tab==='tasks') void account.look()
  }
  return <>
    <Sheet title={data.tab==='library'?w.library:w.title} onClose={onClose} held={!!data.busy && data.busy!=='loading'}>
      <div className="gen-panel">
        {access==='sync' && <div className="gen-space">
          {data.space && <>
            <label>{w.workspace}<select value={data.space.id} disabled={busy} onChange={e=>{
              gen.select(e.currentTarget.value);setOption(0);setLimit('100')
            }}>
              {data.spaces.map(s=><option key={s.id} value={s.id}>{s.personal?w.personal:s.name}</option>)}
            </select></label>
            {data.tab==='create' && <small>{w.payer}</small>}
          </>}
          <button type="button" className="gen-text" disabled={busy} onClick={authorize}>{w.update}</button>
        </div>}
        <div className="gen-bar">
          <div className="gen-tabs">
            {(['library','create','tasks'] as const).map(tab =>
              <button key={tab} type="button" disabled={busy} aria-pressed={data.tab===tab} onClick={()=>gen.open(tab)}>{w[tab]}</button>)}
          </div>
          {data.tab==='library' ? access==='sync' && <button className="gen-text" type="button" disabled={busy} onClick={()=>void gen.sync()}>{w.refresh}</button> : data.tab==='tasks'
            ? access!=='basic' && <button className="gen-text" type="button" disabled={busy} onClick={()=>void gen.refresh()}>{w.refresh}</button>
            : known && !known.ended && (access!=='sync'||data.space?.personal) && known.points!=null && <small>{known.name} · {known.points} {copy.accountPoints(known.points)}</small>}
        </div>
        {data.tab==='library' ? access!=='sync'
          ? <div className="gen-permission"><p>{w.syncHelp}</p><button type="button" className="primary" disabled={busy} onClick={authorize}>{known && !known.ended?w.update:w.loginSync}</button></div>
          : <>
            {!data.library.length && !data.busy && !data.problem && <p className="gen-empty">{w.noCharacters}</p>}
            <div className="gen-library">{data.library.map(item=><div className="gen-card" key={item.id}>
              <div className="gen-info"><strong>{item.make==='figure'?w.figure:w.bust} · {item.model}</strong>
                <small>{when(item)} · {item.id.slice(0,8)}</small></div>
              <button type="button" disabled={busy} onClick={()=>void gen.receive(item.id)}>{w.openCharacter}</button>
            </div>)}</div>
            {data.more && <button type="button" disabled={busy} onClick={()=>void gen.sync(data.more!)}>{w.more}</button>}
          </>
        : data.tab==='create' ? !canGenerate(access)
          ? <div className="gen-permission"><p>{w.explain}</p>
              <button type="button" className="primary" disabled={busy} onClick={authorize}>{w.grant}</button>
            </div>
          : !data.choices.length ? !data.busy && <div className="gen-bar">
              <span>{data.loaded?w.none:''}</span><button type="button" onClick={()=>gen.open('create')}>{w.retry}</button></div>
          : <div className="gen-layout">
              <input hidden ref={input} type="file" accept="image/png,image/jpeg,image/webp" aria-label={w.choose}
                onChange={e=>{const file=e.currentTarget.files?.[0]; if(file) gen.choose(file);e.currentTarget.value=''}}/>
              <button type="button" className="gen-image" disabled={busy} onClick={()=>input.current?.click()}>
                {data.preview ? <><img alt={w.choose} src={data.preview} onError={()=>gen.choose()}/><span className="gen-replace">{w.replace}</span></>
                  : <><span aria-hidden="true" className="gen-plus">＋</span><strong>{w.choose}</strong><small>{w.hint}</small></>}
              </button>
              <div className="gen-options">
                <div className="gen-fields">
                  <label className="gen-field"><span>{w.what}</span>
                    <select disabled={busy} value={option} onChange={e=>setOption(Number(e.currentTarget.value))}>
                      {data.choices.map((item,i)=><option key={i} value={i}>{w[item.make]} · {item.version}</option>)}
                    </select>
                  </label>
                  <label className="gen-field"><span>{w.cap}</span>
                    <input inputMode="numeric" value={limit} disabled={busy} aria-invalid={!capOK} onChange={e=>setLimit(e.currentTarget.value)}/>
                    <p>{w.help}</p>
                  </label>
                  <label className="gen-rights"><input type="checkbox" disabled={busy || !data.preview} checked={data.confirmed}
                    onChange={e=>gen.confirm(e.currentTarget.checked)}/>{w.agree}</label>
                  <button type="button" className="primary" disabled={busy || !data.preview || !data.confirmed || !capOK} onClick={()=>void submit()}>{w.send}</button>
                </div>
              </div>
            </div>
          : <>
            {!hasHistory(access) && <div className="gen-bar"><span>{w.read}</span>
              <button type="button" disabled={busy} onClick={authorize}>{w.history}</button>
            </div>}
            {access!=='basic' && !data.jobs.length && !data.busy && !data.problem && <p className="gen-empty">{w.empty}</p>}
            <div className="gen-list">{data.jobs.map(job=>
              <div className="gen-task" key={job.id}>
                <div className="gen-info">
                  <strong>{job.make==='figure'?w.figure:job.make==='bust'?w.bust:job.make || w.title} · {job.model}</strong>
                  <small>{job.source==='app'?w.app:w.web} · {when(job)} · {job.id.slice(0,8)}</small>
                </div>
                <span data-status={job.status}>{job.cancel_requested && ['queued','running'].includes(job.status)?w.cancelling:w[job.status as 'running']}{progress(job)}{job.refunded_half?' · '+w.half:job.refunded?' · '+w.refund:''}</span>
                {job.package_available && <button type="button" disabled={busy} onClick={()=>void gen.receive(job.id)}>{data.imported===job.id?w.imported:w.get}</button>}
                {canGenerate(access) && cancellable(job) && (data.confirmCancel===job.id
                  ? <div className="gen-bar gen-confirm"><span>{w.warn}</span>
                      <button type="button" onClick={()=>gen.prompt()}>{w.no}</button>
                      <button type="button" onClick={()=>void gen.cancel(job.id)}>{w.yes}</button>
                    </div>
                  : <button className="gen-text" type="button" disabled={busy} onClick={()=>gen.prompt(job.id)}>{w.cancel}</button>)}
              </div>)}</div>
            {data.next && <button type="button" disabled={busy} onClick={()=>void gen.refresh(data.next!)}>{w.more}</button>}
          </>}
        <div className="gen-feedback" role="status">
          {data.busy && w[data.busy]}
          {data.problem && <span role="alert">{w[data.problem]}</span>}
        </div>
      </div>
    </Sheet>
    {entering && <AccountSheet account={account} access={entering} onAuthorized={()=>{setGrant(v=>v+1);setEntering(undefined)}} onClose={()=>setEntering(undefined)}/>}
  </>
}
