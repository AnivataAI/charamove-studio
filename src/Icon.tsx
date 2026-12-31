// The studio's icons: one line, on a square of 24. Only where a word would not fit or is there beside or
// under it.

/*!
 * The hand, wind, colour, redraw, arm, source and moves icons are from Lucide (https://lucide.dev), ISC License.
 * Copyright (c) Lucide Contributors.
 * Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is
 * hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE
 * INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE,
 * DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN
 * CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */

import type { ReactNode } from 'react'

const PATHS = {
  pick: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  brush: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.4 7.9L20 18M8.4 16.1L20 6" /></>,
  add: <path d="M12 5v14M5 12h14" />,
  less: <path d="M5 12h14" />,
  fetch: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  joint: <><circle cx="7" cy="17" r="3" /><path d="M7 14V3M10 17h11M12 5a8 8 0 017 7" /></>,
  before: <path d="M14.5 6l-6 6 6 6" />,
  after: <path d="M9.5 6l6 6-6 6" />,
  left: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>,
  right: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></>,
  more: <path d="M5 12v.01M12 12v.01M19 12v.01" strokeWidth="2.6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  history: <path d="M3.5 12a8.5 8.5 0 108.5-8.5A8.5 8.5 0 005.6 6.4L3.5 8.5M3.5 3.5v5h5M12 7.5V12l3.2 2" />,
  // A place marked, and what is said of it.
  remark: <path d="M19 4H5a2 2 0 00-2 2v9a2 2 0 002 2h2.5v3.5L12 17h7a2 2 0 002-2V6a2 2 0 00-2-2zM8 9h8M8 12.5h5" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-2.8 1.17V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-2.9-1.08l-.06.06a2 2 0 11-2.83-2.83l.06-.06A1.65 1.65 0 003.09 14H3a2 2 0 110-4h.09a1.65 1.65 0 001.08-2.9l-.06-.06a2 2 0 112.83-2.83l.06.06A1.65 1.65 0 0010 3.09V3a2 2 0 114 0v.09a1.65 1.65 0 002.9 1.08l.06-.06a2 2 0 112.83 2.83l-.06.06A1.65 1.65 0 0020.91 10H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" /></>,
  undo: <path d="M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3" />,
  redo: <path d="M16 5l4 4-4 4M20 9H10a6 6 0 000 12h3" />,
  // What she is looked at with.
  head: <><circle cx="12" cy="8.5" r="5.5" /><path d="M3 17c4.5 4.5 13.5 4.5 18 0M21 17l-.4 4M21 17l-4 .4" /></>,
  hand: <path d="M18 11V6a2 2 0 00-4 0M14 10V4a2 2 0 00-4 0v2M10 10.5V6a2 2 0 00-4 0v8M18 8a2 2 0 114 0v6a8 8 0 01-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 012.83-2.82L7 15" />,
  performance: <path d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" />,
  face: <><circle cx="12" cy="12" r="9" /><path d="M8 14c1.5 3 6.5 3 8 0M9 9v.01M15 9v.01" /></>,
  mouth: <path d="M2.5 12c3-4 6-5.5 9.5-3.5 3.5-2 6.5-.5 9.5 3.5-3 4.5-6 6-9.5 6s-6.5-1.5-9.5-6zM7 12c3 1.8 7 1.8 10 0" />,
  fine: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1.5 14h5M9.500 8h5M17.500 16h5" />,
  dark: <path d="M20.5 14.2A8.5 8.5 0 119.8 3.5a6.8 6.8 0 0010.7 10.7z" />,
  either: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 010 17z" fill="currentColor" /></>,
  light: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></>,
  wind: <path d="M17.7 7.7a2.5 2.5 0 111.8 4.3H2M9.6 4.6A2 2 0 1111 8H2M12.6 19.4A2 2 0 1014 16H2" />,
  shake: <><circle cx="12" cy="6" r="2.5" /><path d="M12 8.5v6M12 14.5l-3 6M12 14.5l3 6M5 8l-3 3.5L5 15M19 8l3 3.5-3 3.5" /></>,
  tour: <path d="M3 5h12M3 11h7M3 17h7M14 11l7 4.5-7 4.5z" />,
  rest: <path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7L4 9M4 4v5h5" />,
  // What the animation's panel shows.
  source: <path d="M20 20a2 2 0 002-2V8a2 2 0 00-2-2h-7.9a2 2 0 01-1.69-.9L9.6 3.9A2 2 0 007.93 3H4a2 2 0 00-2 2v13a2 2 0 002 2z" />,
  moves: <><circle cx="12" cy="4.5" r="1.8" /><path d="M9 20.5l3-6.5 3 6.5M5.5 8.5l6.5 2 6.5-2M12 10.5V14" /></>,
  ready: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  // The timeline.
  play: <path d="M7 4.5v15l12-7.5z" />,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="2.6" />,
  toStart: <path d="M6 5v14M19 5.5v13L9 12z" />,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7.5a4 4 0 018 0V11" /></>,
  unlock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7.5a4 4 0 017.7-1.5" /></>,
  // Where on the picture.
  aim: <><circle cx="12" cy="12" r="6" /><path d="M12 3v5M12 16v5M3 12h5M16 12h5" /></>,
  // Something set at a moment, or not there.
  key: <path d="M12 4.500l7.500 7.500-7.500 7.500L4.500 12z" />,
  keySet: <path d="M12 4.500l7.500 7.500-7.500 7.500L4.500 12z" fill="currentColor" />,
  // A new name for a thing.
  rename: <path d="M4 20l1-4.5L16.2 4.3a1.8 1.8 0 012.5 0l1 1a1.8 1.8 0 010 2.5L8.5 19 4 20zM14 6.5l3.5 3.5" />,
  // The film's picture.
  frame: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 9h3M7 9v3M17 15h-3M17 15v-3" /></>,
  wide: <rect x="2.5" y="6.5" width="19" height="11" rx="2" />,
  tall: <rect x="6.5" y="2.5" width="11" height="19" rx="2" />,
  square: <rect x="4.5" y="4.5" width="15" height="15" rx="2" />,
  rate: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7.5 4v16M16.5 4v16M3 9.300h4.500M3 14.700h4.500M16.5 9.300H21M16.5 14.700H21" /></>,
  length: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
  camera: <><rect x="2" y="6" width="13.5" height="12" rx="2" /><path d="M15.500 10.800L22 7v10l-6.500-3.800" /></>,
  voice: <><rect x="9" y="2.5" width="6" height="11.5" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3.5" /></>,
  effect: <path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4.200 4.200 0 010 6M18 6.500a7.700 7.700 0 010 11" />,
  music: <><circle cx="6.5" cy="18" r="3" /><circle cx="17.5" cy="16" r="3" /><path d="M9.5 18V6l11-2.500V16" /></>,
  caption: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 11.5h10M7 15h4M14 15h3" /></>,
  metronome: <><path d="M9 3h6l4 18H5zM6.5 14.500h11M12 14.500l6-9.500" /></>,
  picture: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="M3.5 17.500l5-4.5 3.5 3 3.5-3.5 5 5" /></>,
  gaze: <><path d="M2 12c3-4.7 6.3-7 10-7s7 2.3 10 7c-3 4.7-6.3 7-10 7s-7-2.3-10-7z" /><circle cx="12" cy="12" r="3" /></>,
  unseen: <path d="M9.9 5.3A9.6 9.6 0 0112 5c3.7 0 7 2.3 10 7a19 19 0 01-2.4 3M6.3 6.7A17 17 0 002 12c3 4.7 6.3 7 10 7a9.7 9.7 0 005.3-1.6M9.9 9.9a3 3 0 004.2 4.2M3.500 3.500l17 17" />,
  body: <><circle cx="12" cy="5" r="3" /><path d="M5 21v-3a7 7 0 0114 0v3" /></>,
  // What is changed of a piece.
  colour: <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 011.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2zM13.5 6.5v.01M17.5 10.5v.01M8.5 7.5v.01M6.5 12.5v.01" />,
  motion: <><path d="M4 3h16M12 3l4 10.5" /><circle cx="17.2" cy="17" r="3.5" /></>,
  order: <path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5" />,
  redraw: <path d="M18.37 2.63L14 7l-1.59-1.59a2 2 0 00-2.82 0L8 7l9 9 1.59-1.59a2 2 0 000-2.82L17 10l4.37-4.37a2.12 2.12 0 10-3-3zM9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7" />,
  takeOut: <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />,
  putIn: <path d="M12 15V3M7 8l5-5 5 5M4 20h16" />,
  arm: <path d="M12.409 13.017A5 5 0 0122 15c0 3.866-4 7-9 7-4.077 0-8.153-.82-10.371-2.462-.426-.316-.631-.832-.62-1.362C2.118 12.723 2.627 2 10 2a3 3 0 013 3 2 2 0 01-2 2c-1.105 0-1.64-.444-2-1M15 14a5 5 0 00-7.584 2" />,
  place: <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />,
  worn: <><path d="M12 21c-4-4.5-6.5-7.7-6.5-11a6.5 6.5 0 0113 0c0 3.3-2.5 6.5-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  kind: <path d="M3 4h8.5L21 13.5 13.5 21 3 11.5zM7.5 8.5v.01" />,
}

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 20 }: { name: IconName, size?: number }) {
  return <Drawing size={size}>{PATHS[name]}</Drawing>
}

/** One line, as every icon is drawn. */
export function Drawing({ size, children }: { size: number, children: ReactNode }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
      {children}
    </svg>
  )
}
