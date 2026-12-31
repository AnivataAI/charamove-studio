// Something to be known of a LivLiv character in the film, and what can be done about it.

import type { ReactNode } from 'react'
import type { Film } from '../animate/document'
import type { Act } from '../animate/Inspector'
import { wholeFilm } from '../animate/cast'
import { words } from '../animate/copy'
import { fallsWith, lightsLivLiv } from '../animate/document'
import { Button, Field, Segments } from '../controls'
import { copy } from '../copy'

export function Notice({ children, actions }: { children: ReactNode, actions?: ReactNode }) {
  return (
    <div className="livliv-notice" role="status">
      {children}
      {actions && <div className="livliv-notice-actions">{actions}</div>}
    </div>
  )
}

const lightStep = (film: Film, on: boolean) => ({ do: 'film' as const, set: { falls: fallsWith(wholeFilm(film), on) } })

/** Said where a light would be put on one it does not fall on, and has it fall. */
export function LightOffNotice({ film, act }: { film: Film, act: Act }) {
  return (
    <Notice actions={<Button quiet onClick={() => act([lightStep(film, true)], 'film', undefined, true)}>{words.livlivLightOn}</Button>}>
      <p>{words.whyNot.unlit}</p>
    </Notice>
  )
}

/** Whether light falls on LivLiv's characters: in a film from before it did, it does not until it is asked for. */
export function LightSwitch({ film, act }: { film: Film, act: Act }) {
  const on = lightsLivLiv(wholeFilm(film))
  return (
    <Field name={words.livlivLightLabel} icon="light">
      <Segments<'on' | 'off'>
        name={words.livlivLightLabel}
        value={on ? 'on' : 'off'}
        choices={(['off', 'on'] as const).map(value => ({ value, name: copy[value] }))}
        onPick={picked => { if ((picked === 'on') !== on) act([lightStep(film, !on)], 'film', undefined, true) }}
      />
      {!on && <p className="hint">{words.whyNot.unlit}</p>}
    </Field>
  )
}
