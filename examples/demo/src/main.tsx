import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/space-grotesk/400.css'
import '@fontsource/space-grotesk/600.css'
import './index.css'
import App from './App'

/** Dev only: `?stage=<id>` films a section as a product video (src/stage). */
const stageId = import.meta.env.DEV ? new URLSearchParams(location.search).get('stage') : null
const Stage = lazy(() => import('./stage/Stage'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {stageId ? (
      <Suspense>
        <Stage id={stageId} />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
