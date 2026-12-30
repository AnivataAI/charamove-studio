// The two side panels, each folded or open, kept for next time. On a narrow window the left one
// folds by itself, and comes back when there is room again.

import { useEffect, useState } from 'react'
import { panelsWillMove, usePanelsMoving } from './motion'

const KEY = 'studio-panels'
const ROOM = '(min-width: 1100px)'

function kept(): { left: boolean, right: boolean } {
  try {
    const { left = true, right = true } = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
    return { left: left !== false, right: right !== false }
  } catch {
    return { left: true, right: true }
  }
}

export function usePanels() {
  /** As the person left them. */
  const [wanted, setWanted] = useState(kept)
  const [roomy, setRoomy] = useState(() => matchMedia(ROOM).matches)
  /** The left one opened on a narrow window: only until the window changes. */
  const [forced, setForced] = useState(false)

  useEffect(() => {
    const room = matchMedia(ROOM)
    const change = () => {
      setRoomy(room.matches)
      setForced(false)
    }
    room.addEventListener('change', change)
    return () => room.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(wanted))
    } catch {
      // Storage full or off: they open as usual next time.
    }
  }, [wanted])

  const left = roomy ? wanted.left : forced
  const right = wanted.right
  usePanelsMoving(left, right)
  const setLeft = (open: boolean) => {
    if (open !== left) panelsWillMove()
    if (roomy) setWanted(wanted => ({ ...wanted, left: open }))
    else setForced(open)
  }
  const setRight = (open: boolean) => {
    if (open !== right) panelsWillMove()
    setWanted(wanted => ({ ...wanted, right: open }))
  }
  return {
    left,
    right,
    toggleLeft: () => setLeft(!left),
    toggleRight: () => setRight(!right),
    openRight: () => setRight(true),
    /** Folds both; with both folded, opens both. */
    toggleBoth: () => {
      const open = !left && !right
      setLeft(open)
      setRight(open)
    },
  }
}
