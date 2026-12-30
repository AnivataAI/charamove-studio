export const params = {
  ground: { name: { zh: '底色', ja: '下地', en: 'Ground', ko: '바탕색' }, value: '#ffd23f' },
  ray: { name: { zh: '光线', ja: '光線', en: 'Rays', ko: '빛줄기' }, value: '#ffb703' },
  dot: { name: { zh: '圆点', ja: 'ドット', en: 'Dots', ko: '점' }, value: '#fff3c4' },
  count: { name: { zh: '数量', ja: '数', en: 'Count', ko: '개수' }, value: 16, min: 4, max: 48, step: 1 },
  turn: { name: { zh: '转动', ja: '回転', en: 'Turn', ko: '회전' }, value: 0.3, min: -3, max: 3 },
  lit: { name: { zh: '角色受光', ja: 'キャラへの光', en: 'Light on character', ko: '캐릭터에 비치는 빛' }, value: 0.7, min: 0, max: 1 },
}

export function draw({ ctx, width, height, time, params, figure, beat, bars, sum }) {
  ctx.fillStyle = params.ground
  ctx.fillRect(0, 0, width, height)
  // From behind her head, wherever she stands.
  const face = figure?.face
  const [x, y] = face ? [face.x + face.width / 2, face.y + face.height / 2] : [width / 2, height * 0.45]
  const far = Math.hypot(width, height)
  // Each bar gives it a push that settles.
  const pushed = bars.reduce((sum, { start }) => sum + (time > start ? 1 - Math.exp(-(time - start) * 5) : 0), 0)
  const turned = sum('turn') * 0.3 + pushed * Math.PI / params.count
  ctx.fillStyle = params.ray
  ctx.beginPath()
  for (let i = 0; i < params.count; i++) {
    const [from, to] = [turned + i * 2 * Math.PI / params.count, turned + (i + 0.5) * 2 * Math.PI / params.count]
    ctx.moveTo(x, y)
    ctx.lineTo(x + Math.cos(from) * far, y + Math.sin(from) * far)
    ctx.lineTo(x + Math.cos(to) * far, y + Math.sin(to) * far)
  }
  ctx.fill()
  // Printed dots, the larger the farther from her.
  const each = Math.min(width, height) / 22
  ctx.fillStyle = params.dot
  ctx.beginPath()
  for (let row = 0; row * each * 0.87 < height + each; row++) {
    for (let column = 0; column * each < width + each; column++) {
      const [dx, dy] = [(column + (row % 2) / 2) * each, row * each * 0.87]
      const size = each * 0.42 * Math.min(1, Math.max(0, Math.hypot(dx - x, dy - y) / far * 2.6 - 0.75 + 0.12 * beat.pulse))
      if (size > 0.5) {
        ctx.moveTo(dx + size, dy)
        ctx.arc(dx, dy, size, 0, 7)
      }
    }
  }
  ctx.fill()
}

// From behind her, brighter on the beat.
export const light = ({ params: { ground, lit }, beat }) => ({ from: 90, colour: ground, dark: '#c98a5a', strength: 0.3 * lit, shade: 0.5 * lit, rim: (0.8 + 0.5 * beat.pulse) * lit, around: 1, tint: 0.3 * lit })
