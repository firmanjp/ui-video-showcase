import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { showcaseIdFromUrl } from './ui-showcase/route'

/** Dev only: the ui-video-showcase kit, next to the project's own `?stage=` route (in App). */
const showcaseId = import.meta.env.DEV ? showcaseIdFromUrl() : null
// Behind DEV too, so production builds don't even emit the showcase chunk.
const Showcase = import.meta.env.DEV ? lazy(() => import('./ui-showcase/Showcase')) : null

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
