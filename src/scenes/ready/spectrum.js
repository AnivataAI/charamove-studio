export const params = {
  ground: { name: { zh: '底色', ja: '下地', en: 'Ground', ko: '바탕색' }, value: '#f4f1ea' },
  bar: { name: { zh: '颜色', ja: '色', en: 'Colour', ko: '색' }, value: '#e4572e' },
  second: { name: { zh: '副色', ja: '副色', en: 'Second', ko: '보조 색' }, value: '#17324d' },
  height: { name: { zh: '高度', ja: '高さ', en: 'Height', ko: '높이' }, value: 0.55, min: 0.1, max: 1 },
  lit: { name: { zh: '角色受光', ja: 'キャラへの光', en: 'Light on character', ko: '캐릭터에 비치는 빛' }, value: 0.7, min: 0, max: 1 },
}

export function draw({ ctx, width, height, params, music, beat }) {
  ctx.fillStyle = params.ground
  ctx.fillRect(0, 0, width, height)
  const [middle, unit] = [height * 0.56, Math.min(width, height) / 1080]
  // A disc that the beat pushes.
  ctx.globalAlpha = 0.1
  ctx.fillStyle = params.second
  ctx.beginPath()
  ctx.arc(width / 2, middle, (330 + 40 * beat.pulse + 60 * music.low) * unit, 0, 7)
  ctx.fill()
  ctx.globalAlpha = 1
  // The low ones in the middle, the others to both sides.
  const count = music.bands.length
  const each = width / (count * 2 + 1)
  for (let i = -count; i <= count; i++) {
    const loud = music.bands[Math.min(count - 1, Math.abs(i))]
    const tall = Math.max(each * 0.5, loud * params.height * height)
    ctx.fillStyle = Math.abs(i) % 4 === 3 ? params.second : params.bar
    ctx.beginPath()
    ctx.roundRect(width / 2 + i * each - each * 0.28, middle - tall / 2, each * 0.56, tall, each * 0.28)
    ctx.fill()
  }
}

// From below, as loud as the low notes are.
export const light = ({ params: { bar, lit }, music }) => ({ from: 270, colour: bar, dark: '#8a90b0', strength: 0.4 * music.low * lit, shade: 0.35 * lit, rim: (0.3 + 0.8 * music.low) * lit, tint: 0.12 * lit })
