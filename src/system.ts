// What the page needs to know of the system it runs on.

/** On a Mac: ⌘ for shortcuts, the window's own buttons in the top bar. */
export const mac = /mac/i.test(navigator.platform)

/** In the desktop app, not the page alone in a browser. */
export const desktop = '__TAURI_INTERNALS__' in window
