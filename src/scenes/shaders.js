// A shader cannot be stopped once it was begun: one that goes round for ever has the system reset the graphics card,
// and with it the whole window. So each loop in one counts, and all of a pixel's together end after so many rounds. It
// is part of the program that runs inside the room (runtime.js).

/** So many rounds all loops of one pixel or point go at most: far more than can be drawn in time. */
export const MOST_ROUNDS = 20000

const LOOPS = /\b(?:for|while|do)\b/
/** What a macro may not be called: what is written in for the count goes by them. */
const KEPT = new Set(['for', 'while', 'do', 'if', 'else', 'break', 'continue', 'return', 'int', 'highp', 'switch', 'case', 'main'])

/** `source` without its comments, each letter where it was. */
function bare(source) {
  return source.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/(?:[^\n\\]|\\\n|\\)*/g, comment => comment.replace(/[^\n]/g, ' '))
}

/** `source` with its loops counted under `name`; throws where it cannot be told what its loops are. */
export function counted(source, name) {
  // A line that goes on in the next is one: as many lines are put after it, so that errors stay where they are.
  const text = bare(String(source).replace(/\r\n?/g, '\n')).replace(/(?:[^\n]*\\\n)+[^\n]*/g, joined => joined.replace(/\\\n/g, '  ') + '\n'.repeat(joined.split('\\\n').length - 1))
  if (text.includes(name)) throw new Error('a shader may not use this name')
  for (const [, line] of text.matchAll(/^[ \t]*#([^\n]*)/gm)) {
    const define = /^\s*define\s+(\w+)(.*)$/.exec(line)
    if (!define) continue
    if (LOOPS.test(define[2])) throw new Error('a #define may not hold a loop: write for, while and do out in full')
    if (KEPT.has(define[1])) throw new Error(`a #define may not be called ${define[1]}`)
    let [round, curly] = [0, 0]
    for (const sign of define[2]) {
      if (sign === '(') round += 1
      if (sign === ')') round -= 1
      if (sign === '{') curly += 1
      if (sign === '}') curly -= 1
      if (round < 0 || curly < 0) break
    }
    if (round !== 0 || curly !== 0) throw new Error('the brackets in a #define must close within it')
  }
  const code = text.replace(/^[ \t]*#[^\n]*/gm, line => ' '.repeat(line.length))
  /** What is put in, by where. */
  const put = []
  const skip = at => { while (at < code.length && /\s/.test(code[at])) at += 1; return at }
  /** Past the bracket that closes the one at `at`. */
  const past = (at, open, close) => {
    if (code[at] !== open) throw new Error(`a shader’s loop could not be read: ${open} is missing`)
    let depth = 0
    for (; at < code.length; at += 1) {
      if (code[at] === open) depth += 1
      if (code[at] === close && --depth === 0) return at + 1
    }
    throw new Error(`a shader’s loop could not be read: ${close} is missing`)
  }
  const word = at => /^\w+/.exec(code.slice(at, at + 12))?.[0]
  const COUNT = `if(++${name}>${MOST_ROUNDS})break;`
  /** Past the statement at `at`; loops in one without curly brackets are found by the search after it as well. */
  const statement = at => {
    at = skip(at)
    if (code[at] === '{') return past(at, '{', '}')
    const kind = word(at)
    if (kind === 'for' || kind === 'while' || kind === 'if' || kind === 'switch') {
      at = statement(past(skip(at + kind.length), '(', ')'))
      if (kind !== 'if') return at
      const next = skip(at)
      return word(next) === 'else' ? statement(next + 4) : at
    }
    if (kind === 'do') {
      at = skip(statement(at + 2))
      if (word(at) !== 'while') throw new Error('a shader’s loop could not be read: do without while')
      at = past(skip(at + 5), '(', ')')
    }
    let depth = 0
    for (; at < code.length; at += 1) {
      if ('([{'.includes(code[at])) depth += 1
      if (')]}'.includes(code[at])) depth -= 1
      if (depth < 0) break
      if (code[at] === ';' && depth === 0) return at + 1
    }
    throw new Error('a shader’s loop could not be read: ; is missing')
  }
  /** The while that ends a do is none of its own. */
  const ends = new Set()
  for (const { 0: kind, index } of code.matchAll(/\b(?:for|while|do)\b/g)) {
    if (ends.has(index)) continue
    const body = skip(kind === 'do' ? index + 2 : past(skip(index + kind.length), '(', ')'))
    const end = statement(body)
    if (kind === 'do') {
      const at = skip(end)
      if (word(at) !== 'while') throw new Error('a shader’s loop could not be read: do without while')
      ends.add(at)
    }
    if (code[body] === '{') put.push([body + 1, COUNT])
    else put.push([body, `{${COUNT}`], [end, '}'])
  }
  if (put.length === 0) return text
  // Told of after the last of what must come before all else, on that line's next.
  const heads = [...text.matchAll(/^[ \t]*#[ \t]*(?:version|extension)\b[^\n]*\n?/gm)]
  const head = heads.length > 0 ? heads.at(-1).index + heads.at(-1)[0].length : 0
  put.push([head, `highp int ${name}=0;`])
  // Of two at one place the one found last is within the other: it opens after it, and closes before it.
  let made = text
  for (const [at, what] of put.map((each, order) => [...each, order]).sort((a, b) => b[0] - a[0] || (a[1] === '}' ? 1 : b[2] - a[2]))) made = made.slice(0, at) + what + made.slice(at)
  return made
}
