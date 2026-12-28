// What each move looks like, small: on the buttons that add one and on the timeline, the same.

import type { ReactNode } from 'react'
import { Drawing, Icon } from '../Icon'

const ARROW = 'M12 20V4M5.5 10.5L12 4l6.5 6.5'
const BOTH = 'M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5'
const turned = (path: string, by: number) => <path d={path} transform={`rotate(${by} 12 12)`} />
/** Her head on her shoulders, the head tilted. */
const tilted = (by: number) => <><ellipse cx="12" cy="8.5" rx="4.6" ry="6" transform={`rotate(${by} 12 16)`} /><path d="M4 21.5c2-4 14-4 16 0" /></>
const BODY = <><circle cx="12" cy="6" r="3" /><path d="M6 21v-3a6 6 0 0112 0v3" /></>
/** Her upper body, small, with what it does beside it. */
const moved = (beside: string) => <><g transform="translate(-4.5 0)">{BODY}</g><path d={beside} /></>
/** Them, small, and beside them which way they come or go. */
const passes = (x: number, y: number, way: string) => <><g transform={`translate(${x} ${y}) scale(0.7)`} strokeWidth="2.5">{BODY}</g><path d={way} /></>
const face = (features: ReactNode) => <><circle cx="12" cy="12" r="9" />{features}</>
const eye = (x: number, y: number) => <><path d="M2 12c3-4.7 6.3-7 10-7s7 2.3 10 7c-3 4.7-6.3 7-10 7s-7-2.3-10-7z" /><circle cx={x} cy={y} r="2.6" fill="currentColor" stroke="none" /></>
const EYES = 'M9 9.5v.01M15 9.5v.01'

