// The four tools, at the head of the panel where each is used.

import { Tip } from './controls'
import { copy } from './copy'
import { Icon } from './Icon'
import { keyCaps } from './keys'
import { mac } from './system'

export const TOOLS = ['pick', 'brush', 'add', 'joint'] as const
export type Tool = (typeof TOOLS)[number]

export const toolTips = (): Record<Tool, string> => ({ pick: copy.pickTip, brush: copy.brushTip, add: copy.addTip, joint: copy.jointTip })

export function ToolTabs({ tool, unavailable, onTool }: {
  tool: Tool
  /** Tools this figure has no use for, and why. */
  unavailable: Partial<Record<Tool, string>>
  onTool: (tool: Tool) => void
}) {
  return (
    <div className="tools" role="toolbar" aria-label={copy.tools}>
      {TOOLS.map(each => (
        // aria-disabled, not disabled, where there is a reason to tell: its tooltip says it.
        <button
          key={each}
          type="button"
          className="tool"
          aria-pressed={each === tool}
          aria-disabled={unavailable[each] !== undefined}
          onClick={() => { if (unavailable[each] === undefined) onTool(each) }}
        >
          <Icon name={each} />
          {copy[each]}
          <i aria-hidden>{keyCaps(each, mac)}</i>
          <Tip text={unavailable[each] ?? toolTips()[each]} />
        </button>
      ))}
    </div>
  )
}
