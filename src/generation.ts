/** How the figures this studio makes and opens are made, as a package's `figureGeneration` says it; one that says nothing is of this. The shell refuses others (library.rs). */
export const GENERATION = 'a1'

/** What a package is: how the figure is made, and the version of the format it is written in. */
export function kindOf(manifest: Record<string, unknown>): { generation: string, format: number | null } {
  const { version } = (manifest.anime25dPlayback ?? {}) as { version?: unknown }
  return { generation: typeof manifest.figureGeneration === 'string' ? manifest.figureGeneration : GENERATION, format: typeof version === 'number' ? version : null }
}
