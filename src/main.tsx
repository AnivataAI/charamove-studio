import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { devHost } from './devHost'
import { desktopHost } from './host'
import { Shell } from './Shell'
import { desktop, mac } from './system'
import './studio.css'

// The page alone in a browser (no desktop shell) reads the dev packages instead.
const host = import.meta.env.DEV && !desktop ? devHost : desktopHost
document.documentElement.classList.toggle('mac', desktop && mac)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Shell host={host} />
  </StrictMode>,
)
