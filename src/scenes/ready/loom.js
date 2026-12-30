export const params = {
  colour: { name: { zh: '颜色', ja: '色', en: 'Colour', ko: '색' }, value: '#ffffff' },
  other: { name: { zh: '第二色', ja: '2 色目', en: 'Second', ko: '두 번째 색' }, value: '#ffd23f' },
  size: { name: { zh: '大小', ja: '大きさ', en: 'Size', ko: '크기' }, value: 1, min: 0.4, max: 1.6 },
  dim: { name: { zh: '压暗背景', ja: '背景を暗く', en: 'Dim behind', ko: '배경 어둡게' }, value: 0.3, min: 0, max: 1 },
}
export const captions = false
// Behind her, and before what is behind her.
export const uses = ['behind', 'people']

const over = value => { const x = Math.min(1, Math.max(0, value)); return 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2 }

// Word by word, as large as there is room for, to one side of her and to the other.
export function draw(f) {
  const { ctx, width, height, time, params, line, beat, random } = f
  ctx.drawImage(f.behind, 0, 0, width, height)
  // Where she fills a tall frame there is no room but under her face, before her.
  const full = f.rooms[0].side === 'top' && width < height && f.rooms[0].y > f.rooms[0].height / 2 + 1
  const rooms = full ? [f.rooms[1]] : f.rooms
  if (full) ctx.drawImage(f.people, 0, 0, width, height)
  // What is free beside her, nearer than usual or not; it goes by how large she is seen, not by how she moves.
  const face = f.figure?.face
  const [one, other] = rooms
  const middle = other ? (one.x + one.width / 2 + other.x - other.width / 2) / 2 : width / 2
  const free = room => {
    if (!face || full) return room
    const half = face.width * 1.05
    if (room.side === 'top' || room.side === 'bottom') {
      // Halves of what is to one side of her.
      if (width < height) return room
      const her = f.figure.x + f.figure.width / 2
      const [from, to] = room.x > width / 2 ? [Math.min(width * 0.7, Math.max(room.x - room.width / 2, her + half)), width] : [0, Math.max(width * 0.3, Math.min(room.x + room.width / 2, her - half))]
      return { ...room, x: (from + to) / 2, width: to - from }
    }
    if (!other) return room
    const wide = Math.min(room.width, Math.max(width * 0.16, room.side === 'left' ? middle - half : width - middle - half))
    return { ...room, width: wide, x: room.side === 'left' ? wide / 2 : width - wide / 2 }
  }
  if (line) {
    const come = Math.min(1, line.time / 0.25, Math.max(0, line.end - time) / 0.2)
    ctx.fillStyle = `rgba(8, 6, 20, ${full ? 0 : params.dim * come})`
    ctx.fillRect(0, 0, width, height)
    // Its words, each from when its first letter is sung to when its last is.
    const words = []
    for (const { text, word, start } of f.type(line).letters) {
      if (words[word]) words[word].text += text
      else words[word] = { text, start: start ?? line.start, word }
    }
    const said = words.filter(Boolean)
    said.forEach((each, index) => {
      if (time < each.start - 0.04) return
      // The next one to this side takes its place.
      const next = said[index + rooms.length]?.start ?? line.end
      const left = Math.min(1, Math.max(0, (next - time) / 0.12))
      if (left === 0) return
      const room = free(rooms[index % rooms.length])
      const down = room.height > room.width * 1.2 && [...each.text].length > 2
      const set = f.type(each.text, { x: room.x, y: room.y, width: room.width * 0.86, height: room.height * 0.8, size: height * 0.42 * params.size, down, weight: 900, rows: 2 })
      const grown = over((time - each.start + 0.04) / 0.3)
      const last = index === said.length - 1 || time < said[index + 1].start
      const lean = (random(line.index, index) - 0.5) * 0.14
      ctx.save()
      ctx.translate(room.x, room.y)
      ctx.rotate(lean)
      ctx.scale(grown * (1 + 0.03 * beat.pulse), grown * (1 + 0.03 * beat.pulse))
      ctx.translate(-room.x, -room.y)
      f.write(set, { ...(full ? { glow: 'rgba(8, 6, 20, 0.8)', spread: 0.25 } : {}), fill: index % 2 ? params.other : params.colour, alpha: left * (last ? 1 : 0.45) })
      ctx.restore()
    })
  }
  if (!full) ctx.drawImage(f.people, 0, 0, width, height)
}
