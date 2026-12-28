// Every shortcut, by what it is for.

import type { Command } from './keys'
import { Caps } from './controls'
import { words } from './animate/copy'
import { copy } from './copy'
import { Sheet } from './Sheet'
import { mac } from './system'

type Line = [string, Exclude<Command, 'nudge'>, Exclude<Command, 'nudge'>?] | [string, string[]]

const left = (): [string, Line[]][] => [
  [copy.keysFile, [[copy.openTip, 'open'], [copy.save, 'save'], [copy.exportShort, 'export']]],
  [copy.keysChange, [[copy.undo, 'undo'], [copy.redo, 'redo'], [copy.keyTry, 'try'], [copy.keyRemove, 'remove']]],
  [copy.keysView, [[copy.keyZoom, 'farther', 'closer'], [copy.zoomWhole, 'whole'], [copy.keyZoomHere, [mac ? '⌘' : 'Ctrl', copy.scroll]], [copy.keyPan, [copy.dragOrScroll]], [copy.keyPanTool, [copy.dragRight]], [copy.remarks, 'remark']]],
  [copy.keysPanels, [[copy.foldLeft, 'left'], [copy.foldRight, 'right'], [copy.keyBoth, 'both'], [copy.settings, 'settings']]],
]
const right = (): [string, Line[]][] => [
  [copy.tools, [[copy.pick, 'pick'], [copy.brush, 'brush'], [copy.add, 'add'], [copy.joint, 'joint'], [copy.keyDone, 'done'], [copy.keyLeave, 'leave']]],
  [copy.keysPick, [[copy.keyChoose, 'previous', 'next']]],
  [copy.keysAdd, [[copy.keyNudge, [copy.arrows]], [copy.keyNudgeFar, [mac ? '⇧' : 'Shift', copy.arrows]]]],
  [copy.keysBrush, [[copy.keyErase, 'erase'], [copy.keySize, 'smaller', 'larger']]],
  [copy.keysBones, [[copy.keyBoneDrop, 'remove']]],
]

/** Those of the animation workspace. */
const animatings = (): [string, Line[]][][] => [
  [
    [copy.keysFile, [[copy.exportShort, 'export']]],
    [copy.keysChange, [[copy.undo, 'undo'], [copy.redo, 'redo'], [words.copySome, 'copy'], [words.cutOut, 'cut'], [words.paste, 'paste'], [words.duplicate, 'duplicate'], [words.remove, 'remove'], [words.split, 'split'], [words.pickAll, 'all'], [copy.remarks, 'remark'], [copy.keyLeave, 'leave']]],
  ],
  [
    [words.timeline, [[`${words.play} / ${words.pause}`, 'play'], [words.keyStep, ['←', '→']], [words.keyStepFar, [mac ? '⇧' : 'Shift', '←', '→']], [words.zoomIn, [mac ? '⌘' : 'Ctrl', copy.scroll]], [words.pickSome, [words.dragEmpty]], [words.pickMore, ['Shift', words.click]], [words.pickTime, ['Shift', words.dragRuler]], [words.panAlong, ['Shift', copy.scroll]], [words.pan, [words.dragRight]]]],
    [copy.keysPanels, [[copy.keyTabs, ['1', '…', '5']], [copy.foldLeft, 'left'], [copy.foldRight, 'right'], [copy.keyBoth, 'both'], [copy.settings, 'settings']]],
  ],
]

function Column({ groups }: { groups: [string, Line[]][] }) {
  return (
    <div>
      {groups.map(([name, lines]) => (
        <section key={name}>
          <h3 className="hint">{name}</h3>
          <ul>
            {lines.map(([what, first, second]) => (
              <li key={what}>
                {what}
                {typeof first === 'string'
                  ? <span className="caps"><Caps command={first} />{second && <Caps command={second} />}</span>
                  : <span className="caps">{first.map(cap => <kbd key={cap}>{cap}</kbd>)}</span>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function ShortcutsSheet({ animating = false, onClose }: { animating?: boolean, onClose: () => void }) {
  const [first, second] = animating ? animatings() : [left(), right()]
  return (
    <Sheet title={copy.keys} aside={<Caps command="keys" />} onClose={onClose}>
      <div className="key-lists"><Column groups={first} /><Column groups={second} /></div>
      <p className="hint">{copy.keysHow}</p>
    </Sheet>
  )
}
