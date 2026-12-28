// A stretch of the film's time that is chosen: what is done to all of it at once.

import type { Bench, BenchState } from './bench'
import type { Film } from './document'
import type { Step } from './commands'
import { Button, IconButton } from '../controls'
import { copy } from '../copy'
import { words } from './copy'
import { LONGEST, SHORTEST } from './document'
import { Seconds } from './Seconds'

export interface Stretch { from: number, to: number }

export function TimeChosen({ bench, state, film, span: { from, to }, onSpan, onTime, onError }: {
  bench: Bench
  state: BenchState
  film: Film
  span: Stretch
  onSpan: (span: Stretch | null) => void
  onTime: (step: Step, label: string) => void
  onError: (error: unknown) => void
}) {
  // While a plan lies there its parts are where the film's are.
  const fixed = bench.film?.plan !== undefined
  const long = to - from
  return (
    <>
      <header><div><h2>{words.timeSpan}</h2><IconButton icon="close" name={copy.close} command="leave" onClick={() => onSpan(null)} /></div></header>
      <div className="panel-body">
        <div className="pair">
          <Seconds name={words.from} value={from} min={0} max={to - SHORTEST} onChange={from => onSpan({ from, to })} />
          <Seconds name={words.until} value={to} min={from + SHORTEST} max={film.seconds} onChange={to => onSpan({ from, to })} />
        </div>
        <Button wide onClick={() => {
          if (state.playing) return bench.pause()
          bench.seek(from)
          bench.play(to).catch(onError)
        }}>{state.playing ? words.pause : words.playSpan}</Button>
        <Button wide disabled={fixed || film.seconds + long > LONGEST} tip={words.insertTimeTip} onClick={() => onTime({ do: 'insert', at: from, seconds: long }, 'insert-time')}>{words.insertTime}</Button>
      </div>
      <footer><Button wide disabled={fixed || film.seconds - long < SHORTEST} tipAt="above" tip={words.removeTimeTip} onClick={() => onTime({ do: 'excise', from, to }, 'remove-time')}>{words.removeTime}</Button></footer>
    </>
  )
}
