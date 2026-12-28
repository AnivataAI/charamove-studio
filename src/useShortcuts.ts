// Listens for the studio's shortcuts, leaving to a field or a button the keys that are its own.

import type { Command } from './keys'
import { useEffect, useRef } from 'react'
import { commandsOf, isPlain, KEYS } from './keys'
import { mac } from './system'

/** Commands that go on while the key is held. */
const REPEATS: readonly Command[] = ['undo', 'redo', 'previous', 'next', 'nudge', 'smaller', 'larger', 'closer', 'farther']

/** What is written on the page is copied by these where they mean nothing to the studio. */
const COPIES: readonly Command[] = ['copy', 'cut', 'paste']

/** Whether the control that has the keyboard uses this key itself. */
function isOwn(event: KeyboardEvent, command: Command): boolean {
  const target = event.target instanceof Element ? event.target : null
  const field = target?.closest('input, select, textarea')
  if (field) {
    const type = field instanceof HTMLInputElement ? field.type : field.tagName
    if (type === 'range') return command === 'nudge' || command === 'previous' || command === 'next'
    if (type === 'checkbox' || type === 'radio') return command === 'nudge' || command === 'previous' || command === 'next'
    // A colour well: Return opens it; nothing is typed there.
    if (type === 'color') return command === 'done'
    // A list: its own arrows, letters and Return; no undo of its own.
    if (field instanceof HTMLSelectElement) return isPlain(command)
    // Typing: its own letters, its own undo and all of what is typed; Return only in a box of several lines.
    if (command === 'done') return field instanceof HTMLTextAreaElement
    return isPlain(command) || command === 'undo' || command === 'redo' || command === 'all' || command === 'duplicate' || COPIES.includes(command)
  }
  const button = target?.closest('button')
  // Space presses a button only where the keyboard came to it: one that was clicked still has the focus on Windows.
  if (command === 'play') return button?.matches(':focus-visible') ?? false
  return command === 'done' && button !== null && button !== undefined
}

/** Tells `run` each command its keys are pressed for, until one is taken (true); nothing while `on` is false. */
export function useShortcuts(run: (command: Command, event: KeyboardEvent) => boolean, on: boolean) {
  const latest = useRef({ run, on })
  latest.current = { run, on }
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (!latest.current.on) return
      // Return while a word is being chosen in an input method is the input method's.
      if (event.isComposing || event.keyCode === 229) return
      const commands = commandsOf(event, mac)
      if (commands.includes('leave') && event.target instanceof HTMLElement && event.target.matches('input, select, textarea')) return event.target.blur()
      const usable = commands.filter(command => !isOwn(event, command))
      const taken = usable.some(command => (event.repeat && !REPEATS.includes(command) ? true : latest.current.run(command, event)))
      // ⌘S, ⌘T and the like are the studio's even when there is nothing to do: not the web view's.
      if (taken || usable.some(command => command !== 'nudge' && KEYS[command].mod && !COPIES.includes(command))) event.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
}
