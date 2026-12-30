// What was just done, or went wrong: said over the figure or the film. What is done goes by itself once
// there was time to read it; what went wrong is there until it is closed.

import type { ReactNode } from 'react'
import type { Message } from './saying'
import { useEffect, useRef, useState } from 'react'
import { IconButton } from './controls'
import { copy } from './copy'
import { Passing, useRows } from './motion'
import { readingTime } from './saying'

export function Messages({ messages, shown, onGone, children }: {
  messages: readonly Message[]
  /** Not while the other workspace is: what is said there is not seen yet. */
  shown: boolean
  onGone: (message: Message) => void
  /** Said before them, for as long as it is so. */
  children?: ReactNode
}) {
  /** Pointed at, or its button in focus: being read. */
  const [read, setRead] = useState(false)
  // One gone from under the pointer or the focus, nothing says it left.
  useEffect(() => setRead(false), [messages])
  const all = useRef<HTMLDivElement>(null)
  useRows(all)
  return (
    <div ref={all} className="messages" role="status" onPointerMove={() => setRead(true)} onPointerLeave={event => setRead(event.currentTarget.contains(document.activeElement))} onFocus={() => setRead(true)} onBlur={() => setRead(false)}>
      {children}
      {messages.map(message => <Said key={message.text} message={message} waits={!shown || read} onGone={onGone} />)}
    </div>
  )
}

function Said({ message, waits, onGone }: { message: Message, waits: boolean, onGone: (message: Message) => void }) {
  const gone = useRef(onGone)
  gone.current = onGone
  useEffect(() => {
    const time = readingTime(message)
    if (time === null || waits) return
    let timer = 0
    // Said to nobody while they are away: it goes only after they are back at the window.
    const begin = () => { timer ||= window.setTimeout(() => gone.current(message), time) }
    const signs = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const
    for (const sign of signs) window.addEventListener(sign, begin, { capture: true, passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const sign of signs) window.removeEventListener(sign, begin, { capture: true })
    }
  }, [message, waits])
  return (
    <Passing className={message.bad ? 'float message bad' : message.good ? 'float message good' : 'float message'}>
      <span>{message.text}</span>
      <IconButton icon="close" name={copy.close} onClick={() => onGone(message)} />
    </Passing>
  )
}
