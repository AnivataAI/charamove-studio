// The window's own buttons where the system draws no frame (Windows): at the right end of the top bar, and
// over a sheet, which has the rest of the window out of reach.

import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useState } from 'react'
import { copy } from './copy'
import { menuAt } from './Menu'
import { ownFrame } from './system'

const act = (what: 'minimize' | 'toggleMaximize' | 'close') => { getCurrentWindow()[what]().catch(console.error) }

const GLYPHS = {
  less: 'M0 5.5h10',
  most: 'M.5 .5h9v9h-9z',
  back: 'M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2',
  close: 'M.5 .5l9 9M9.5 .5l-9 9',
}
const Glyph = ({ of }: { of: keyof typeof GLYPHS }) => <svg aria-hidden width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor"><path d={GLYPHS[of]} /></svg>

/** `over`: in a sheet, with the whole bar's width to move the window by. */
export function WindowBar({ over = false }: { over?: boolean }) {
  return ownFrame ? <Bar over={over} /> : null
}

function Bar({ over }: { over: boolean }) {
  const [most, setMost] = useState(false)
  useEffect(() => {
    let there = true
    const look = () => getCurrentWindow().isMaximized().then(is => { if (there) setMost(is) }, console.error)
    void look()
    const off = getCurrentWindow().onResized(() => void look())
    return () => {
      there = false
      off.then(stop => stop(), console.error)
    }
  }, [])
  // As the system's own bar has it.
  useEffect(() => {
    if (over) return
    const open = (event: MouseEvent) => {
      if (!(event.target instanceof HTMLElement) || !event.target.matches('.top, .top [data-tauri-drag-region]')) return
      menuAt(event, [
        { name: most ? copy.windowBack : copy.windowMost, run: () => act('toggleMaximize') },
        { name: copy.windowLess, run: () => act('minimize') },
        { name: copy.close, run: () => act('close') },
      ], event.target)
    }
    window.addEventListener('contextmenu', open)
    return () => window.removeEventListener('contextmenu', open)
  }, [over, most])
  // The keyboard stays where it is.
  const button = (name: string, of: keyof typeof GLYPHS, what: Parameters<typeof act>[0]) => (
    <button type="button" className={of} tabIndex={-1} aria-label={name} title={name} onMouseDown={event => event.preventDefault()} onClick={() => act(what)}><Glyph of={of} /></button>
  )
  return (
    <div className="window-bar" data-tauri-drag-region={over || undefined}>
      {button(copy.windowLess, 'less', 'minimize')}
      {button(most ? copy.windowBack : copy.windowMost, most ? 'back' : 'most', 'toggleMaximize')}
      {button(copy.close, 'close', 'close')}
    </div>
  )
}
