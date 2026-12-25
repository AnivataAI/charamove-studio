/** `value` as JSON to go in a request's header, which holds ASCII only: names may be in any script. The shell reads it as JSON (src-tauri/src/lib.rs). */
export const inHeader = (value: unknown): string => JSON.stringify(value).replace(/[^ -~]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`)