const DRAWN: Record<string, ReactNode> = {
  'turn-left': turned(ARROW, -90), 'turn-right': turned(ARROW, 90), up: turned(ARROW, 0), down: turned(ARROW, 180),
  'up-left': turned(ARROW, -45), 'up-right': turned(ARROW, 45), 'down-left': turned(ARROW, -135), 'down-right': turned(ARROW, 135),
  'tilt-left': tilted(-24), 'tilt-right': tilted(24), nod: turned(BOTH, 0), shake: turned(BOTH, 90),
  'lean-left': <g transform="rotate(-20 12 21)">{BODY}</g>, 'lean-right': <g transform="rotate(20 12 21)">{BODY}</g>,
  // Nearer she is larger, farther smaller.
  'enter-cut': BODY, 'leave-cut': BODY,
  'enter-fade': <g strokeDasharray="2.2 2.6">{BODY}</g>, 'leave-fade': <g strokeDasharray="2.2 2.6">{BODY}</g>,
  'enter-left': passes(7.6, 3.6, 'M1.5 12h7M5.6 8.9L8.700 12l-3.100 3.1'), 'leave-left': passes(7.6, 3.6, 'M8.700 12h-7M4.6 8.9L1.500 12l3.100 3.1'),
  'enter-right': passes(-0.4, 3.6, 'M22.500 12h-7M18.400 8.9L15.300 12l3.100 3.1'), 'leave-right': passes(-0.4, 3.6, 'M15.300 12h7M19.400 8.9L22.500 12l-3.100 3.1'),
  'enter-below': passes(3.6, -0.6, 'M12 22.500v-6M9.200 18.900l2.800-2.800 2.800 2.800'), 'leave-below': passes(3.6, -0.6, 'M12 16.500v6M9.200 19.900l2.800 2.800 2.800-2.800'),
  'enter-above': passes(3.6, 7.8, 'M12 1.500v6M9.200 4.900L12 7.700l2.800-2.800'), 'leave-above': passes(3.6, 7.8, 'M12 7.700v-6M9.200 4.300L12 1.500l2.800 2.800'),
  'enter-pop': passes(3.6, 4.4, 'M6 6L2.500 2.500M18 6l3.500-3.500M4 13H1M20 13h3'), 'leave-pop': passes(3.6, 4.4, 'M2.500 2.500L6 6M3.400 6H6V3.400M21.500 2.500L18 6M20.600 6H18V3.400'),
  forward: <><circle cx="12" cy="8" r="4.6" /><path d="M2.5 21.5a9.5 7 0 0119 0" /></>,
  back: <><path d="M3 8V3h5M21 8V3h-5M3 16v5h5M21 16v5h-5" /><g transform="translate(4.8 4.8) scale(0.6)" strokeWidth="2.8">{BODY}</g></>,
  rise: moved('M19 20V6M15.8 9.2L19 6l3.2 3.2'), sink: moved('M19 6v14M15.8 16.8L19 20l3.2-3.2'),
  sway: <><g transform="translate(3 -2.4) scale(0.75)" strokeWidth="2.4">{BODY}</g><path d="M4 19c4.5 3 11.5 3 16 0M4 19l.3 3.400M4 19l3.4-.3M20 19l-.3 3.400M20 19l-3.4-.3" /></>,
  smile: face(<path d={`M8 14c1.5 3 6.5 3 8 0${EYES}`} />),
  beam: face(<path d="M7 10.500c.8-1.500 2.700-1.500 3.500 0M13.500 10.500c.8-1.500 2.700-1.500 3.500 0M8 14c1.5 3 6.5 3 8 0" />),
  laugh: face(<path d="M7 10.500c.8-1.500 2.700-1.500 3.500 0M13.500 10.500c.8-1.500 2.700-1.500 3.500 0M8 13.500h8c-.3 5-7.700 5-8 0z" />),
  angry: face(<path d="M7.5 8l3 1.700M16.5 8l-3 1.700M9 11.500v.01M15 11.500v.01M8.5 16.500c1.7-1.7 5.3-1.7 7 0" />),
  sad: face(<path d="M7.5 9.200l2.8-1.400M16.5 9.200l-2.8-1.400M9 11.500v.01M15 11.500v.01M9 16.500c1.3-1.5 4.7-1.5 6 0" />),
  surprised: face(<><path d="M9 9v.01M15 9v.01" /><ellipse cx="12" cy="15" rx="2" ry="2.6" /></>),
  blush: face(<path d="M10 15.500c.9 1.2 3.1 1.2 4 0M9 8.500v.01M15 8.500v.01M6.2 13.800l1.3-2M8.3 13.800l1.3-2M14.4 13.800l1.3-2M16.5 13.800l1.3-2" />),
  shut: face(<path d="M7 10c.8 1.3 2.7 1.3 3.5 0M13.5 10c.8 1.3 2.7 1.3 3.5 0M9.5 15.500c1.3.9 3.7.9 5 0" />),
  'wink-left': face(<path d="M7 9.500c.8 1.300 2.700 1.300 3.500 0M15 9v.01M8 14c1.5 3 6.5 3 8 0" />), 'wink-right': face(<path d="M13.500 9.500c.8 1.300 2.700 1.300 3.500 0M9 9v.01M8 14c1.5 3 6.5 3 8 0" />),
  'brow-left': face(<path d="M7 7.200c1-1.400 2.600-1.400 3.500-.4M13.500 9h3M9 11.500v.01M15 11.500v.01M9 16h6" />), 'brow-right': face(<path d="M17 7.200c-1-1.400-2.600-1.400-3.500-.4M10.500 9h-3M9 11.500v.01M15 11.500v.01M9 16h6" />),
  blink: <path d="M2.5 9c3 4 6 6 9.5 6s6.5-2 9.5-6M12 15v3.500M6.5 13.300l-1.8 3M17.5 13.300l1.8 3" />,
  open: <><path d="M2.5 13.500c3-4.500 6-6.500 9.500-6.500s6.500 2 9.500 6.500c-3 4-6 5.500-9.500 5.500s-6.500-1.500-9.500-5.500z" /><circle cx="12" cy="13" r="2.6" /><path d="M12 4V2M6 5.500l-1-1.800M18 5.500l1-1.800" /></>,
  left: eye(8, 12), right: eye(16, 12), 'gaze-up': eye(12, 9), 'gaze-down': eye(12, 15),
  wave: <><path d="M16 11.500V7.200a1.7 1.7 0 00-3.4 0M12.6 10.500V5.700a1.7 1.7 0 00-3.4 0v1.700M9.2 11V7.500a1.7 1.7 0 00-3.4 0v6.700M16 9a1.7 1.7 0 113.4 0v5a6.8 6.8 0 01-6.8 6.800h-1.7" transform="translate(-1 1.5)" /><path d="M18.5 2.500c1.7.8 2.8 1.9 3.5 3.500M2 18c.6 1.7 1.7 2.9 3.3 3.7" /></>,
  // Lucide's pointer (../Icon.tsx says under which licence).
  point: <path d="M22 14a8 8 0 01-8 8M18 11v-1a2 2 0 00-4 0M14 10V9a2 2 0 00-4 0v1M10 9.500V4a2 2 0 00-4 0v10M18 11a2 2 0 114 0v3a8 8 0 01-8 8h-2c-2.8 0-4.5-.86-5.99-2.340l-3.6-3.600a2 2 0 012.83-2.820L7 15" />,
  chest: <><circle cx="12" cy="5.5" r="3" /><path d="M4.5 21.500V19a7.5 7.5 0 0115 0v2.500M4.5 20.500l7-3.500M11 15.300l2.8-.8M11.5 17l3 .2" /></>,
  chin: <><circle cx="12" cy="8.5" r="6" /><path d="M9.8 8v.01M14.2 8v.01M8 17.500c1-1.5 6.5-2.3 8.5-3.500M8 17.500l-3.5 4.500M12 16.300l-2 5.7" /></>,
}

/** A move's own picture; none for a mouth shape, whose name is its picture. */
export function MoveIcon({ part, kind, size = 18 }: { part: string | undefined, kind: string, size?: number }) {
  if (kind === 'wind') return <Icon name="wind" size={size} />
  if (kind === 'recorded') return <Icon name="performance" size={size} />
  // A light is told by its colour.
  if (part === 'light') return <i className={`light-dot ${kind}`} style={{ width: size - 4, height: size - 4 }} aria-hidden />
  const drawn = DRAWN[part === 'gaze' && (kind === 'up' || kind === 'down') ? `gaze-${kind}` : kind]
  return drawn ? <Drawing size={size}>{drawn}</Drawing> : null
}
