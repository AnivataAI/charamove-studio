export const params = {
  much: { name: { zh: '幅度', ja: '強さ', en: 'Amount' }, value: 1, min: 0, max: 3 },
  fast: { name: { zh: '快慢', ja: '速さ', en: 'Speed' }, value: 1, min: 0.3, max: 3 },
}

// As held by someone who stands still: it wanders slowly, with a little unrest on top.
export function camera({ time, noise, params }) {
  const t = time * params.fast
  const way = seed => (noise(t * 0.35, seed) * 0.8 + noise(t * 1.3, seed + 7) * 0.2) * 2 - 1
  return { x: way(1) * 0.012 * params.much, y: way(2) * 0.012 * params.much, zoom: 1 + (way(3) + 1) * 0.006 * params.much }
}
