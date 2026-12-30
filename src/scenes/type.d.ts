export interface SetLetter { text: string, x: number, y: number, width: number, height: number, size: number, row: number, column: number, word: number, index: number, turned: boolean, dx: number, dy: number }
export interface Room { x: number, y: number, width: number, height: number, size: number, align: string, down: boolean, leading: number, gap: number, rows: number }
export function languageOf(text: string, ja: boolean): 'ja' | 'zh' | 'en' | 'ko'
export function lettersIn(text: string): string[]
export function piecesOf(text: string, language: string): string[]
export function typeset(text: string, room: Room, language: string, wide: (letter: string) => number): { letters: SetLetter[], rows: number, size: number, x: number, y: number, width: number, height: number }
