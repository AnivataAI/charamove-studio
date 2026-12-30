export const params = {
  colour: { name: { zh: '颜色', ja: '色', en: 'Colour', ko: '색' }, value: '#ffffff' },
  sung: { name: { zh: '唱到', ja: '歌った色', en: 'Sung', ko: '부른 색' }, value: '#ff8fb4' },
  edge: { name: { zh: '描边', ja: '縁', en: 'Edge', ko: '가장자리' }, value: '#2b1f3d' },
  size: { name: { zh: '大小', ja: '大きさ', en: 'Size', ko: '크기' }, value: 1, min: 0.4, max: 2 },
  high: { name: { zh: '高低', ja: '高さ', en: 'Height', ko: '높낮이' }, value: 0.84, min: 0.1, max: 0.95 },
  hop: { name: { zh: '跳动', ja: '跳ね', en: 'Hop', ko: '튀는 정도' }, value: 1, min: 0, max: 2 },
}
export const captions = false

const ease = value => 1 - (1 - Math.min(1, Math.max(0, value))) ** 3

// Each letter takes its colour and hops when it is sung.
export function draw(f) {
  const { ctx, width, height, time, params, line } = f
  if (!line) return
  const unit = Math.min(width, height)
  const how = { height: height * 0.24, size: unit * 0.1 * params.size, rows: 2, gap: 0.04 }
  // All of it stays in the picture, with what stands under it.
  const low = height * 0.97 - (line.under ? unit * 0.066 : 0)
  const set = f.type(line, { ...how, y: Math.min(height * params.high, low - f.type(line, how).height / 2) })
  const gone = 1 - ease((time - line.end + 0.2) / 0.2)
  const put = (letters, more) => { for (const letter of letters) {
    const here = ease((line.time - letter.index * 0.02) / 0.3)
    const up = letter.since > 0 && letter.since < 0.45 ? Math.sin(letter.since / 0.45 * Math.PI) * (1 - letter.since) : 0
    f.write(letter, { y: (1 - here) * letter.size * 0.4 - up * letter.size * 0.22 * params.hop, scale: 1 + up * 0.12 * params.hop, alpha: here * gone, ...more })
  } }
  // All edges lie under all letters.
  put(set.letters, { stroke: params.edge, line: 0.2, fill: null })
  put(set.letters, { fill: params.colour })
  for (const letter of set.letters) {
    if (letter.progress === 0) continue
    // The colour fills it from the left as it is sung.
    ctx.save()
    ctx.beginPath()
    ctx.rect(letter.x - letter.width * 0.6, letter.y - letter.size * 1.2, letter.width * 1.2 * letter.progress, letter.size * 2.4)
    ctx.clip()
    put([letter], { fill: params.sung })
    ctx.restore()
  }
  if (line.under) {
    const under = f.type(line.under, { y: set.y + set.height / 2 + unit * 0.045, height: unit * 0.05, size: unit * 0.036, weight: 700, rows: 1 })
    f.write(under, { stroke: params.edge, line: 0.24, fill: params.colour, alpha: ease(line.time / 0.4) * gone })
  }
}
