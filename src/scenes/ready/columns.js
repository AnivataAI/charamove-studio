export const params = {
  colour: { name: { zh: '颜色', ja: '色', en: 'Colour' }, value: '#ffffff' },
  size: { name: { zh: '大小', ja: '大きさ', en: 'Size' }, value: 1, min: 0.4, max: 2 },
  serif: { name: { zh: '宋体', ja: '明朝体', en: 'Serif' }, value: true },
  shade: { name: { zh: '阴影', ja: '影', en: 'Shadow' }, value: 0.6, min: 0, max: 1 },
  drift: { name: { zh: '飘动', ja: '漂い', en: 'Drift' }, value: 1, min: 0, max: 3 },
}
export const captions = false

const ease = value => 1 - (1 - Math.min(1, Math.max(0, value))) ** 3

// Written downwards beside her, one line to her one side and the next to the other; each letter comes as it is sung.
export function draw(f) {
  const { ctx, width, height, time, params, lines, rooms } = f
  const unit = Math.min(width, height)
  ctx.shadowColor = `rgba(10, 8, 24, ${params.shade})`
  ctx.shadowBlur = unit * 0.02 * f.scale
  for (const line of lines) {
    // It stays a little after it was sung, as long as nothing else comes to its place.
    const next = lines[line.index + rooms.length]
    const until = Math.min(line.end + 1.2, next ? next.start - 0.1 : Infinity)
    if (time < line.start - 0.1 || time > until) continue
    const room = rooms[line.index % rooms.length]
    const down = room.height > room.width
    const set = f.type(line, { room, down, size: unit * 0.115 * params.size, font: params.serif ? 'serif' : 'sans', weight: 700, gap: 0.06, rows: 3 })
    const leaving = ease((until - time) / 0.5)
    for (const letter of set.letters) {
      const here = ease((letter.since + 0.12) / 0.7)
      const sway = Math.sin(time * 0.8 + letter.index * 0.5) * unit * 0.004 * params.drift
      f.write(letter, { x: down ? sway : 0, y: (down ? 0 : sway) - (1 - here) * letter.size * 0.5, scale: 1 + (1 - here) * 0.35, alpha: here * leaving, fill: params.colour })
    }
  }
}
