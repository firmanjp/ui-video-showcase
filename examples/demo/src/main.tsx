import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/space-grotesk/400.css'
import '@fontsource/space-grotesk/600.css'
import './index.css'
import App from './App'
import { showcaseIdFromUrl } from './showcase/route'

/** Dev only: `?showcase=<id>` films a section as a product video (src/showcase). */
const showcaseId = import.meta.env.DEV ? showcaseIdFromUrl() : null
// Behind DEV too: production builds don't even emit the showcase chunk.
const Showcase = import.meta.env.DEV ? lazy(() => import('./showcase/Showcase')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {showcaseId && Showcase ? (
      <Suspense>
        <Showcase id={showcaseId} />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
