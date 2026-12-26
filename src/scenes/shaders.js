// A shader cannot be stopped once it was begun: one that goes round for ever has the system reset the graphics card,
// and with it the whole window. So each loop in one counts, and all of a pixel's together end after so many rounds. It
// is part of the program that runs inside the room (runtime.js).

/** So many rounds all loops of one pixel or point go at most: far more than can be drawn in time. */
export const MOST_ROUNDS = 20000

const LOOPS = /\b(?:for|while|do)\b/
/** What a macro may not be called: what is written in for the count goes by them. */
const KEPT = new Set(['for', 'while', 'do', 'if', 'else', 'break', 'continue', 'return', 'int', 'highp', 'switch', 'case', 'main'])

/** The names of what decides on what of a shader there is at all. */
const WHETHER = /^(?:if|ifdef|ifndef|elif|else|endif)\b/

/** `source` without its comments, each letter where it was. */
function bare(source) {
  return source.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/(?:[^\n\\]|\\\n|\\)*/g, comment => comment.replace(/[^\n]/g, ' '))
}

/** Follows the brackets of a piece of a shader: `false` where one closes that is not open. */
function follow(open, piece) {
  for (const sign of piece) {
    if ('([{'.includes(sign)) open.push(sign)
    else if (')]}'.includes(sign) && open.pop() !== '([{'[')]}'.indexOf(sign)]) return false
  }
  return true
}

/** Throws where `text` hides from a reader what its loops are; gives where what must come before all else in it ends. */
function headOf(text) {
  let [head, at, waits] = [0, 0, false]
  /** The brackets open in each branch of an #if, the innermost last: what may not be there at all must close all it opens. */
  const branches = [[]]
  const closed = () => { if (branches.at(-1).length > 0) throw new Error('brackets in a branch of an #if must close within it') }
  for (const row of text.split('\n')) {
    at += row.length + 1
    const line = /^\s*#(.*)$/.exec(row)?.[1].trim()
    if (line === undefined) {
      if (!follow(branches.at(-1), row) && branches.length > 1) throw new Error('brackets in a branch of an #if must close within it')
      continue
    }
    if (line.includes('##')) throw new Error('a shader may not use ##')
    if (/^(?:version|extension)\b/.test(line)) waits = true
    if (WHETHER.test(line)) {
      if (/^(?:el|en)/.test(line)) {
        if (branches.length === 1) throw new Error('an #else or #endif without its #if')
        closed()
        branches.pop()
      }
      if (!/^endif/.test(line)) branches.push([])
    }
    // Not within a branch: that may not be there.
    if (waits && branches.length === 1) [head, waits] = [Math.min(at, text.length), false]
    const define = /^define\s+(\w+)(.*)$/.exec(line)
    if (!define) continue
    if (LOOPS.test(define[2])) throw new Error('a #define may not hold a loop: write for, while and do out in full')
    if (KEPT.has(define[1])) throw new Error(`a #define may not be called ${define[1]}`)
    const open = []
    if (!follow(open, define[2]) || open.length > 0) throw new Error('the brackets in a #define must close within it')
  }
  return head
}

/** `source` with its loops counted under `name`; throws where it cannot be told what its loops are. */
export function counted(source, name) {
  // A line that goes on in the next is one: as many lines are put after it, so that errors stay where they are.
  const text = bare(String(source).replace(/\r\n?/g, '\n')).replace(/(?:[^\n]*\\\n)+[^\n]*/g, joined => joined.replace(/\\\n/g, '  ') + '\n'.repeat(joined.split('\\\n').length - 1))
  // What is a space or the end of a line is not the same here and there but for these; comments are gone by now.
  if (/[^\t\n\v\f\x20-\x7e]/.test(text)) throw new Error('outside its comments a shader is written in plain ASCII')
  if (text.includes(name)) throw new Error('a shader may not use this name')
  if (!LOOPS.test(text) && !text.includes('##')) return text
  const head = headOf(text)
  // What is no part of the code itself is marked, so that no loop is read over it.
  const code = text.replace(/^[^\S\n]*#[^\n]*/gm, line => '#'.repeat(line.length))
  /** What is put in, by where. */
  const put = []
  const skip = at => { while (at < code.length && /\s/.test(code[at])) at += 1; return at }
  /** Past the bracket that closes the one at `at`. */
  const past = (at, open, close) => {
    if (code[at] !== open) throw new Error(`a shader’s loop could not be read: ${open} must come next in it`)
    let depth = 0
    for (; at < code.length; at += 1) {
      if (code[at] === open) depth += 1
      if (code[at] === close && --depth === 0) return at + 1
    }
    throw new Error(`a shader’s loop could not be read: ${close} is missing`)
  }
  const word = at => /^\w+/.exec(code.slice(at, at + 12))?.[0]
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
  for (const { 0: kind, index } of code.matchAll(/\b(?:for|while)\b/g)) {
    const from = skip(index + kind.length)
    const to = past(from, '(', ')')
    if (kind === 'while') {
      // In what it asks each time, be it at the beginning or, of a do, at the end: which it is need not be known.
      put.push([from + 1, `++${name}<=${MOST_ROUNDS}&&(`], [to - 1, ')'])
      continue
    }
    const body = skip(to)
    if (code[body] === '#') throw new Error('a shader’s loop could not be read: no # line may come between for (…) and what it does')
    const COUNT = `if(++${name}>${MOST_ROUNDS})break;`
    if (code[body] === '{') put.push([body + 1, COUNT])
    else put.push([body, `{${COUNT}`], [statement(body), '}'])
  }
  // Told of on a line of its own, and the next is again the one it was.
  put.push([head, `${head > 0 && text[head - 1] !== '\n' ? '\n' : ''}highp int ${name}=0;\n#line ${text.slice(0, head).split('\n').length}\n`])
  // Of two at one place the one found last is within the other: it opens after it, and closes before it.
  let made = text
  for (const [at, what] of put.map((each, order) => [...each, order]).sort((a, b) => b[0] - a[0] || (a[1] === '}' ? 1 : b[2] - a[2]))) made = made.slice(0, at) + what + made.slice(at)
  return made
}
