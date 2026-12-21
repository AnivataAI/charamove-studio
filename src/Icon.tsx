// The studio's icons: one size, one line. Only where a word would not fit or is there beside it.

const PATHS = {
  pick: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  brush: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.4 7.9L20 18M8.4 16.1L20 6" /></>,
  add: <path d="M12 5v14M5 12h14" />,
  joint: <><circle cx="7" cy="17" r="3" /><path d="M7 14V3M10 17h11M12 5a8 8 0 017 7" /></>,
  left: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>,
  right: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  undo: <path d="M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3" />,
  redo: <path d="M16 5l4 4-4 4M20 9H10a6 6 0 000 12h3" />,
}

export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }}>
      {PATHS[name]}
    </svg>
  )
}
