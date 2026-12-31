// What each move looks like, small: on the buttons that add one and on the timeline, the same.

import type { ReactNode } from 'react'
import { Drawing, Icon } from '../Icon'
import { ownId } from '../livliv/toggles'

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
/** Her upper body, `by` as large, with what goes on about it. */
const about = (x: number, y: number, by: number, marks: string) => <><g transform={`translate(${x} ${y}) scale(${by})`} strokeWidth={2 / by * 0.95}>{BODY}</g><path d={marks} /></>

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
  beat: moved('M17.5 21v-7.500M15 16l2.500-2.500L20 16M16 9.500h.01M19 9.500h.01'),
  shrug: <><circle cx="12" cy="7.500" r="3" /><path d="M6 21v-5.500a6 6 0 0112 0V21M3.500 14V9M1.500 11l2-2 2 2M20.500 14V9M18.500 11l2-2 2 2" /></>,
  sigh: <><g transform="translate(-4 1.500) scale(0.9)" strokeWidth="2.2">{BODY}</g><path d="M15.500 7h4a2 2 0 10-1.900-2.600M15.500 10.500h5.500" /></>,
  bounce: <><g transform="translate(3 -1.200) scale(0.75)" strokeWidth="2.600">{BODY}</g><path d="M4 17c2.500 5 13.500 5 16 0M4 17l-.300 3.300M20 17l.300 3.300" /></>,
  startle: <><g transform="translate(2.900 4.500) scale(0.76)" strokeWidth="2.600">{BODY}</g><path d="M12 1.500v2.500M5.500 3.500l1.600 2.100M18.500 3.500l-1.600 2.100" /></>,
  sway: <><g transform="translate(3 -2.4) scale(0.75)" strokeWidth="2.4">{BODY}</g><path d="M4 19c4.5 3 11.5 3 16 0M4 19l.3 3.400M4 19l3.4-.3M20 19l-.3 3.400M20 19l-3.4-.3" /></>,
  // LivLiv's own (../livliv/acts.ts).
  'perk': about(3, 5, 0.75, 'M5.500 4.300l2.200-2.200 2.200 2.200M14.100 4.300l2.200-2.200 2.200 2.200'),
  'lean-in': <>{tilted(14)}<path d="M11.500 8.500v.01M15.500 9.500v.01" /></>,
  'fidget': moved('M16.500 7c1.700 1.700 1.700 3.300 0 5s-1.700 3.300 0 5M20.500 7c1.700 1.700 1.700 3.300 0 5s-1.700 3.300 0 5'),
  'turn-away': face(<path d="M14 9.500v.01M18 9.500v.01M14.500 15h3" />),
  'look-away': face(<path d="M7.500 9.500h3.500M13.500 9.500h3.500M10.500 11.200v.01M16.500 11.200v.01M10 15.500h4" />),
  'blinks': <path d="M2.500 6.500c2.500 2.700 5.500 2.700 8 0M13.500 6.500c2.500 2.700 5.500 2.700 8 0M2.500 14.500c2.500 2.700 5.500 2.700 8 0M13.500 14.500c2.500 2.700 5.500 2.700 8 0M6.500 8.700v2M17.500 8.700v2M6.500 16.700v2M17.500 16.700v2" />,
  'droop': <><circle cx="9.500" cy="10.500" r="3" /><path d="M3 21v-1.500c0-4.500 13-4.500 13 0V21M20 4v7M17.500 8.700L20 11l2.500-2.300" /></>,
  'cast-down': face(<path d="M7 8.500l3.500-.8M17 8.500l-3.500-.8M7 12.500c.8 1.300 2.700 1.300 3.500 0M13.500 12.500c.8 1.300 2.700 1.300 3.500 0M10.500 17h3" />),
  'huff': face(<path d="M5.500 8.500l2.500 1M12.500 8.500l-2.500 1M7 11.500v.01M11 11.500v.01M7.500 16c.8-1 2.200-1 3 0" />),
  'glare': face(<path d="M6.500 9l4 1.800M17.500 9l-4 1.800M8 13h2.500M13.500 13h2.500M10 17h4" />),
  'squint': face(<path d="M7 9.500h3.500M13.500 9.500h3.500M7.500 11.700h2.500M14 11.700h2.500M10 16h4" />),
  'skeptical': face(<path d="M7 7.300c1-1.200 2.600-1.200 3.500-.2M13.500 9.200h3.500M9 10.500v.01M14 11.500h2.500M10 16.200l4-1" />),
  'ponder': <><g transform="translate(-3 4) scale(0.82)" strokeWidth="2.300">{BODY}</g><path d="M14 8v.01M16.500 6v.01" /><circle cx="19.500" cy="3.700" r="1.700" /></>,
  'tremble': <>{BODY}<path d="M4 4L2.500 6 4 8l-1.500 2L4 12M20 4l1.500 2L20 8l1.500 2L20 12" /></>,
  'bow': <><circle cx="6" cy="10.500" r="3" /><path d="M10 7c5-1 8.500 1.800 8.500 6.500V21M12.500 21v-7" /></>,
  'giggle': face(<path d="M7 10.500c.8-1.500 2.700-1.500 3.500 0M13.500 10.500c.8-1.500 2.700-1.500 3.500 0M9 14.500c.8 1.500 2.200 1.500 3 0 .8 1.500 2.200 1.500 3 0" />),
  'come-closer': about(3.600, 3.600, 0.7, 'M4.500 8.900L1.400 12l3.100 3.100M19.500 8.900l3.100 3.100-3.100 3.100'),
  'step-back': about(3.600, 3.600, 0.7, 'M1.400 8.900L4.500 12l-3.100 3.100M22.600 8.900L19.500 12l3.100 3.100'),
  'gasp': face(<><path d="M7.200 7.500c.8-1 2-1 2.800-.3M16.800 7.500c-.8-1-2-1-2.800-.3M9 11v.01M15 11v.01" /><circle cx="12" cy="16" r="1.400" /></>),
  'flinch': <><g transform="translate(5.500 3.500) scale(0.78) rotate(12 12 21)" strokeWidth="2.500">{BODY}</g><path d="M2 12h3M3.500 5.500L6 7.300M8.500 2l1.200 2.700" /></>,
  'hop': about(4, -0.5, 0.67, 'M5 21.500h14M8.500 18.500v-2M15.500 18.500v-2'),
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
  content: face(<path d="M7 10.500c.8-1.500 2.700-1.500 3.500 0M13.500 10.500c.8-1.500 2.700-1.500 3.500 0M9 14.500c1.200 1.700 4.800 1.700 6 0" />),
  tender: face(<path d="M7.500 9.800c.7-.6 1.800-.6 2.500 0M14 9.800c.7-.6 1.800-.6 2.500 0M9 14.500c1.200 1.700 4.800 1.700 6 0M9 11.300v.01M15 11.300v.01" />),
  smug: face(<path d="M7.500 10h2.500M14 10h2.500M10 15.500c2 .8 4 .2 5.500-1.700" />),
  teasing: face(<path d="M7.500 8.500l2.500 1M16.500 8l-2.500 1.500M9 11.500v.01M15 11.500v.01M8.500 14c1.500 2.700 5.500 2.700 7 0z" />),
  shy: face(<path d="M9 10.500v.01M15 10.500v.01M10.500 15.500c1-.8 2 .8 3 0M6 13.500l1.200-1.800M16.800 13.500l1.200-1.800" />),
  amazed: face(<><circle cx="9" cy="9.500" r="1.300" /><circle cx="15" cy="9.500" r="1.300" /><ellipse cx="12" cy="15.500" rx="1.500" ry="1.900" /></>),
  dreamy: face(<path d="M9 8.500v.01M15 8.500v.01M7.500 11h3M13.500 11h3M10.500 15.500h2.500" />),
  downcast: face(<path d="M7 9.500l3.500 1M17 9.500l-3.500 1M9 12v.01M15 12v.01M10 16h4" />),
  focused: face(<path d="M7.500 8.500l3 .8M16.500 8.500l-3 .8M9 11.500v.01M15 11.500v.01M10 15.500h4" />),
  drowsy: face(<><path d="M7 9.500h3.500M13.500 9.500h3.500M9 11v.01M15 11v.01" /><ellipse cx="12" cy="15.500" rx="1.600" ry="1" /></>),
  worried: face(<path d="M7.500 9l2.800-1.200M16.500 9l-2.800-1.200M9 11.500v.01M15 11.500v.01M9 15.800c1-1 2 .8 3 0s2-.8 3 0" />),
  pout: face(<path d="M7.500 8.500l3 1.200M16.500 8.500l-3 1.200M9 11.500v.01M15 11.500v.01M10.500 16l1.500-1.300 1.500 1.300" />),
  humming: face(<path d="M7 10.500c.8-1.500 2.700-1.500 3.500 0M13.500 10.500c.8-1.500 2.700-1.500 3.500 0M11 15.500a1 .8 0 002 0a1 .8 0 00-2 0" />),
  puzzled: face(<path d="M7.500 9h2.500M14 7.800l2.500-.8M9 11.500v.01M15 10.500v.01M10 16l4-.8" />),
  sleepy: face(<><path d="M7 10c.8 1.3 2.7 1.3 3.5 0M13.500 10c.8 1.3 2.7 1.3 3.5 0" /><circle cx="12" cy="15.500" r="1.400" /></>),
  excited: face(<path d="M9 8v3M7.500 9.500h3M15 8v3M13.500 9.500h3M8.500 14h7c-.3 4-6.700 4-7 0z" />),
  blushing: face(<path d="M9 9v.01M15 9v.01M10 16c1.300-1 2.700-1 4 0M5.800 13.800l1.200-2M7.900 13.800l1.200-2M14.900 13.800l1.200-2M17 13.800l1.200-2" />),
  furious: face(<path d="M7 8l3.500 2.200M17 8l-3.500 2.200M9 12v.01M15 12v.01M8.500 17c0-3 7-3 7 0z" />),
  speechless: face(<path d="M7.500 10.500h2.500M14 10.500h2.500M9.500 15.500h5M18 5.500c1.300 1.800 1.300 3 0 3s-1.300-1.200 0-3z" />),
  maniac: face(<><circle cx="9" cy="9.500" r="1.800" /><circle cx="15" cy="9.500" r="1.800" /><path d="M7 13.500c1 5.500 9 5.500 10 0zM9 9.500v.01M15 9.500v.01" /></>),
  silly: face(<><circle cx="8.700" cy="10" r="2" /><circle cx="15.300" cy="10" r="2" /><path d="M9.300 10.700v.01M14.700 9.300v.01M9 15c.8 1.500 2.200 1.500 3 0 .8 1.500 2.200 1.500 3 0" /></>),
  lovestruck: face(<path d="M9 11.800L7.300 10a1.050 1.050 0 011.700-1.200 1.050 1.050 0 011.700 1.200zM15 11.800L13.300 10a1.050 1.050 0 011.700-1.200 1.050 1.050 0 011.700 1.200zM9.500 15c.5 2.500 4.500 2.500 5 0z" />),
  thinking: face(<path d="M7.500 8l3-.7M14 7.800h2.500M10 9.800v.01M16 9.800v.01M10 15.500h3.500" />),
  shock: face(<><path d="M7.500 7l3-.7M16.500 7l-3-.7M9 10v.01M15 10v.01" /><ellipse cx="12" cy="15.300" rx="2.600" ry="2" /></>),
  deadpan: face(<path d="M7.500 10h2.500M14 10h2.500M9.500 15.500h5" />),
  'half-lidded': face(<path d="M7.500 10h2.500M14 10h2.500M9 11.500v.01M15 11.500v.01M9 14.500h6c-.3 2.700-5.700 2.700-6 0z" />),
  squeeze: face(<path d="M7 8.500l3 1.700-3 1.700M17 8.500l-3 1.700 3 1.700M9 14.500c1.200 1.700 4.800 1.700 6 0" />),
  dizzy: face(<><path d="M7.300 8.500l3 3M10.300 8.500l-3 3M13.700 8.500l3 3M16.700 8.500l-3 3" /><ellipse cx="12" cy="15.700" rx="1.800" ry="1.300" /></>),
  cry: face(<path d="M7 10c.8 1.3 2.7 1.3 3.5 0M13.500 10c.8 1.3 2.7 1.3 3.5 0M8 12.500v3.500M16 12.500v3.500M10.300 16.500c.9-1.200 2.500-1.200 3.400 0" />),
  'winking-left': face(<path d="M7 10c.8-1.300 2.700-1.300 3.500 0M15 9.500v.01M8.500 13.500h7c-.3 4-6.700 4-7 0z" />),
  'winking-right': face(<path d="M13.500 10c.8-1.300 2.700-1.300 3.500 0M9 9.500v.01M8.500 13.500h7c-.3 4-6.700 4-7 0z" />),
  // The signs beside her head.
  notes: <><path d="M9 17.500V5.500l10-2v12" /><circle cx="6.500" cy="17.500" r="2.500" /><circle cx="16.500" cy="15.500" r="2.500" /></>,
  question: <path d="M8 8.500a4 4 0 118 0c0 2.700-4 3.200-4 6M12 19v.01" />,
  sleep: <path d="M4 11h6l-6 8h6M14 4h6l-6 7.500h6" />,
  sparkle: <path d="M10 4.500c.6 4.200 2.300 5.900 6.500 6.500-4.200.6-5.900 2.300-6.500 6.500-.6-4.200-2.300-5.900-6.500-6.500 4.200-.6 5.900-2.300 6.500-6.500zM18.500 15.500v4M16.500 17.500h4" />,
  flush: <path d="M3.500 15l2-5M6.500 15l2-5M15.500 15l2-5M18.500 15l2-5" />,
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
  if (part === 'toggle') return <Icon name="kind" size={size} />
  // A light is told by its colour.
  if (part === 'light') return <i className={`light-dot ${kind}`} style={{ width: size - 4, height: size - 4 }} aria-hidden />
  const own = ownId(kind)
  if (own !== null) {
    const known = DRAWN[own]
    return known ? <Drawing size={size}>{known}</Drawing> : <Icon name="face" size={size} />
  }
  const drawn = DRAWN[part === 'gaze' && (kind === 'up' || kind === 'down') ? `gaze-${kind}` : kind]
  return drawn ? <Drawing size={size}>{drawn}</Drawing> : null
}
