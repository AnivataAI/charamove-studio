// A time in a panel, to the hundredth of a second.

import { useState } from 'react'
import { words } from './copy'

/** A time: what is typed is taken with Return or once it is left, not figure by figure; the arrows change it at once. */
export function Seconds({ name, value, min, max, onChange }: { name: string, value: number, min: number, max: number, onChange: (value: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null)
  const take = (next: number) => {
    setTyped(null)
    const to = Math.min(max, Math.max(min, Math.round(next * 1000) / 1000))
    if (Number.isFinite(to) && to !== value) onChange(to)
  }
  return (
    <label className="axis seconds">
      <span>{name}</span>
      <input
        type="number"
        className="input"
        value={typed ?? value.toFixed(2)}
        min={min}
        max={max}
        step={0.05}
        onChange={event => setTyped(event.target.value)}
        onBlur={event => { if (typed !== null) take(event.target.valueAsNumber) }}
        onKeyDown={event => {
          const way = event.key === 'ArrowUp' ? 0.05 : event.key === 'ArrowDown' ? -0.05 : 0
          if (event.key !== 'Enter' && way === 0) return
          event.preventDefault()
          const now = typed === null ? value : event.currentTarget.valueAsNumber
          take((Number.isNaN(now) ? value : now) + way)
        }}
      />
      <i>{words.to}</i>
    </label>
  )
}
