export const params = {
  colour: { name: { zh: '颜色', ja: '色', en: 'Colour', ko: '색' }, value: '#ffe7b0' },
  count: { name: { zh: '数量', ja: '数', en: 'Count', ko: '개수' }, value: 36, min: 4, max: 160, step: 1 },
  size: { name: { zh: '大小', ja: '大きさ', en: 'Size', ko: '크기' }, value: 1, min: 0.2, max: 3 },
  rise: { name: { zh: '上升', ja: '上昇', en: 'Rise', ko: '상승' }, value: 1, min: -3, max: 3 },
}

// For the row in front: it leaves her face free.
export function draw({ ctx, width, height, time, params, random, figure, music, sum }) {
  const risen = sum('rise')
  const unit = Math.min(width, height) / 1080
  const face = figure?.face
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < params.count; i++) {
    const near = random(i, 0) ** 2
    const size = (5 + 48 * near) * params.size * unit
    const x = random(i, 1) * width + Math.sin(time * 0.4 * (0.5 + random(i, 2)) + i) * 50 * unit
    const y = ((random(i, 3) - risen * 0.03 * (0.4 + near)) % 1 + 1) % 1 * (height + size * 2) - size
    const away = face ? Math.min(1, Math.max(0, Math.hypot((x - face.x - face.width / 2) / face.width, (y - face.y - face.height / 2) / face.height) * 1.6 - 0.7)) : 1
    const lit = (0.5 + 0.5 * Math.sin(time * (0.5 + random(i, 4)) + i * 3)) * (0.7 + 0.6 * music.high)
    const spot = ctx.createRadialGradient(x, y, 0, x, y, size)
    spot.addColorStop(0, params.colour)
    spot.addColorStop(near > 0.3 ? 0.75 : 0.2, `${params.colour}66`)
    spot.addColorStop(1, `${params.colour}00`)
    ctx.globalAlpha = Math.min(1, lit * away * (0.7 - 0.35 * near))
    ctx.fillStyle = spot
    ctx.fillRect(x - size, y - size, size * 2, size * 2)
  }
}
