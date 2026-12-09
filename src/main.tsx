import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { devHost } from './devHost'
import { desktopHost } from './host'
import './studio.css'

// The page alone in a browser (no desktop shell) reads the dev packages instead.
const host = import.meta.env.DEV && !('__TAURI_INTERNALS__' in window) ? devHost : desktopHost

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App host={host} />
  </StrictMode>,
)
