export const params = {
  colour: { name: { zh: '颜色', ja: '色', en: 'Colour', ko: '색' }, value: '#ffffff' },
  sung: { name: { zh: '唱到', ja: '歌った色', en: 'Sung', ko: '부른 색' }, value: '#ffd86b' },
  edge: { name: { zh: '描边', ja: '縁', en: 'Edge', ko: '가장자리' }, value: '#3a2a5c' },
  size: { name: { zh: '大小', ja: '大きさ', en: 'Size', ko: '크기' }, value: 1, min: 0.4, max: 2 },
  wide: { name: { zh: '半径', ja: '半径', en: 'Radius', ko: '반지름' }, value: 1, min: 0.5, max: 1.5 },
  tilt: { name: { zh: '倾斜', ja: '傾き', en: 'Tilt', ko: '기울기' }, value: -0.1, min: -0.5, max: 0.5 },
}
export const captions = false
// Under her at the back, over her at the front.
export const uses = ['picture', 'people']

const ease = value => 1 - (1 - Math.min(1, Math.max(0, value))) ** 3

// On a ring about her that turns with the song: what is sung is before her, what was goes round behind.
export function draw(f) {
  const { ctx, width, height, time, params, line, figure } = f
  ctx.drawImage(f.picture, 0, 0, width, height)
  if (!line) return
  const unit = Math.min(width, height)
  const face = figure?.face ?? { x: width * 0.4, y: height * 0.3, width: width * 0.2, height: height * 0.3 }
  const set = f.type({ ...line, text: line.text.replace(/\s*\n\s*/g, ' ') }, { size: unit * 0.13 * params.size, width: width * 40, height, rows: 1, gap: 0.05 })
  const across = width * 0.36 * params.wide
  const [x, y] = [face.x + face.width / 2, Math.min(height - set.size * 1.4, face.y + face.height * 1.75)]
  const count = set.letters.length
  const at = set.letters.reduce((sum, { progress }) => sum + progress, 0)
  // Where on the line the song is, between one letter and the next.
  const place = index => (set.letters[Math.min(count - 1, Math.max(0, index))].x - set.x)
  const now = place(Math.floor(at - 0.5)) + (place(Math.floor(at - 0.5) + 1) - place(Math.floor(at - 0.5))) * (((at - 0.5) % 1 + 1) % 1)
  // A long line is as much smaller as it takes to go round.
  const small = Math.min(1, Math.PI * 1.8 * across / set.width)
  const step = across / small
  const come = ease(line.time / 0.5) * ease((line.end - time) / 0.3)
  const all = set.letters.map(letter => {
    const round = (letter.x - set.x - now) / step + (1 - ease(line.time / 0.9)) * 0.9
    const near = Math.cos(round)
    const side = Math.sin(round) * across
    // Narrower where the ring turns away.
    return [letter, near, { x: x + side * Math.cos(params.tilt) - letter.x, y: y + near * across * 0.16 + side * Math.sin(params.tilt) - letter.y, turn: params.tilt * 0.6 - Math.sin(round) * 0.12, scale: [small * (0.78 + 0.3 * near) * Math.max(0.12, Math.abs(near)), small * (0.78 + 0.3 * near)], alpha: come * (0.35 + 0.65 * (near + 1) / 2) }]
  }).sort((one, other) => one[1] - other[1])
  const put = some => {
    for (const [letter, , how] of some) f.write(letter, { ...how, fill: null, stroke: params.edge, line: 0.2 })
    for (const [letter, , how] of some) f.write(letter, { ...how, fill: letter.progress > 0 ? params.sung : params.colour })
  }
  put(all.filter(([, near]) => near < 0))
  ctx.drawImage(f.people, 0, 0, width, height)
  put(all.filter(([, near]) => near >= 0))
}
