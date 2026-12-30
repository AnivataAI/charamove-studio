export const params = {
  first: { name: { zh: '颜色 1', ja: '色 1', en: 'Colour 1', ko: '색 1' }, value: '#17324d' },
  second: { name: { zh: '颜色 2', ja: '色 2', en: 'Colour 2', ko: '색 2' }, value: '#e4572e' },
  third: { name: { zh: '颜色 3', ja: '色 3', en: 'Colour 3', ko: '색 3' }, value: '#ffd23f' },
  way: { name: { zh: '方向', ja: '方向', en: 'Direction', ko: '방향' }, value: 'right', choices: ['right', 'left', 'down', 'up'], names: { left: { zh: '左', ja: '左', en: 'Left', ko: '왼쪽' }, right: { zh: '右', ja: '右', en: 'Right', ko: '오른쪽' }, up: { zh: '上', ja: '上', en: 'Up', ko: '위' }, down: { zh: '下', ja: '下', en: 'Down', ko: '아래' } } },
}

const soft = x => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2)

// For the row in front, over a cut: all is covered at its middle, and nothing at its ends.
export function draw({ ctx, width, height, progress, params }) {
  const across = params.way === 'left' || params.way === 'right'
  const [long, wide] = across ? [width, height] : [height, width]
  if (!across) ctx.transform(0, 1, 1, 0, 0, 0)
  if (params.way === 'left' || params.way === 'up') ctx.transform(-1, 0, 0, 1, long, 0)
  const slant = wide * 0.25
  const edge = share => share * (long + 2 * slant) - slant
  const bands = [params.third, params.second, params.first]
  // They come one behind another, and go the same way.
  const come = bands.map((_, i) => soft(Math.min(1, Math.max(0, progress / 0.48 * 1.3 - i * 0.15))))
  const gone = bands.map((_, i) => soft(Math.min(1, Math.max(0, (progress - 0.52) / 0.48 * 1.3 - (2 - i) * 0.15))))
  bands.forEach((colour, i) => {
    const [from, to] = [edge(gone[i]), edge(come[i])]
    if (to - from < 1) return
    ctx.fillStyle = colour
    ctx.beginPath()
    ctx.moveTo(from + slant, -1)
    ctx.lineTo(to + slant, -1)
    ctx.lineTo(to - slant, wide + 1)
    ctx.lineTo(from - slant, wide + 1)
    ctx.fill()
  })
}
