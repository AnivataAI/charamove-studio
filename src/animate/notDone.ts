/** Why an AI's call was not done, and what to do about it. */
export class NotDone extends Error {
  constructor(readonly code: string, readonly how: string, readonly more: Record<string, unknown> = {}) {
    super(how)
  }
}

/** Refuses a path on another computer, which would tell that one who is asking, and one that is not whole. */
export function refuseElsewhere(path: string) {
  if (/^[\\/]{2}/.test(path)) throw new NotDone('bad_value', 'Only files and folders on this computer.')
  if (!/^(?:\/|[a-z]:[\\/])/i.test(path)) throw new NotDone('bad_value', 'The whole path is needed.')
}
