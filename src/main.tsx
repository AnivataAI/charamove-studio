import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { devHost } from './devHost'
import { desktopHost } from './host'
import { cameBack } from './scenes/scenes'
import { Shell } from './Shell'
import { desktop, mac, ownFrame } from './system'
import './studio.css'
import './motion.css'

// The page alone in a browser (no desktop shell) reads the dev packages instead.
const host = import.meta.env.DEV && !desktop ? devHost : desktopHost
document.documentElement.classList.toggle('mac', desktop && mac)
document.documentElement.classList.toggle('own-frame', ownFrame)

// The window broke down and the shell opened it again (src-tauri/src/scenes.rs).
if (new URLSearchParams(location.search).get('back')) {
  cameBack()
  history.replaceState(null, '', location.pathname)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Shell host={host} />
  </StrictMode>,
)
