// A piece's name at the head of its editor: a heading until it is pointed at, then written over.

import { copy } from './copy'

export function TitleInput({ value, placeholder, onChange, onLeave }: { value: string, placeholder: string, onChange: (value: string) => void, onLeave: () => void }) {
  return (
    <input
      className="input title"
      value={value}
      maxLength={64}
      placeholder={placeholder}
      aria-label={copy.pieceName}
      title={copy.renameTip}
      onChange={event => onChange(event.target.value)}
      // Return while a word is being chosen in an input method is the input method's.
      onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.keyCode !== 229) event.currentTarget.blur() }}
      onBlur={onLeave}
    />
  )
}
