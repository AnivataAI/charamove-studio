// Which letters a text file is written in: those of its time and place, when it is not in Unicode.

const read = (bytes: Uint8Array<ArrayBuffer>, letters: string) => {
  try {
    return new TextDecoder(letters, { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** The words `bytes` are. What could be of several languages is of the page’s. */
export function inLetters(bytes: Uint8Array<ArrayBuffer>, page: string): string {
  const wide = bytes[0] === 0xFF && bytes[1] === 0xFE ? 'utf-16le' : bytes[0] === 0xFE && bytes[1] === 0xFF ? 'utf-16be' : null
  const plain = read(bytes, wide ?? 'utf-8')
  if (plain !== null) return plain
  const [japanese, chinese] = [read(bytes, 'shift_jis'), read(bytes, 'gb18030')]
  // Korean read as Chinese is Chinese, and the other way round nearly half of it is Chinese characters still.
  const korean = page === 'ko' ? read(bytes, 'euc-kr') : null
  // Either reads most of the other: Japanese has kana, and Chinese read as Japanese has narrow ones.
  const kana = japanese !== null && /[ぁ-んァ-ヶ]/.test(japanese)
  const narrow = japanese !== null && /[ｦ-ﾟ]/.test(japanese)
  if (korean !== null && !kana && (korean.match(/[가-힣]/g)?.length ?? 0) > 4 * (korean.match(/[一-龥\uF900-\uFAFF]/g)?.length ?? 0)) return korean
  return (kana || (page === 'ja' && !narrow) ? japanese ?? chinese : chinese ?? japanese) ?? new TextDecoder().decode(bytes)
}
