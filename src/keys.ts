// The studio's keyboard shortcuts: which keys do what, how they are read from an event, and how they
// are written on the screen. One table, so a tooltip, the shortcuts sheet and the keys themselves agree.

export type Command =
  | 'open' | 'save' | 'export' | 'undo' | 'redo' | 'try' | 'remove' | 'all'
  | 'pick' | 'brush' | 'add' | 'joint' | 'fifth' | 'done' | 'leave'
  | 'left' | 'right' | 'both' | 'keys' | 'settings'
  | 'previous' | 'next' | 'erase' | 'smaller' | 'larger'
  | 'closer' | 'farther' | 'whole'
  | 'play' | 'split' | 'remark'
  | 'copy' | 'cut' | 'paste' | 'duplicate'
  | 'nudge'

/** What each command's keys are; `mod` is ⌘ on a Mac and Ctrl elsewhere. */
export const KEYS: Record<Exclude<Command, 'nudge'>, { key: string, mod?: true, shift?: true }> = {
  open: { key: 'o', mod: true },
  save: { key: 's', mod: true },
  export: { key: 'e', mod: true },
  undo: { key: 'z', mod: true },
  redo: { key: 'z', mod: true, shift: true },
  try: { key: 't', mod: true },
  remove: { key: 'Backspace' },
  all: { key: 'a', mod: true },
  pick: { key: '1' },
  brush: { key: '2' },
  add: { key: '3' },
  joint: { key: '4' },
  fifth: { key: '5' },
  done: { key: 'Enter' },
  leave: { key: 'Escape' },
  left: { key: '[', mod: true },
  right: { key: ']', mod: true },
  both: { key: '\\', mod: true },
  keys: { key: '/', mod: true },
  settings: { key: ',', mod: true },
  previous: { key: 'ArrowUp' },
  next: { key: 'ArrowDown' },
  erase: { key: 'x' },
  smaller: { key: '[' },
  larger: { key: ']' },
  closer: { key: '+', mod: true },
  farther: { key: '-', mod: true },
  whole: { key: '0', mod: true },
  play: { key: ' ' },
  split: { key: 's' },
  remark: { key: 'n' },
  copy: { key: 'c', mod: true },
  cut: { key: 'x', mod: true },
  paste: { key: 'v', mod: true },
  duplicate: { key: 'd', mod: true },
}

export interface KeyPress {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** How far (canvas pixels) an arrow key moves a piece: one, ten with Shift. Null for any other key. */
export function nudgeOf(press: KeyPress): [number, number] | null {
  const way = ARROWS[press.key]
  if (!way || press.metaKey || press.ctrlKey || press.altKey) return null
  const far = press.shiftKey ? 10 : 1
  return [way[0] * far || 0, way[1] * far || 0]
}

/** The commands a key press may stand for: the page takes the one that means something now. */
export function commandsOf(press: KeyPress, mac: boolean): Command[] {
  if (press.altKey) return []
  const mod = mac ? press.metaKey : press.ctrlKey
  if (mac ? press.ctrlKey : press.metaKey) return []
  const key = press.key.length === 1 ? press.key.toLowerCase() : press.key
  const found = (Object.keys(KEYS) as Exclude<Command, 'nudge'>[]).filter(command => {
    const wanted = KEYS[command]
    return wanted.key === (key === 'Delete' ? 'Backspace' : key) && (wanted.mod ?? false) === mod && (wanted.shift ?? false) === press.shiftKey
  })
  // Windows also redoes with Ctrl+Y.
  if (!mac && mod && key === 'y' && !press.shiftKey) found.push('redo')
  // Where + is under Shift on some keyboards and not on others, and = is the same key on most.
  if (mod && (key === '+' ? press.shiftKey : key === '=')) found.push('closer')
  return nudgeOf(press) ? [...found, 'nudge'] : found
}

/** Whether a command's keys are plain ones (no ⌘), which typing in a field uses itself. */
export function isPlain(command: Command): boolean {
  return command === 'nudge' || !KEYS[command].mod
}

const NAMES: Record<string, string> = { Backspace: '⌫', Enter: '⏎', Escape: 'esc', ArrowUp: '↑', ArrowDown: '↓', ' ': 'Space' }

/** How a command's keys are written, each a key cap. */
export function keyCaps(command: Exclude<Command, 'nudge'>, mac: boolean): string[] {
  const { key, mod, shift } = KEYS[command]
  const name = NAMES[key] ?? key.toUpperCase()
  return mac
    ? [...(shift ? ['⇧'] : []), ...(mod ? ['⌘'] : []), name]
    : [...(mod ? ['Ctrl'] : []), ...(shift ? ['Shift'] : []), key === 'Backspace' ? 'Del' : key === 'Enter' ? 'Enter' : name]
}
