/** Why an AI's call was not done, and what to do about it. */
export class NotDone extends Error {
  constructor(readonly code: string, readonly how: string, readonly more: Record<string, unknown> = {}) {
    super(how)
  }
}
