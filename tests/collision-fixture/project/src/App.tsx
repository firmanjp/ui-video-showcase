import { lazy, Suspense } from 'react'
import Hero from './sections/Hero'
import ShowcaseGrid from './showcase/ShowcaseGrid'

/** Dev only: `?stage=<id>`, the project's own video stage (src/stage). Must keep working. */
const STAGE_ID = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('stage') : null
const Stage = lazy(() => import('./stage/Stage'))

export default function App() {
  if (STAGE_ID) {
    return (
      <Suspense>
        <Stage id={STAGE_ID} />
      </Suspense>
    )
  }
  return (
    <main>
      <Hero />
      <ShowcaseGrid />
    </main>
  )
}
