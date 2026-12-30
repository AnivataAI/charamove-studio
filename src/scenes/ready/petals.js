export const params = {
  sky: { name: { zh: '上方', ja: '上', en: 'Top', ko: '위쪽' }, value: '#dcecf7' },
  ground: { name: { zh: '下方', ja: '下', en: 'Bottom', ko: '아래쪽' }, value: '#fbeef2' },
  petal: { name: { zh: '花瓣', ja: '花びら', en: 'Petals', ko: '꽃잎' }, value: '#f3a6bd' },
  count: { name: { zh: '数量', ja: '数', en: 'Count', ko: '개수' }, value: 70, min: 5, max: 250, step: 5 },
  wind: { name: { zh: '风', ja: '風', en: 'Wind', ko: '바람' }, value: 1, min: -3, max: 3 },
  clear: { name: { zh: '透明', ja: '透明', en: 'Transparent', ko: '투명' }, value: false },
  lit: { name: { zh: '角色受光', ja: 'キャラへの光', en: 'Light on character', ko: '캐릭터에 비치는 빛' }, value: 0.7, min: 0, max: 1 },
}

export function draw({ ctx, width, height, time, params, random, music }) {
  if (!params.clear) {
    const sky = ctx.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, params.sky)
    sky.addColorStop(1, params.ground)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, width, height)
  }
  const unit = Math.min(width, height) / 1080
  for (let i = 0; i < params.count; i++) {
    const near = random(i, 0) ** 2
    const size = (9 + 30 * near) * unit
    // Each comes round again after so long, somewhere else.
    const long = 9 - 4 * near + random(i, 1) * 3
    const round = Math.floor(time / long + random(i, 2))
    const fallen = (time / long + random(i, 2)) % 1
    const sway = Math.sin(time * (0.9 + random(i, 3)) + i) * 60 * unit
    const x = (random(i, round, 4) * 1.4 - 0.2 + params.wind * 0.22 * (fallen - 0.5)) * width + sway
    const y = (fallen * 1.2 - 0.1) * height
    const turn = time * (0.5 + random(i, 5)) * (i % 2 ? 1 : -1) + i
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(turn)
    // Seen from the side it is thin.
    ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(time * (0.8 + random(i, 6)) + i * 2)))
    ctx.globalAlpha = 0.45 + 0.5 * near + 0.1 * music.mid
    ctx.fillStyle = params.petal
    ctx.beginPath()
    ctx.moveTo(0, size)
    ctx.bezierCurveTo(size, size * 0.4, size * 0.7, -size * 0.7, size * 0.16, -size)
    ctx.lineTo(0, -size * 0.72)
    ctx.lineTo(-size * 0.16, -size)
    ctx.bezierCurveTo(-size * 0.7, -size * 0.7, -size, size * 0.4, 0, size)
    ctx.fill()
    ctx.restore()
  }
}

// Soft daylight; over another picture it leaves her as she is.
export const light = ({ params: { clear, lit } }) => (clear ? null : { from: 110, colour: '#fff1ea', dark: '#c9a0c8', strength: 0.5 * lit, shade: 0.5 * lit, rim: 0.8 * lit, tint: 0.2 * lit })
