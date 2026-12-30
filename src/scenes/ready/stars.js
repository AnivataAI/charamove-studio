export const params = {
  sky: { name: { zh: '天顶', ja: '天頂', en: 'Sky', ko: '하늘 위쪽' }, value: '#070b1f' },
  glow: { name: { zh: '天边', ja: '地平', en: 'Horizon', ko: '하늘 끝' }, value: '#28356e' },
  count: { name: { zh: '数量', ja: '数', en: 'Count', ko: '개수' }, value: 420, min: 20, max: 1200, step: 10 },
  drift: { name: { zh: '流动', ja: '流れ', en: 'Drift', ko: '흐름' }, value: 1, min: 0, max: 6 },
  meteors: { name: { zh: '流星', ja: '流星', en: 'Meteors', ko: '유성' }, value: true },
  lit: { name: { zh: '角色受光', ja: 'キャラへの光', en: 'Light on character', ko: '캐릭터에 비치는 빛' }, value: 0.7, min: 0, max: 1 },
}

export function draw({ ctx, width, height, time, params, random, music, beat, sum }) {
  const drifted = sum('drift')
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, params.sky)
  sky.addColorStop(1, params.glow)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)

  const unit = Math.min(width, height) / 1080
  for (let i = 0; i < params.count; i++) {
    // Nearer ones are fewer, larger and go by faster.
    const near = random(i, 0) ** 3
    const x = ((random(i, 1) - drifted * 0.002 * (0.3 + near)) % 1 + 1) % 1 * width
    const y = random(i, 2) * height * (1 - 0.25 * near)
    const twinkle = 0.65 + 0.35 * Math.sin(time * (0.6 + random(i, 3) * 1.8) + i)
    const size = (1.3 + near * 3.6) * unit * (1 + near * 0.6 * music.high)
    ctx.globalAlpha = Math.min(1, 0.4 + 0.6 * near + 0.3 * random(i, 4)) * twinkle
    ctx.fillStyle = random(i, 5) < 0.2 ? '#ffd9b8' : random(i, 5) > 0.75 ? '#b9d2ff' : '#ffffff'
    ctx.beginPath()
    ctx.arc(x, y, size, 0, 7)
    ctx.fill()
    if (near > 0.55) {
      ctx.globalAlpha *= 0.14 + 0.12 * beat.pulse
      ctx.beginPath()
      ctx.arc(x, y, size * 4, 0, 7)
      ctx.fill()
    }
  }
  if (!params.meteors) return
  // One every few seconds, each worked out from its number.
  const each = 4
  const number = Math.floor(time / each)
  const gone = (time - number * each) / 0.9 - random(number, 9) * 2.5
  if (gone < 0 || gone > 1) return
  const [x, y] = [(0.2 + random(number, 7) * 0.9 - gone * 0.35) * width, (random(number, 8) * 0.35 + gone * 0.22) * height]
  const tail = ctx.createLinearGradient(x, y, x + width * 0.12, y - height * 0.09)
  tail.addColorStop(0, '#ffffff')
  tail.addColorStop(1, '#ffffff00')
  ctx.globalAlpha = Math.sin(gone * Math.PI)
  ctx.strokeStyle = tail
  ctx.lineWidth = 2.5 * unit
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + width * 0.12, y - height * 0.09)
  ctx.stroke()
}

// Pale light from above.
export const light = ({ params: { lit } }) => ({ from: 75, colour: '#c0ccff', dark: '#6066c8', strength: 0.35 * lit, shade: 0.9 * lit, rim: lit, tint: 0.7 * lit })
