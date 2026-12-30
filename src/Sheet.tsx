// A sheet over the window: Escape, its close button or a click beside it closes it.

import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { IconButton } from './controls'
import { copy } from './copy'
import { useMenuEnds } from './Menu'
import { useLeaving } from './motion'
import { WindowBar } from './WindowBar'

export function Sheet({ title, aside, held, onClose, onEnter, children }: {
  title: string
  aside?: ReactNode
  /** Something is being done in it: it is not closed by accident. */
  held?: boolean
  onClose: () => void
  /** What Return does, where nothing in the sheet uses it itself. */
  onEnter?: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  // One opened while this was waited for would be under it, and hold its keys.
  useMenuEnds()
  useLeaving(dialog)
  useEffect(() => {
    const element = dialog.current!
    if (!element.open) element.showModal()
    // Where something is to be typed, or on the sheet itself: not its close button, where a browser puts it.
    ;(element.querySelector<HTMLElement>('[data-first]') ?? element).focus()
    return () => element.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={title}
      tabIndex={-1}
      onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing || !onEnter || (event.target instanceof Element && event.target.closest('button, input'))) return
        event.preventDefault()
        onEnter()
      }}
      onCancel={event => {
        event.preventDefault()
        if (!held) onClose()
      }}
      // Escape pressed again is not asked about by every browser: it is closed then, whatever was said.
      onClose={event => {
        if (event.target !== dialog.current || dialog.current.open) return
        if (held) dialog.current.showModal()
        else onClose()
      }}
      onPointerDown={event => {
        if (event.target !== dialog.current || held) return
        // The dialog's own padding is the sheet; only outside its box is beside it.
        const box = dialog.current.getBoundingClientRect()
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose()
      }}
    >
      <WindowBar over />
      <div>
        <div className="head">
          <h2>{title}</h2>
          <div>{aside}{!held && <IconButton icon="close" name={copy.close} onClick={onClose} />}</div>
        </div>
        {children}
      </div>
    </dialog>
  )
}
