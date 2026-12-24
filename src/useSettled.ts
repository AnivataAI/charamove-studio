// A value once it has stopped changing: for work that takes longer than a slider's step.

import { useEffect, useState } from 'react'

/** While something over the figure is dragged, longer: what is made ready takes it out from under the pointer. */
const dragging = () => document.querySelector('.stage-overlay :active') !== null

/** `of`: what it is a value of; another one's is taken at once. */
export function useSettled<T>(value: T, wait: number, of: unknown): T {
  const [settled, setSettled] = useState({ value, of })
  useEffect(() => {
    let timer = 0
    const settle = () => { timer = window.setTimeout(() => (dragging() ? settle() : setSettled({ value, of })), wait) }
    settle()
    return () => clearTimeout(timer)
  }, [value, wait, of])
  return settled.of === of ? settled.value : value
}
