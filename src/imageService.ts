// The image service the user connects with a key of their own: what redraws a layer by words
// (src-tauri/src/painter.rs, which has the same services and models).

import type { ImageChosen } from './host'
import { copy } from './copy'

export type ImageServiceName = ImageChosen['service']
/** The ones known here; any other is `compatible`, at an address of the user's. */
export type ImageServiceOwn = Exclude<ImageServiceName, 'compatible'>

export interface ImageServiceKnown {
  name: string
  /** Where its keys are made. */
  keys: string
  /** Its models, the usual one first. */
  models: { id: string, name: string, /** Who makes it. */ by: ImageServiceOwn }[]
}

const FINE = 'GPT Image 2.6 Sunburst'
const QUICK = 'GPT Image 2.6 Flare'

export const IMAGE_SERVICES: Record<ImageServiceOwn, ImageServiceKnown> = {
  google: { name: 'Google', keys: 'aistudio.google.com/apikey', models: [{ id: 'gemini-nano-banana-3', name: 'Nano Banana 3', by: 'google' }] },
  openai: { name: 'OpenAI', keys: 'platform.openai.com/api-keys', models: [{ id: 'gpt-image-2.6-sunburst', name: FINE, by: 'openai' }, { id: 'gpt-image-2.6-flare', name: QUICK, by: 'openai' }] },
  openrouter: {
    name: 'OpenRouter',
    keys: 'openrouter.ai/keys',
    models: [{ id: 'google/gemini-nano-banana-3', name: 'Nano Banana 3', by: 'google' }, { id: 'openai/gpt-image-2.6-sunburst', name: FINE, by: 'openai' }, { id: 'openai/gpt-image-2.6-flare', name: QUICK, by: 'openai' }],
  },
}

/** What a service is called: one of the user's by where it is. */
export function serviceName({ service, address = '' }: Pick<ImageChosen, 'service' | 'address'>): string {
  return service === 'compatible' ? address.replace(/^.*?:\/\//, '').replace(/\/.*$/, '') : IMAGE_SERVICES[service].name
}

/** The service and model as they are said together. */
export function saidOf(chosen: ImageChosen): string {
  const { service, model } = chosen
  if (service === 'compatible') return `${serviceName(chosen)} · ${model}`
  const known = IMAGE_SERVICES[service]
  return `${known.name} · ${known.models.find(({ id }) => id === model)?.name ?? model}`
}

/** What the shell's error `said` is in words, when it is one of the image service's. */
export function imageError(said: string): string | undefined {
  const [code] = said.split(' ', 1)
  if (code === 'image-refused') return copy.imageRefused(said.slice(code.length + 1))
  return copy.imageErrors[code]
}

/** The image service as the settings show and change it. Each answers what went wrong, or null. */
export interface ImageLink {
  chosen: ImageChosen | null
  connect: (chosen: ImageChosen, key: string) => Promise<string | null>
  model: (model: string) => Promise<string | null>
  disconnect: () => Promise<string | null>
}
