export const params = {
  much: { name: { zh: '幅度', ja: '強さ', en: 'Amount', ko: '세기' }, value: 1, min: 0, max: 4 },
  bars: { name: { zh: '只在小节', ja: '小節のみ', en: 'Bars only', ko: '마디에만' }, value: false },
}

// A little nearer with the beat, and slowly back.
export function camera({ beat, params }) {
  const hit = beat.inBar === 0 ? 1 : params.bars ? 0 : 0.55
  return { zoom: 1 + beat.pulse * hit * (0.4 + 0.6 * Math.min(1, beat.loud)) * 0.03 * params.much }
}
