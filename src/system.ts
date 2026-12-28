// What the page needs to know of the system it runs on.

/** On a Mac: ⌘ for shortcuts, the window's own buttons in the top bar. */
export const mac = /mac/i.test(navigator.platform)

/** On Windows. */
export const windows = /^win/i.test(navigator.platform)

/** In the desktop app, not the page alone in a browser. */
export const desktop = '__TAURI_INTERNALS__' in globalThis

/** The window has no frame of the system's: its buttons are the page's (WindowBar.tsx, tauri.windows.conf.json). */
export const ownFrame = desktop && windows
