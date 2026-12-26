// Nothing open yet: how to open a figure, and what can be done with one.

import { Button, Caps, Link } from './controls'
import { copy } from './copy'
import { TOOLS, toolTips } from './ToolTabs'
import { Icon } from './Icon'

export function Start({ any, listed, busy, onList, onOpen, onConvert }: { any: boolean, /** The list of them is at the left, not folded. */ listed: boolean, busy: boolean, onList: () => void, onOpen: () => void, onConvert: () => void }) {
  return (
    <main className="stage empty">
      <div className="start-page">
        <h2>{!any ? copy.startTitle : listed ? copy.startPick : copy.startFolded}</h2>
        <p className="hint">{copy.startHow}</p>
        {any && !listed && <div><Button main onClick={onList}>{copy.startList}</Button><Caps command="left" /></div>}
        <div><Button main={!any || listed} busy={busy} onClick={onOpen}>{copy.openLong}</Button><Caps command="open" /></div>
        <Link disabled={busy} onClick={onConvert}>{copy.livliv.menu}</Link>
      </div>
    </main>
  )
}

export function Guide() {
  return (
    <aside className="panel" aria-label={copy.can}>
      <header><div><h2>{copy.can}</h2></div><p className="hint">{copy.canHow}</p></header>
      <div className="panel-body" style={{ padding: 0 }}>
        <ul className="does">
          {TOOLS.map(tool => (
            <li key={tool}><Icon name={tool} /><div><b>{copy[tool]}</b><p className="hint">{toolTips()[tool]}</p></div><Caps command={tool} /></li>
          ))}
        </ul>
        <h2 className="then" style={{ padding: '0 16px' }}>{copy.then}</h2>
        <ul className="does">
          <li><div><b>{copy.showTrial}</b><p className="hint">{copy.showTrialTip}</p></div><Caps command="try" /></li>
          <li><div><b>{copy.save}</b><p className="hint">{copy.saveTip}</p></div><Caps command="save" /></li>
          <li><div><b>{copy.exportShort}</b><p className="hint">{copy.exportTip}</p></div><Caps command="export" /></li>
        </ul>
        <p className="hint all-keys" style={{ marginTop: 'auto', padding: 16 }}><Caps command="keys" />{copy.keysAny}</p>
      </div>
    </aside>
  )
}
