// Light or dark: as the system is, or as chosen in the settings. The page goes by `data-look` on its root
// (studio.css); the window's own frame and dialogs are told too.

import { getCurrentWindow } from '@tauri-apps/api/window'
import { fadeInto } from './motion'
import { desktop } from './system'

export type Appearance = 'light' | 'dark'
const KEPT = 'studio-appearance'
const system = matchMedia('(prefers-color-scheme: dark)')

function kept(): Appearance | null {
  try {
    const kept = localStorage.getItem(KEPT)
    return kept === 'light' || kept === 'dark' ? kept : null
  } catch {
    return null
  }
}

/** The one chosen; null follows the system. */
let chosen = kept()
const told = new Set<() => void>()

export const appearanceChosen = () => chosen
export const appearance = (): Appearance => chosen ?? (system.matches ? 'dark' : 'light')

export function onAppearance(tell: () => void): () => void {
  told.add(tell)
  return () => { told.delete(tell) }
}

/** The look the page has, or is fading to. */
let going = appearance()

function mark() {
  document.documentElement.dataset.look = appearance()
  for (const tell of told) tell()
}

/** Fades only to another look: telling the window its own makes the system's change as well, and a second fade
    would cut the first one short. */
function turn() {
  const next = appearance()
  if (next === going) return mark()
  going = next
  fadeInto(mark)
}

function tellWindow() {
  if (desktop) getCurrentWindow().setTheme(chosen).catch(console.error)
}

export function chooseAppearance(next: Appearance | null): void {
  chosen = next
  try {
    if (next) localStorage.setItem(KEPT, next)
    else localStorage.removeItem(KEPT)
  } catch {
    // Storage full or off: it is of this time only.
  }
  turn()
  tellWindow()
}

system.addEventListener('change', () => { if (appearance() !== going) turn() })
mark()
if (chosen) tellWindow()
