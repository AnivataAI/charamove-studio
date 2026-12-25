// The image service the user connects with a key of their own: what redraws a layer by words
// (src-tauri/src/painter.rs, which has the same services and models).

import type { ImageChosen } from './host'
import { copy } from './copy'

export type ImageServiceName = ImageChosen['service']

export interface ImageServiceKnown {
  name: string
  /** Where its keys are made. */
  keys: string
  /** Its models, the usual one first. */
  models: { id: string, name: string }[]
}

const FINE = 'GPT Image 2.6 Sunburst'
const QUICK = 'GPT Image 2.6 Flare'

export const IMAGE_SERVICES: Record<ImageServiceName, ImageServiceKnown> = {
  google: { name: 'Google', keys: 'aistudio.google.com/apikey', models: [{ id: 'gemini-nano-banana-3', name: 'Nano Banana 3' }] },
  openai: { name: 'OpenAI', keys: 'platform.openai.com/api-keys', models: [{ id: 'gpt-image-2.6-sunburst', name: FINE }, { id: 'gpt-image-2.6-flare', name: QUICK }] },
  openrouter: {
    name: 'OpenRouter',
    keys: 'openrouter.ai/keys',
    models: [{ id: 'google/gemini-nano-banana-3', name: 'Nano Banana 3' }, { id: 'openai/gpt-image-2.6-sunburst', name: FINE }, { id: 'openai/gpt-image-2.6-flare', name: QUICK }],
  },
}

/** The service and model as they are said together. */
export function saidOf({ service, model }: ImageChosen): string {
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
