export const params = {
  night: { name: { zh: '夜色', ja: '夜', en: 'Night', ko: '밤하늘' }, value: '#0b1420' },
  light: { name: { zh: '灯光', ja: '灯り', en: 'Lights', ko: '불빛' }, value: '#ffb35c' },
  other: { name: { zh: '副灯光', ja: '副の灯り', en: 'Other lights', ko: '보조 불빛' }, value: '#4fb3c9' },
  rain: { name: { zh: '雨量', ja: '雨量', en: 'Rain', ko: '비의 양' }, value: 0.6, min: 0, max: 1 },
  slant: { name: { zh: '倾斜', ja: '傾き', en: 'Slant', ko: '기울기' }, value: 0.12, min: -0.5, max: 0.5 },
  lit: { name: { zh: '角色受光', ja: 'キャラへの光', en: 'Light on character', ko: '캐릭터에 비치는 빛' }, value: 0.7, min: 0, max: 1 },
}

export function draw({ ctx, width, height, time, params, random, beat, music }) {
  ctx.fillStyle = params.night
  ctx.fillRect(0, 0, width, height)
  const unit = Math.min(width, height) / 1080
  // Lights out of focus, far down the street.
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 40; i++) {
    const size = (18 + 95 * random(i, 0) ** 1.6) * unit
    const [x, y] = [random(i, 1) * width, height * (0.06 + 0.86 * random(i, 2))]
    ctx.globalAlpha = (0.1 + 0.3 * random(i, 3)) * (0.85 + 0.15 * Math.sin(time * random(i, 4) * 2 + i)) * (1 + 0.5 * beat.pulse * (i % 3 === 0 ? 1 : 0))
    const colour = random(i, 5) < 0.6 ? params.light : params.other
    // As a lens has them: a little brighter at the rim, which is soft.
    const glow = ctx.createRadialGradient(x, y, 0, x, y, size)
    for (const [at, share] of [[0, '88'], [0.8, 'bb'], [0.9, 'dd'], [1, '00']]) glow.addColorStop(at, colour + share)
    ctx.fillStyle = glow
    ctx.fillRect(x - size, y - size, size * 2, size * 2)
  }
  // Rain: the nearer, the longer and faster.
  ctx.strokeStyle = '#cfe4f2'
  ctx.lineCap = 'round'
  const count = Math.round(params.rain * 420)
  for (let i = 0; i < count; i++) {
    const near = random(i, 6)
    const long = (0.05 + 0.1 * near) * height
    const fallen = (time * (0.9 + 1.1 * near) + random(i, 7)) % 1.2
    const round = Math.floor((time * (0.9 + 1.1 * near) + random(i, 7)) / 1.2)
    const y = fallen * (height + long) - long
    const x = (random(i, round, 8) * 1.3 - 0.15) * width + params.slant * y
    ctx.globalAlpha = 0.08 + 0.24 * near + 0.08 * music.high
    ctx.lineWidth = (0.8 + 1.8 * near) * unit
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + params.slant * long, y + long)
    ctx.stroke()
  }
}

// The night is on her too, a little of it.
export const light = ({ params: { lit } }) => ({ from: 100, colour: '#a9c8ff', dark: '#59709f', strength: 0.3 * lit, shade: lit, rim: 0.9 * lit, tint: 0.8 * lit })
