export const params = {
  much: { name: { zh: '幅度', ja: '強さ', en: 'Amount', ko: '세기' }, value: 1, min: 0, max: 4 },
  round: { name: { zh: '周期', ja: '周期', en: 'Period', ko: '주기' }, value: 9, min: 3, max: 30 },
}

// To and fro, as from a boat.
export function camera({ params, sum }) {
  const turn = sum('round', round => 1 / round) * Math.PI * 2
  return { x: Math.sin(turn) * 0.02 * params.much, y: Math.sin(turn * 2) * 0.006 * params.much, zoom: 1 + (1 - Math.cos(turn)) * 0.008 * params.much }
}
