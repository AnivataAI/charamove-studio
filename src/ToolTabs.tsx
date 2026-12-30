// What a panel can show, at its head: words under their icons, each with its key.

import type { IconName } from './Icon'
import type { Command } from './keys'
import { useRef } from 'react'
import { Tip } from './controls'
import { copy } from './copy'
import { Icon } from './Icon'
import { keyCaps } from './keys'
import { useGround } from './motion'
import { mac } from './system'

export const TOOLS = ['pick', 'brush', 'add', 'joint'] as const
export type Tool = (typeof TOOLS)[number]

export const toolTips = (): Record<Tool, string> => ({ pick: copy.pickTip, brush: copy.brushTip, add: copy.addTip, joint: copy.jointTip })

/** The four tools of the figure's panel. */
export function ToolTabs({ tool, unavailable, onTool }: {
  tool: Tool
  /** Tools this figure has no use for, and why. */
  unavailable: Partial<Record<Tool, string>>
  onTool: (tool: Tool) => void
}) {
  return <PanelTabs name={copy.tools} value={tool} onPick={onTool} tabs={TOOLS.map(each => ({ value: each, name: copy[each], icon: each, command: each, tip: unavailable[each] ?? toolTips()[each], unavailable: unavailable[each] !== undefined }))} />
}

export function PanelTabs<T extends string>({ name, value, tabs, onPick }: {
  name: string
  value: T
  tabs: readonly { value: T, name: string, icon: IconName, command: Exclude<Command, 'nudge'>, tip?: string, unavailable?: boolean }[]
  onPick: (value: T) => void
}) {
  const strip = useRef<HTMLDivElement>(null)
  useGround(strip, value)
  return (
    <div ref={strip} className="tools" role="toolbar" aria-label={name}>
      {tabs.map(tab => (
        // aria-disabled, not disabled, where there is a reason to tell: its tooltip says it.
        <button
          key={tab.value}
          type="button"
          className="tool"
          aria-pressed={tab.value === value}
          aria-disabled={tab.unavailable === true}
          onClick={() => { if (!tab.unavailable) onPick(tab.value) }}
        >
          <Icon name={tab.icon} />
          {tab.name}
          <i aria-hidden>{keyCaps(tab.command, mac)}</i>
          {tab.tip && <Tip text={tab.tip} />}
        </button>
      ))}
    </div>
  )
}
