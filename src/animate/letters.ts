// Which letters a text file is written in: those of its time and place, when it is not in Unicode.

const read = (bytes: Uint8Array<ArrayBuffer>, letters: string) => {
  try {
    return new TextDecoder(letters, { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

/** The words `bytes` are. What could be Japanese and Chinese alike is what the page is in, `ja` or not. */
export function inLetters(bytes: Uint8Array<ArrayBuffer>, ja: boolean): string {
  const wide = bytes[0] === 0xFF && bytes[1] === 0xFE ? 'utf-16le' : bytes[0] === 0xFE && bytes[1] === 0xFF ? 'utf-16be' : null
  const plain = read(bytes, wide ?? 'utf-8')
  if (plain !== null) return plain
  const [japanese, chinese] = [read(bytes, 'shift_jis'), read(bytes, 'gb18030')]
  // Either reads most of the other: Japanese has kana, and Chinese read as Japanese has narrow ones.
  const kana = japanese !== null && /[ぁ-んァ-ヶ]/.test(japanese)
  const narrow = japanese !== null && /[ｦ-ﾟ]/.test(japanese)
  return (kana || (ja && !narrow) ? japanese ?? chinese : chinese ?? japanese) ?? new TextDecoder().decode(bytes)
}
